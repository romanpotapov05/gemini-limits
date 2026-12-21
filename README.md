# gemini-limits

Lightweight, local-only browser extension that displays Gemini usage limits directly in the chat input.

## Install

- [Install for Chrome](https://chromewebstore.google.com/detail/usage-limits-for-gemini/limakandijkegdcfhjpchnadmebfbajn) from the Chrome Web Store
- [Install for Firefox](https://addons.mozilla.org/en-US/firefox/addon/usage-limits-for-gemini/) from Firefox Add-ons

## Development

```bash
bun install
bun run dev:firefox
```

### Persisting your session (optional)

By default, WXT launches a clean temporary browser profile on every run. To stay logged into your Google account during development:

1. Create a local profile directory:
   ```bash
   mkdir -p .wxt/firefox-profile
   ```

2. Create `web-ext.config.ts` in the project root (already ignored by Git):
   ```ts
   import { defineWebExtConfig } from 'wxt';

   export default defineWebExtConfig({
     firefoxProfile: '.wxt/firefox-profile',
     keepProfileChanges: true,
   });
   ```

## Tests

After `bun install`, run `bun run test`. The suite runs offline with synthetic
Gemini responses. See [tested scenarios and limitations](tests/README.md).
