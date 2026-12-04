import type { LimitWindow, ProviderId, UsageLimits } from './types';

const getKey = (provider: ProviderId) => `limits:${provider}`;

function isValidWindow(value: unknown): value is LimitWindow {
  if (!value || typeof value !== 'object') return false;
  const w = value as Record<string, unknown>;
  return (
    (w.type === 'short' || w.type === 'weekly') &&
    typeof w.usedPercent === 'number' &&
    Number.isFinite(w.usedPercent) &&
    typeof w.remainingPercent === 'number' &&
    Number.isFinite(w.remainingPercent) &&
    typeof w.resetAt === 'number' &&
    Number.isFinite(w.resetAt)
  );
}

function isValidUsageLimits(value: unknown): value is UsageLimits {
  if (!value || typeof value !== 'object') return false;
  const data = value as Record<string, unknown>;
  return (
    typeof data.provider === 'string' &&
    typeof data.updatedAt === 'number' &&
    Number.isFinite(data.updatedAt) &&
    Array.isArray(data.windows) &&
    data.windows.every(isValidWindow)
  );
}

export async function saveLimits(limits: UsageLimits): Promise<void> {
  await browser.storage.local.set({ [getKey(limits.provider)]: limits });
}

export async function clearLimits(provider: ProviderId): Promise<void> {
  await browser.storage.local.remove(getKey(provider));
}

export async function getLimits(provider: ProviderId): Promise<UsageLimits | null> {
  const key = getKey(provider);
  const result = await browser.storage.local.get(key);
  const value = result[key];
  return isValidUsageLimits(value) ? value : null;
}

export function watchLimits(
  provider: ProviderId,
  callback: (limits: UsageLimits | null) => void,
): () => void {
  const key = getKey(provider);

  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string,
  ) => {
    if (areaName !== 'local') return;
    const change = changes[key];
    if (!change) return;
    callback(isValidUsageLimits(change.newValue) ? change.newValue : null);
  };

  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}