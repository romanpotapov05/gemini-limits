import { afterEach, expect, setSystemTime, test } from 'bun:test';
import { fetchGeminiLimits } from '../../app/providers/gemini/api';
import { queueFetch } from '../helpers/gemini';
import { restoreGlobals } from '../helpers/environment';

afterEach(() => {
  restoreGlobals();
  setSystemTime();
});

// Exercise the private Retry-After parser through the session error path.
for (const [header, seconds] of [
  [null, 60], ['invalid', 60], ['5', 60], ['123', 123], ['3600', 1800],
  ['Sun, 01 Mar 2026 10:03:00 GMT', 180],
  ['Sun, 01 Mar 2026 09:59:00 GMT', 60],
]) {
  test(`Retry-After ${header} yields ${seconds}s`, async () => {
    setSystemTime(new Date('2026-03-01T10:00:00Z'));
    const headers = header ? { 'Retry-After': header } : {};
    queueFetch(new Response('', { status: 429, headers }));
    await expect(fetchGeminiLimits()).rejects.toMatchObject({
      code: 'RATE_LIMITED', retryAfterMs: seconds * 1000,
    });
  });
}
