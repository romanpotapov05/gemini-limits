import { getLimits, watchLimits } from '../core/storage';
import type { UsageLimits } from '../core/types';
import { BADGE_HOST_ID, createLimitBadge } from '../ui/badge';

const PROVIDER = 'gemini' as const;
const REFRESH_DELAY_MS = 3000;

function findInputAnchor(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('input-area-v2') ??
    document.querySelector<HTMLElement>('.input-area-container') ??
    document.querySelector<HTMLElement>('rich-textarea')?.closest('form') ??
    null
  );
}

function applyHostStyles(host: HTMLElement): void {
  host.style.display = 'flex';
  host.style.justifyContent = 'center';
  host.style.margin = '8px auto 0';
}

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  main(ctx) {
    const badge = createLimitBadge();
    let currentLimits: UsageLimits | null = null;
    let refreshTimer: number | null = null;

    const updateLimits = (limits: UsageLimits | null) => {
      currentLimits = limits;
      badge.update(limits);
    };

    const mountIfNeeded = () => {
      if (document.getElementById(BADGE_HOST_ID)) return;
      const anchor = findInputAnchor();
      if (!anchor) return;

      applyHostStyles(badge.host);
      anchor.after(badge.host);
      badge.update(currentLimits);
    };

    const scheduleRefresh = () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshTimer = window.setTimeout(() => {
        void browser.runtime.sendMessage({
          type: 'REFRESH_LIMITS',
          provider: PROVIDER,
        });
      }, REFRESH_DELAY_MS);
    };

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && !event.shiftKey) {
        scheduleRefresh();
      }
    };

    void getLimits(PROVIDER).then(updateLimits);
    const unwatch = watchLimits(PROVIDER, updateLimits);

    mountIfNeeded();
    const observer = new MutationObserver(mountIfNeeded);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', handleKeydown);

    ctx.onInvalidated(() => {
      observer.disconnect();
      unwatch();
      document.removeEventListener('keydown', handleKeydown);
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      badge.host.remove();
    });
  },
});