import { saveLimits } from '../core/storage';
import { fetchGeminiLimits } from '../providers/gemini/api';

const ALARM_NAME = 'poll-gemini-limits';
const POLL_INTERVAL_MINUTES = 2;

let inFlight: Promise<void> | null = null;

async function syncGeminiLimits(): Promise<void> {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const limits = await fetchGeminiLimits();
      await saveLimits(limits);
      console.log('[gemini-limits] synced:', limits);
    } catch (err) {
      console.error('[gemini-limits] sync failed:', err);
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export default defineBackground(() => {
  browser.alarms.create(ALARM_NAME, { periodInMinutes: POLL_INTERVAL_MINUTES });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
      void syncGeminiLimits();
    }
  });

  void syncGeminiLimits();

  browser.runtime.onMessage.addListener((message) => {
    if (message?.type === 'REFRESH_LIMITS' && message?.provider === 'gemini') {
      return syncGeminiLimits();
    }
  });
});

browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') {
      void browser.tabs.create({
        url: browser.runtime.getURL('/welcome.html'),
      });
    }
  });