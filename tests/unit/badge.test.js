import { afterEach, beforeEach, expect, test } from 'bun:test';
import { createLimitBadge } from '../../app/ui/badge';
import { installDOM, restoreGlobals } from '../helpers/environment';

beforeEach(() => { installDOM(); });
afterEach(restoreGlobals);

for (const [percent, color] of [
  [0, '#ef4444'], [15, '#ef4444'], [16, '#f59e0b'], [35, '#f59e0b'], [36, '#22c55e'],
]) {
  test(`weekly-only badge uses correct status at ${percent}% and omits unknown reset`, () => {
    const badge = createLimitBadge();
    badge.update({ windows: [{ type: 'weekly', remainingPercent: percent, resetAt: 0 }] });
    const root = badge.host.shadowRoot;
    expect(root.querySelector('.dot').style.background).toBe(color);
    expect(root.querySelector('.text').textContent).toBe(`W: ${percent}%`);
    expect(root.querySelector('.pill').title).toBe(`Weekly window: ${percent}% left`);
  });
}

test('short window takes priority and reset times follow local formatting', () => {
  const badge = createLimitBadge();
  const root = badge.host.shadowRoot;
  const short = new Date('2026-03-01T10:00:00Z');
  const weekly = new Date('2026-03-06T15:22:00Z');
  const time = short.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  badge.update({ windows: [
    { type: 'weekly', remainingPercent: 5, resetAt: weekly.getTime() },
    { type: 'short', remainingPercent: 85, resetAt: short.getTime() },
  ] });
  expect(root.querySelector('.dot').style.background).toBe('#22c55e');
  expect(root.querySelector('.text').textContent).toBe(`85% · ${time} | W: 5%`);
  expect(root.querySelector('.pill').title).toBe(
    `Short window: 85% left (resets ${time})\nWeekly window: 5% left (resets ${weekly.toLocaleString()})`,
  );
  badge.update({ windows: [] });
  expect(root.querySelector('.text').textContent).toBe('No data');
  expect(root.querySelector('.dot').style.background).toBe('#9ca3af');
  expect(root.querySelector('.pill').title).toBe('Gemini usage limits');
});
