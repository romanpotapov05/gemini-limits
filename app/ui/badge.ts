import type { UsageLimits } from '../core/types';

export const BADGE_HOST_ID = 'gemini-limits-badge-host';

function formatTime(ms: number): string {
  if (!ms) return '--:--';
  return new Date(ms).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusColor(remainingPercent: number): string {
  if (remainingPercent <= 15) return '#ef4444';
  if (remainingPercent <= 35) return '#f59e0b';
  return '#22c55e';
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

  shadow.innerHTML = `
    <style>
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
      .muted {
        opacity: 0.7;
      }
    </style>
    <div class="pill" title="Gemini usage limits">
      <span class="dot"></span>
      <span class="text">Loading…</span>
    </div>
  `;

  const pill = shadow.querySelector<HTMLDivElement>('.pill')!;
  const dot = shadow.querySelector<HTMLSpanElement>('.dot')!;
  const text = shadow.querySelector<HTMLSpanElement>('.text')!;

  const update = (limits: UsageLimits | null) => {
    if (!limits || limits.windows.length === 0) {
      dot.style.background = '#9ca3af';
      text.textContent = 'No data';
      return;
    }

    const shortWin = limits.windows.find((w) => w.type === 'short');
    const weeklyWin = limits.windows.find((w) => w.type === 'weekly');
    const primary = shortWin ?? weeklyWin!;

    dot.style.background = getStatusColor(primary.remainingPercent);

    const parts: string[] = [];
    if (shortWin) {
      parts.push(`${shortWin.remainingPercent}% · ${formatTime(shortWin.resetAt)}`);
    }
    if (weeklyWin) {
      parts.push(`W: ${weeklyWin.remainingPercent}%`);
    }

    text.textContent = parts.join(' | ');

    const tooltipLines = [
      shortWin &&
        `Short window: ${shortWin.remainingPercent}% left (resets ${formatTime(shortWin.resetAt)})`,
      weeklyWin &&
        `Weekly window: ${weeklyWin.remainingPercent}% left (resets ${new Date(weeklyWin.resetAt).toLocaleString()})`,
    ].filter(Boolean);

    pill.title = tooltipLines.join('\n');
  };

  return { host, update };
}