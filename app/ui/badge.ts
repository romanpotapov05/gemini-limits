import type { LimitWindow, UsageLimits } from '../core/types';

export const BADGE_HOST_ID = 'gemini-limits-badge-host';

const COLORS = {
  neutral: '#9ca3af',
  danger: '#ef4444',
  warning: '#f59e0b',
  ok: '#22c55e',
} as const;

const BADGE_STYLES = `
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    border-radius: 999px;
    font-family: system-ui, -apple-system, sans-serif;
    font-size: 12px;
    line-height: 1.4;
    color: inherit;
    background: rgba(128, 128, 128, 0.14);
    border: 1px solid rgba(128, 128, 128, 0.22);
    user-select: none;
    cursor: default;
    white-space: nowrap;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #9ca3af;
    flex-shrink: 0;
  }
`;

function formatTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusColor(remainingPercent: number): string {
  if (remainingPercent <= 15) return COLORS.danger;
  if (remainingPercent <= 35) return COLORS.warning;
  return COLORS.ok;
}

function buildTooltip(shortWin?: LimitWindow, weeklyWin?: LimitWindow): string {
  const lines = [
    shortWin &&
      `Short window: ${shortWin.remainingPercent}% left` +
        (shortWin.resetAt ? ` (resets ${formatTime(shortWin.resetAt)})` : ''),
    weeklyWin &&
      `Weekly window: ${weeklyWin.remainingPercent}% left` +
        (weeklyWin.resetAt ? ` (resets ${new Date(weeklyWin.resetAt).toLocaleString()})` : ''),
  ].filter(Boolean);

  return lines.join('\n') || 'Gemini usage limits';
}

export interface LimitBadge {
  host: HTMLElement;
  update: (limits: UsageLimits | null) => void;
}

export function createLimitBadge(): LimitBadge {
  const host = document.createElement('div');
  host.id = BADGE_HOST_ID;
  host.style.display = 'inline-flex';
  host.style.alignItems = 'center';

  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = BADGE_STYLES;

  const pill = document.createElement('div');
  pill.className = 'pill';
  pill.title = 'Gemini usage limits';

  const dot = document.createElement('span');
  dot.className = 'dot';

  const text = document.createElement('span');
  text.className = 'text';
  text.textContent = 'Loading…';

  pill.append(dot, text);
  shadow.append(style, pill);

  const update = (limits: UsageLimits | null) => {
    const windows = Array.isArray(limits?.windows) ? limits.windows : [];
    const shortWin = windows.find((w) => w.type === 'short');
    const weeklyWin = windows.find((w) => w.type === 'weekly');
    const primary = shortWin ?? weeklyWin;

    if (!primary) {
      dot.style.background = COLORS.neutral;
      text.textContent = 'No data';
      pill.title = 'Gemini usage limits';
      return;
    }

    dot.style.background = getStatusColor(primary.remainingPercent);

    const parts: string[] = [];
    if (shortWin) {
      const reset = shortWin.resetAt ? ` · ${formatTime(shortWin.resetAt)}` : '';
      parts.push(`${shortWin.remainingPercent}%${reset}`);
    }
    if (weeklyWin) {
      parts.push(`W: ${weeklyWin.remainingPercent}%`);
    }

    text.textContent = parts.join(' | ');
    pill.title = buildTooltip(shortWin, weeklyWin);
  };

  return { host, update };
}
