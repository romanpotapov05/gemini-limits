import type { LimitWindow, UsageLimits } from '../../core/types';

const GEMINI_APP_URL = 'https://gemini.google.com/app';
const BATCHEXECUTE_URL =
  'https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=jSf9Qc&source-path=/usage';

const RPC_ID = 'jSf9Qc';
const F_REQ = JSON.stringify([[[RPC_ID, '[]', null, 'generic']]]);

async function fetchXsrfToken(): Promise<string> {
  const res = await fetch(GEMINI_APP_URL, { credentials: 'include' });
  if (!res.ok) {
    throw new Error(`Failed to load Gemini app page: ${res.status}`);
  }

  const html = await res.text();
  const match = html.match(/"SNlM0e":"([^"]+)"/);
  if (!match?.[1]) {
    throw new Error('SNlM0e token not found (user may be logged out)');
  }

  return match[1];
}

function parseUsageResponse(rawText: string): LimitWindow[] {
  const cleaned = rawText.replace(/^\)\]\}'\s*/, '');
  const outer = JSON.parse(cleaned) as unknown[][];

  const rpcEntry = outer.find((item) => Array.isArray(item) && item[1] === RPC_ID);
  if (!rpcEntry || typeof rpcEntry[2] !== 'string') {
    throw new Error(`RPC payload for ${RPC_ID} not found`);
  }

  const inner = JSON.parse(rpcEntry[2]) as unknown[];
  const rawWindows = inner[1];
  if (!Array.isArray(rawWindows)) {
    throw new Error('Unexpected Gemini usage structure');
  }

  return rawWindows
    .filter((w): w is unknown[] => Array.isArray(w))
    .map((w) => {
      const usedRatio = Number(w[1] ?? 0);
      const usedPercent = Math.round(usedRatio * 100);
      const windowType = w[2] === 1 ? 'short' : 'weekly';
      const resetSec = Number((w[3] as number[][] | undefined)?.[0]?.[0] ?? 0);

      return {
        type: windowType,
        usedPercent,
        remainingPercent: Math.max(0, 100 - usedPercent),
        resetAt: resetSec * 1000,
      };
    });
}

export async function fetchGeminiLimits(): Promise<UsageLimits> {
  const at = await fetchXsrfToken();

  const body = new URLSearchParams({
    'f.req': F_REQ,
    at,
  });

  const res = await fetch(BATCHEXECUTE_URL, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body,
  });

  if (!res.ok) {
    throw new Error(`Gemini batchexecute failed: ${res.status}`);
  }

  const text = await res.text();
  const windows = parseUsageResponse(text);

  return {
    provider: 'gemini',
    windows,
    updatedAt: Date.now(),
  };
}