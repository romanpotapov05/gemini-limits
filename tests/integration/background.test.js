import { afterEach, beforeEach, expect, setSystemTime, spyOn, test } from 'bun:test';
import { getLimits } from '../../app/core/storage';
import { installBrowser, startBackground } from '../helpers/browser';
import { restoreGlobals, settle } from '../helpers/environment';
import { queueFetch, rpc, tokenPage } from '../helpers/gemini';

const alarm = 'poll-gemini-limits';
const refresh = () => browser.runtime.sendMessage({ type: 'REFRESH_LIMITS', provider: 'gemini' });
const usage = () => rpc([[null, 0.25, 1]]);
let warnings;

beforeEach(async () => {
  installBrowser();
  queueFetch();
  warnings = spyOn(console, 'warn').mockImplementation(() => {});
  await startBackground();
  await settle();
});

afterEach(async () => {
  await settle();
  warnings.mockRestore();
  restoreGlobals();
  setSystemTime();
});

test('sets up one periodic poll and opens welcome only on first installation', async () => {
  const fetch = queueFetch(tokenPage(), usage(), tokenPage(), usage(), tokenPage(), usage());
  expect(browser.alarms.create).toHaveBeenCalledWith(alarm, { periodInMinutes: 2 });
  browser.runtime.onInstalled.emit({ reason: 'install' });
  await settle();
  expect(browser.tabs.create).toHaveBeenCalledWith({ url: 'chrome-extension://test/welcome.html' });
  expect((await getLimits('gemini')).windows[0].remainingPercent).toBe(75);
  browser.runtime.onInstalled.emit({ reason: 'update' });
  await settle();
  browser.runtime.onStartup.emit();
  await settle();
  expect(fetch).toHaveBeenCalledTimes(6);
  expect(browser.tabs.create).toHaveBeenCalledTimes(1);
  expect(browser.alarms.create).toHaveBeenCalledTimes(1);
});

test('ignores unrelated messages and alarms', async () => {
  browser.alarms.onAlarm.emit({ name: 'other' });
  for (const message of [null, { type: 'other', provider: 'gemini' }, { type: 'REFRESH_LIMITS', provider: 'other' }]) {
    expect(await browser.runtime.sendMessage(message)).toBeUndefined();
  }
  await settle();
  expect(fetch).not.toHaveBeenCalled();
});

test('alarm and concurrent messages share a sync, then allow another refresh', async () => {
  const fetch = queueFetch(tokenPage(), usage(), tokenPage(), rpc([[null, 1, 2]]));
  browser.alarms.onAlarm.emit({ name: alarm });
  expect(browser.storage.local.get).toHaveBeenCalledTimes(1);
  expect(await Promise.all([refresh(), refresh()])).toEqual([{ ok: true }, { ok: true }]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(await refresh()).toEqual({ ok: true });
  expect((await getLimits('gemini')).windows[0].remainingPercent).toBe(0);
});

test('persists RPC backoff, rounds alarm up and resumes exactly at expiry', async () => {
  const now = Date.UTC(2026, 2, 1);
  setSystemTime(new Date(now));
  const fetch = queueFetch(tokenPage(), new Response('', {
    status: 429, headers: { 'Retry-After': '61' },
  }), tokenPage(), usage());
  expect(await refresh()).toEqual({ ok: false });
  expect(await browser.storage.local.get('retryUntil:gemini')).toEqual({ 'retryUntil:gemini': now + 61000 });
  expect(browser.alarms.create).toHaveBeenLastCalledWith(alarm, { delayInMinutes: 2, periodInMinutes: 2 });
  setSystemTime(new Date(now + 60999));
  expect(await refresh()).toEqual({ ok: false });
  expect(fetch).toHaveBeenCalledTimes(2);
  setSystemTime(new Date(now + 61000));
  expect(await refresh()).toEqual({ ok: true });
});

test('keeps cached limits on transient errors but clears them on sign-out', async () => {
  queueFetch(tokenPage(), usage(), new Error('offline'), tokenPage(), rpc([]), new Response('login'));
  expect(await refresh()).toEqual({ ok: true });
  const saved = await getLimits('gemini');
  expect(saved).not.toBeNull();
  for (const code of ['NETWORK', 'PARSE_ERROR']) {
    expect(await refresh()).toEqual({ ok: false });
    expect(warnings).toHaveBeenLastCalledWith('[gemini-limits] sync failed: ' + code);
    expect(await getLimits('gemini')).toEqual(saved);
  }
  expect(await refresh()).toEqual({ ok: false });
  expect(await getLimits('gemini')).toBeNull();
});

test('tolerates retry metadata read failure and reports a failed save without blocking later syncs', async () => {
  queueFetch(tokenPage(), usage(), tokenPage(), usage());
  browser.storage.local.get.mockRejectedValueOnce(new Error('read'));
  browser.storage.local.set.mockRejectedValueOnce(new Error('write'));
  expect(await refresh()).toEqual({ ok: false });
  expect(await getLimits('gemini')).toBeNull();
  expect(await refresh()).toEqual({ ok: true });
  expect(await getLimits('gemini')).not.toBeNull();
});

test('startup still syncs if the alarms API is unavailable', async () => {
  browser.alarms.get.mockRejectedValueOnce(new Error('unavailable'));
  queueFetch(tokenPage(), usage());
  browser.runtime.onStartup.emit();
  await settle();
  expect((await getLimits('gemini')).windows[0].remainingPercent).toBe(75);
});

test('schedules a delayed poll even when the retry deadline cannot be saved', async () => {
  browser.storage.local.set.mockRejectedValueOnce(new Error('quota'));
  queueFetch(new Response('', { status: 429 }));
  expect(await refresh()).toEqual({ ok: false });
  expect(browser.alarms.create).toHaveBeenLastCalledWith(alarm, { delayInMinutes: 1, periodInMinutes: 2 });
});

test('stored deadline blocks refresh if rescheduling the alarm fails', async () => {
  browser.alarms.create.mockRejectedValueOnce(new Error('unavailable'));
  const fetch = queueFetch(new Response('', { status: 429 }));
  expect(await refresh()).toEqual({ ok: false });
  expect(await refresh()).toEqual({ ok: false });
  expect(fetch).toHaveBeenCalledTimes(1);
});
