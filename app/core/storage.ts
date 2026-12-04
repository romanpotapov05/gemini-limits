import type { ProviderId, UsageLimits } from './types';

const getKey = (provider: ProviderId) => `limits:${provider}`;

export async function saveLimits(limits: UsageLimits): Promise<void> {
  await browser.storage.local.set({ [getKey(limits.provider)]: limits });
}

export async function getLimits(provider: ProviderId): Promise<UsageLimits | null> {
  const key = getKey(provider);
  const result = await browser.storage.local.get(key);
  return (result[key] as UsageLimits | undefined) ?? null;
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
    if (areaName !== 'local' || !(key in changes)) return;
    callback((changes[key].newValue as UsageLimits | undefined) ?? null);
  };

  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}