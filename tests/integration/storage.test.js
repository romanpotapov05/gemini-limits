import { afterEach, beforeEach, expect, mock, test } from 'bun:test';
import { clearLimits, getLimits, saveLimits, watchLimits } from '../../app/core/storage';
import { installBrowser } from '../helpers/browser';
import { restoreGlobals } from '../helpers/environment';

const windowData = { type: 'short', usedPercent: 10, remainingPercent: 90, resetAt: 0 };
const limits = { provider: 'gemini', updatedAt: 123, windows: [windowData] };
const key = 'limits:gemini';

beforeEach(() => { installBrowser(); });
afterEach(restoreGlobals);

test('local cache lifecycle, change filtering and unsubscribe', async () => {
  const notify = mock();
  const stop = watchLimits('gemini', notify);
  expect(await getLimits('gemini')).toBeNull();
  browser.storage.onChanged.emit({ [key]: { newValue: limits } }, 'sync');
  await browser.storage.local.set({ 'limits:other': limits });
  expect(notify).not.toHaveBeenCalled();
  await saveLimits(limits);
  expect(await browser.storage.local.get(key)).toEqual({ [key]: limits });
  expect(await getLimits('gemini')).toEqual(limits);
  await clearLimits('gemini');
  expect(await getLimits('gemini')).toBeNull();
  stop();
  await saveLimits(limits);
  expect(notify.mock.calls).toEqual([[limits], [null]]);
});

test('rejects corrupt records consistently on read and change', async () => {
  const notify = mock();
  const stop = watchLimits('gemini', notify);
  for (const corrupt of [
    null, { ...limits, updatedAt: NaN }, { ...limits, windows: {} },
    ...[{ type: 'other' }, { usedPercent: '10' }, { remainingPercent: Infinity }, { resetAt: null }]
      .map(change => ({ ...limits, windows: [windowData, { ...windowData, ...change }] })),
  ]) {
    notify.mockClear();
    await browser.storage.local.set({ [key]: corrupt });
    expect(await getLimits('gemini')).toBeNull();
    expect(notify.mock.calls).toEqual([[null]]);
  }
  stop();
});
