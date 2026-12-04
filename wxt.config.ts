import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'app',
  manifest: ({ browser }) => ({
    name: 'Usage Limits for Gemini',
    description:
      'Displays your remaining Gemini usage limits directly inside the chat interface.',
    version: '1.0.0',
    permissions: ['storage', 'alarms'],
    host_permissions: ['https://gemini.google.com/*'],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'usage-limits-for-gemini@romanpotapov.dev',
          strict_min_version: '109.0',
        },
      },
    }),
  }),
  webExt: {
    startUrls: ['https://gemini.google.com'],
  },
});