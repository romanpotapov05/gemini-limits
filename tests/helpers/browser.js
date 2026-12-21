import { mock } from 'bun:test';
import { installGlobals } from './environment';

function browserEvent() {
  const listeners = new Set();
  return {
    addListener: fn => listeners.add(fn),
    removeListener: fn => listeners.delete(fn),
    emit: (...args) => Array.from(listeners, fn => fn(...args)),
    get size() { return listeners.size; },
  };
}

export function installBrowser() {
  const data = {};
  const onChanged = browserEvent();
  const local = {
    get: mock(async key => ({ [key]: structuredClone(data[key]) })),
    set: mock(async entries => {
      const changes = {};
      for (const [key, value] of Object.entries(entries)) {
        data[key] = structuredClone(value);
        changes[key] = { newValue: structuredClone(value) };
      }
      onChanged.emit(changes, 'local');
    }),
    remove: mock(async key => {
      const oldValue = data[key];
      delete data[key];
      onChanged.emit({ [key]: { oldValue } }, 'local');
    }),
  };
  const onMessage = browserEvent();
  const runtime = {
    onInstalled: browserEvent(),
    onStartup: browserEvent(),
    onMessage,
    getURL: path => 'chrome-extension://test' + path,
    sendMessage: mock(message => new Promise(resolve => {
      const responses = onMessage.emit(message, {}, resolve);
      if (!responses.includes(true)) resolve(undefined);
    })),
  };
  const scheduled = new Map();
  const alarms = {
    onAlarm: browserEvent(),
    get: mock(async name => scheduled.get(name)),
    create: mock(async (name, options) => { scheduled.set(name, options); }),
  };
  const browser = {
    storage: { local, onChanged }, runtime, alarms,
    tabs: { create: mock(async () => ({})) },
  };
  installGlobals({
    browser,
    defineBackground: start => start,
    defineContentScript: script => script,
  });
  return browser;
}

export async function startBackground() {
  const { default: start } = await import('../../app/entrypoints/background');
  start();
}
