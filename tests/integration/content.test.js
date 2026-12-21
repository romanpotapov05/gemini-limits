import { afterEach, beforeEach, expect, jest, test } from 'bun:test';
import { saveLimits } from '../../app/core/storage';
import { BADGE_HOST_ID } from '../../app/ui/badge';
import { installBrowser, startBackground } from '../helpers/browser';
import { installDOM, installGlobals, restoreGlobals, settle } from '../helpers/environment';
import { queueFetch, rpc, tokenPage } from '../helpers/gemini';

const host = () => document.getElementById(BADGE_HOST_ID);
const label = () => host().shadowRoot.querySelector('.text').textContent;
const cached = {
  provider: 'gemini', updatedAt: 123,
  windows: [{ type: 'short', remainingPercent: 70, usedPercent: 30, resetAt: 0 }],
};

let invalidate;
let dispatch;

beforeEach(() => {
  installBrowser();
  queueFetch();
  const { Event } = installDOM(`
    <input-area-v2><rich-textarea><span></span></rich-textarea></input-area-v2>
    <button aria-label="Send message"><i></i></button>
    <button aria-label="Отправить сообщение"></button>
    <button class="other"></button>
  `);
  dispatch = (selector, type, fields = {}) => {
    const event = Object.assign(new Event(type, { bubbles: true }), fields);
    document.querySelector(selector).dispatchEvent(event);
  };
  jest.useFakeTimers();
  installGlobals({ window: {
    setTimeout, clearTimeout,
    requestAnimationFrame: callback => setTimeout(callback, 16),
    cancelAnimationFrame: clearTimeout,
  } });
  invalidate = undefined;
});

async function mount() {
  const { default: content } = await import('../../app/entrypoints/content');
  content.main({ onInvalidated: fn => { invalidate = fn; } });
}

afterEach(() => {
  invalidate?.();
  jest.useRealTimers();
  restoreGlobals();
});

test('refresh travels from the input through background, Gemini and storage to the badge', async () => {
  queueFetch(tokenPage(), rpc([[null, 0.3, 1], [null, 0.8, 2]]), new Response('', { status: 401 }));
  await startBackground();
  await mount();
  expect(document.querySelector('input-area-v2').nextElementSibling).toBe(host());
  expect(label()).toBe('Loading…');
  await settle();
  expect(label()).toBe('70% | W: 20%');
  dispatch('rich-textarea span', 'keydown', { key: 'Enter' });
  jest.advanceTimersByTime(3000);
  await settle();
  expect(label()).toBe('No data');
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('shows cached data even when background messaging fails', async () => {
  await saveLimits(cached);
  browser.runtime.sendMessage.mockRejectedValueOnce(new Error('disconnected'));
  await mount();
  await settle();
  expect(label()).toBe('70%');
});

test('late initial read cannot replace a newer storage notification', async () => {
  const pending = Promise.withResolvers();
  browser.storage.local.get.mockReturnValueOnce(pending.promise);
  await mount();
  await saveLimits(cached);
  expect(label()).toBe('70%');
  pending.resolve({});
  await settle();
  expect(label()).toBe('70%');
});

test('mounts on a late form and moves the same badge to replacement input containers', async () => {
  document.body.innerHTML = '';
  await mount();
  expect(host()).toBeNull();
  let original;
  for (const [markup, selector] of [
    ['<form><rich-textarea></rich-textarea></form>', 'form'],
    ['<div class="input-area-container"></div>', '.input-area-container'],
    ['<input-area-v2></input-area-v2>', 'input-area-v2'],
  ]) {
    document.body.innerHTML = markup;
    await settle();
    jest.advanceTimersByTime(16);
    original ??= host();
    expect(original).not.toBeNull();
    expect(document.querySelector(selector).nextElementSibling).toBe(original);
    expect(document.querySelectorAll('#' + BADGE_HOST_ID)).toHaveLength(1);
  }
});

test('ignores edits and unrelated controls, debounces repeated sends for three seconds', async () => {
  await mount();
  const send = browser.runtime.sendMessage;
  expect(send).toHaveBeenCalledWith({ type: 'REFRESH_LIMITS', provider: 'gemini' });
  for (const fields of [{ shiftKey: true }, { isComposing: true }, { repeat: true }, { key: 'a' }]) {
    dispatch('rich-textarea span', 'keydown', { key: 'Enter', ...fields });
  }
  dispatch('.other', 'keydown', { key: 'Enter' });
  dispatch('.other', 'click');
  jest.advanceTimersByTime(3000);
  expect(send).toHaveBeenCalledTimes(1);
  dispatch('rich-textarea', 'keydown', { key: 'Enter' });
  jest.advanceTimersByTime(2000);
  dispatch('button i', 'click');
  jest.advanceTimersByTime(2999);
  expect(send).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(1);
  expect(send).toHaveBeenCalledTimes(2);
  dispatch('button[aria-label*="Отправить"]', 'click');
  jest.advanceTimersByTime(3000);
  expect(send).toHaveBeenCalledTimes(3);
});

test('invalidation removes the badge, cancels pending work and stops observing changes', async () => {
  await mount();
  dispatch('button i', 'click');
  document.body.append(document.createElement('div'));
  await settle();
  invalidate();
  invalidate = undefined;
  expect(browser.storage.onChanged.size).toBe(0);
  expect(jest.getTimerCount()).toBe(0);
  dispatch('rich-textarea', 'keydown', { key: 'Enter' });
  document.body.append(document.createElement('div'));
  await settle();
  jest.advanceTimersByTime(5000);
  expect(host()).toBeNull();
  expect(browser.runtime.sendMessage).toHaveBeenCalledTimes(1);
});
