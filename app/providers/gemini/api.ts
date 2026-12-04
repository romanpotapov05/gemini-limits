import type { LimitWindow, UsageLimits } from '../../core/types';

const APP_URL = 'https://gemini.google.com/app';
const RPC_ID = 'jSf9Qc';
const RPC_URL = `https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=${RPC_ID}&source-path=/usage`;
const FETCH_TIMEOUT_MS = 10_000;
const MIN_RETRY_MS = 60_000;
const MAX_RETRY_MS = 30 * 60_000;

export type GeminiErrorCode =
  | 'UNAUTHENTICATED'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'PARSE_ERROR';

export class GeminiApiError extends Error {
  constructor(
    public readonly code: GeminiErrorCode,
    public readonly retryAfterMs?: number,
  ) {
    super(code);
    this.name = 'GeminiApiError';
  }
}

function parseRetryAfter(header: string | null): number {
  if (!header) return MIN_RETRY_MS;

  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(Math.max(seconds * 1000, MIN_RETRY_MS), MAX_RETRY_MS);
  }

  const targetMs = Date.parse(header);
  if (Number.isFinite(targetMs)) {
    const delta = targetMs - Date.now();
    if (delta > 0) {
      return Math.min(Math.max(delta, MIN_RETRY_MS), MAX_RETRY_MS);
    }
  }

  return MIN_RETRY_MS;
}

async function fetchXsrfToken(): Promise<string> {
  let response: Response;
  try {
    response = await fetch(APP_URL, {
      credentials: 'include',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new GeminiApiError('NETWORK');
  }

  if (response.status === 401 || response.status === 403) {
    throw new GeminiApiError('UNAUTHENTICATED');
  }
  if (response.status === 429) {
    throw new GeminiApiError('RATE_LIMITED', parseRetryAfter(response.headers.get('Retry-After')));
  }
  if (!response.ok) {
    throw new GeminiApiError('NETWORK');
  }

  const html = await response.text();
  const match = html.match(/"SNlM0e":"([^"]+)"/);
  if (!match?.[1]) {
    throw new GeminiApiError('UNAUTHENTICATED');
  }

  return match[1];
}

function extractRpcPayload(raw: string): unknown {
  const cleaned = raw.replace(/^\)\]\}'\s*/, '');
  // Length markers delimit framed responses. Unframed JSON is a single frame.
  const frames = cleaned.split(/^[ \t]*\d+[ \t]*\r?\n(?=\s*\[)/m);

  for (const frame of frames) {
    if (!frame.trim()) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(frame);
    } catch {
      continue;
    }

    if (!Array.isArray(parsed)) continue;

    for (const entry of parsed) {
      if (
        !Array.isArray(entry) ||
        entry[0] !== 'wrb.fr' ||
        entry[1] !== RPC_ID ||
        typeof entry[2] !== 'string'
      ) {
        continue;
      }

      try {
        return JSON.parse(entry[2]);
      } catch {
        continue;
      }
    }
  }

  throw new GeminiApiError('PARSE_ERROR');
}

function parseWindowRow(row: unknown): LimitWindow | null {
  if (!Array.isArray(row)) return null;

  const rawType = row[2];
  const type = rawType === 1 ? 'short' : rawType === 2 ? 'weekly' : null;
  if (!type) return null;

  const usedRatio = row[1] ?? 0;
  if (typeof usedRatio !== 'number' || !Number.isFinite(usedRatio) || usedRatio < 0 || usedRatio > 1) {
    return null;
  }

  const reset = Array.isArray(row[3]) ? row[3][0] : row[3];
  const resetSec = (Array.isArray(reset) ? reset[0] : reset) ?? 0;
  const resetAt = typeof resetSec === 'number' ? resetSec * 1000 : NaN;
  if (!Number.isFinite(resetAt) || resetAt < 0 || resetAt > 8.64e15) {
    return null;
  }

  const usedPercent = Math.round(usedRatio * 100);
  const remainingPercent = Math.max(0, Math.min(100, 100 - usedPercent));

  return {
    type,
    usedPercent,
    remainingPercent,
    resetAt,
  };
}

export async function fetchGeminiLimits(): Promise<UsageLimits> {
  const at = await fetchXsrfToken();

  const body = new URLSearchParams({
    'f.req': JSON.stringify([[[RPC_ID, '[]', null, 'generic']]]),
    at,
  });

  let response: Response;
  try {
    response = await fetch(RPC_URL, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new GeminiApiError('NETWORK');
  }

  if (response.status === 401 || response.status === 403) {
    throw new GeminiApiError('UNAUTHENTICATED');
  }
  if (response.status === 429) {
    throw new GeminiApiError('RATE_LIMITED', parseRetryAfter(response.headers.get('Retry-After')));
  }
  if (!response.ok) {
    throw new GeminiApiError('NETWORK');
  }

  const text = await response.text();
  const payload = extractRpcPayload(text);

  if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
    throw new GeminiApiError('PARSE_ERROR');
  }

  const windows = payload[1]
    .map(parseWindowRow)
    .filter((w): w is LimitWindow => w !== null);

  if (windows.length === 0) {
    throw new GeminiApiError('PARSE_ERROR');
  }

  return {
    provider: 'gemini',
    windows,
    updatedAt: Date.now(),
  };
}
