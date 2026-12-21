import { parseHTML } from 'linkedom';

const originals = new Map();

export function installGlobals(values) {
  for (const [key, value] of Object.entries(values)) {
    if (!originals.has(key)) originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
}

export function restoreGlobals() {
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
  originals.clear();
}

export function installDOM(html = '') {
  const { document, Element, MutationObserver, Event } = parseHTML(
    `<html><body>${html}</body></html>`,
  );
  installGlobals({ document, Element, MutationObserver });
  return { document, Event };
}

// Let fire-and-forget browser listeners and their promise chains finish.
export const settle = () => new Promise(resolve => setImmediate(resolve));
