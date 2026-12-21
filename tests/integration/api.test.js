import { afterEach, expect, setSystemTime, test } from 'bun:test';
import { fetchGeminiLimits, GeminiApiError } from '../../app/providers/gemini/api';
import { restoreGlobals } from '../helpers/environment';
import { queueFetch, rpc, tokenPage } from '../helpers/gemini';

afterEach(() => {
  restoreGlobals();
  setSystemTime();
});

test('exchanges the session token for usage and skips unrelated or broken frames', async () => {
  const now = new Date('2026-03-01T10:00:00Z');
  setSystemTime(now);
  const frames = [
    '[broken',
    JSON.stringify([['wrb.fr', 'other', '[null,[]]'], ['wrb.fr', 'jSf9Qc', 'bad']]),
    await rpc([[null, 0.126, 1, [[123]]], [null, 1, 2, [456]]]).text(),
  ];
  const raw = ")]}'\n\n" + frames.map(frame => frame.length + '\r\n' + frame).join('\n');
  const fetch = queueFetch(tokenPage(), new Response(raw));
  expect(await fetchGeminiLimits()).toEqual({
    provider: 'gemini', updatedAt: now.getTime(),
    windows: [
      { type: 'short', usedPercent: 13, remainingPercent: 87, resetAt: 123000 },
      { type: 'weekly', usedPercent: 100, remainingPercent: 0, resetAt: 456000 },
    ],
  });
  expect(fetch).toHaveBeenCalledTimes(2);
  const [[appUrl, session], [url, request]] = fetch.mock.calls;
  expect(appUrl).toBe('https://gemini.google.com/app');
  expect(session.credentials).toBe('include');
  expect(url).toBe('https://gemini.google.com/_/BardChatUi/data/batchexecute?rpcids=jSf9Qc&source-path=/usage');
  expect(request.method).toBe('POST');
  expect(request.credentials).toBe('include');
  const body = new URLSearchParams(request.body);
  expect(body.get('at')).toBe('test+token&=');
  expect(JSON.parse(body.get('f.req'))).toEqual([[['jSf9Qc', '[]', null, 'generic']]]);
});

test('accepts unframed data, defaults missing usage and filters invalid windows', async () => {
  queueFetch(tokenPage(), rpc([
    null, [null, 0, 3], [null, -0.1, 1], [null, 1.01, 2], [null, '0', 1],
    [null, 0, 1, -1], [null, 0, 2, 9e12], [null, 0, 2, '123'],
    [null, null, 2], [null, 0, 1, 123],
  ]));
  expect((await fetchGeminiLimits()).windows).toEqual([
    { type: 'weekly', usedPercent: 0, remainingPercent: 100, resetAt: 0 },
    { type: 'short', usedPercent: 0, remainingPercent: 100, resetAt: 123000 },
  ]);
});

for (const [name, response] of [
  ['invalid JSON', new Response('oops')],
  ['missing RPC', new Response('[["wrb.fr","other","[]"]]')],
  ['invalid payload', new Response('[["wrb.fr","jSf9Qc","{}"]]')],
  ['empty windows', rpc([])],
  ['only invalid rows', rpc([[null, 2, 1]])],
]) {
  test('rejects ' + name, async () => {
    queueFetch(tokenPage(), response);
    await expect(fetchGeminiLimits()).rejects.toMatchObject({ code: 'PARSE_ERROR' });
  });
}

for (const stage of ['session', 'RPC']) {
  for (const [failure, code] of [
    [401, 'UNAUTHENTICATED'], [403, 'UNAUTHENTICATED'], [503, 'NETWORK'], ['offline', 'NETWORK'],
  ]) {
    test(`${stage} maps ${failure} to ${code}`, async () => {
      const error = failure === 'offline' ? new Error('offline') : new Response('', { status: failure });
      const fetch = stage === 'session' ? queueFetch(error) : queueFetch(tokenPage(), error);
      const result = fetchGeminiLimits();
      await expect(result).rejects.toBeInstanceOf(GeminiApiError);
      await expect(result).rejects.toMatchObject({ code });
      expect(fetch).toHaveBeenCalledTimes(stage === 'session' ? 1 : 2);
    });
  }
}
