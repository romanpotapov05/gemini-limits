import { clearLimits, saveLimits } from '../core/storage';
import { fetchGeminiLimits, GeminiApiError } from '../providers/gemini/api';

const ALARM_NAME = 'poll-gemini-limits';
const RETRY_UNTIL_KEY = 'retryUntil:gemini';
const POLL_INTERVAL_MINUTES = 2;

let inFlight: Promise<boolean> | null = null;

async function getRetryUntil(): Promise<number> {
  try {
    const result = await browser.storage.local.get(RETRY_UNTIL_KEY);
    const value = result[RETRY_UNTIL_KEY];
    return typeof value === 'number' && Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

async function setRetryUntil(timestamp: number): Promise<void> {
  try {
    await browser.storage.local.set({ [RETRY_UNTIL_KEY]: timestamp });
  } catch {
    // ignore storage errors
  }
}

async function ensureAlarm(): Promise<void> {
  try {
    const existing = await browser.alarms.get(ALARM_NAME);
    if (!existing) {
      await browser.alarms.create(ALARM_NAME, {
        periodInMinutes: POLL_INTERVAL_MINUTES,
      });
    }
  } catch {
    // ignore alarm errors
  }
}

async function scheduleBackoff(retryAfterMs: number): Promise<void> {
  const retryUntil = Date.now() + retryAfterMs;
  await setRetryUntil(retryUntil);
  const delayInMinutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
  try {
    await browser.alarms.create(ALARM_NAME, {
      delayInMinutes,
      periodInMinutes: POLL_INTERVAL_MINUTES,
    });
  } catch {
    // ignore alarm errors
  }
}

async function syncGeminiLimits(): Promise<boolean> {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const retryUntil = await getRetryUntil();
      if (Date.now() < retryUntil) {
        return false;
      }

      const limits = await fetchGeminiLimits();
      await saveLimits(limits);
      return true;
    } catch (err) {
      if (err instanceof GeminiApiError) {
        if (err.code === 'UNAUTHENTICATED') {
          await clearLimits('gemini').catch(() => {});
        } else if (err.code === 'RATE_LIMITED' && err.retryAfterMs) {
          await scheduleBackoff(err.retryAfterMs);
        }
        if (err.code !== 'UNAUTHENTICATED') {
          console.warn(`[gemini-limits] sync failed: ${err.code}`);
        }
      } else {
        console.warn('[gemini-limits] sync failed: UNKNOWN');
      }
      return false;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    void ensureAlarm();
    void syncGeminiLimits();
    if (reason === 'install') {
      void browser.tabs
        .create({ url: browser.runtime.getURL('/welcome.html') })
        .catch(() => {});
    }
  });

  browser.runtime.onStartup.addListener(() => {
    void ensureAlarm();
    void syncGeminiLimits();
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
      void syncGeminiLimits();
    }
  });

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'REFRESH_LIMITS' && message?.provider === 'gemini') {
      void syncGeminiLimits()
        .then((ok) => sendResponse({ ok }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    return false;
  });

  void ensureAlarm();
});
