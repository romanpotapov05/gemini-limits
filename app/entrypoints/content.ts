import { getLimits, watchLimits } from '../core/storage';
import type { UsageLimits } from '../core/types';
import { createLimitBadge } from '../ui/badge';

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

function isPromptInput(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(target.closest('rich-textarea, [contenteditable="true"]'))
  );
}

function isSendButton(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(
      target.closest(
        'button.send-button, button[aria-label*="Send" i], button[aria-label*="Отправить" i]',
      ),
    )
  );
}

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  main(ctx) {
    const badge = createLimitBadge();
    let refreshTimer: number | null = null;
    let mountFrame: number | null = null;
    let invalidated = false;
    let receivedStorageUpdate = false;

    const updateLimits = (limits: UsageLimits | null) => {
      if (invalidated) return;
      badge.update(limits);
    };

    const mountIfNeeded = () => {
      if (invalidated) return;
      const anchor = findInputAnchor();
      if (!anchor || anchor.nextElementSibling === badge.host) return;

      applyHostStyles(badge.host);
      anchor.after(badge.host);
    };

    const scheduleMount = () => {
      if (invalidated || mountFrame !== null) return;
      mountFrame = window.requestAnimationFrame(() => {
        mountFrame = null;
        mountIfNeeded();
      });
    };

    const requestRefresh = () => {
      if (invalidated) return;
      void browser.runtime
        .sendMessage({ type: 'REFRESH_LIMITS', provider: PROVIDER })
        .catch(() => {});
    };

    const scheduleRefresh = () => {
      if (invalidated) return;
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        requestRefresh();
      }, REFRESH_DELAY_MS);
    };

    const handleKeydown = (event: KeyboardEvent) => {
      if (
        event.key === 'Enter' &&
        !event.shiftKey &&
        !event.isComposing &&
        !event.repeat &&
        isPromptInput(event.target)
      ) {
        scheduleRefresh();
      }
    };

    const handleClick = (event: MouseEvent) => {
      if (isSendButton(event.target)) {
        scheduleRefresh();
      }
    };

    const unwatch = watchLimits(PROVIDER, (limits) => {
      receivedStorageUpdate = true;
      updateLimits(limits);
    });
    void getLimits(PROVIDER)
      .catch(() => null)
      .then((limits) => {
        if (!receivedStorageUpdate) updateLimits(limits);
      });
    requestRefresh();

    mountIfNeeded();
    const observer = new MutationObserver(scheduleMount);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('click', handleClick);

    ctx.onInvalidated(() => {
      invalidated = true;
      observer.disconnect();
      unwatch();
      document.removeEventListener('keydown', handleKeydown);
      document.removeEventListener('click', handleClick);
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      if (mountFrame !== null) {
        window.cancelAnimationFrame(mountFrame);
      }
      badge.host.remove();
    });
  },
});
