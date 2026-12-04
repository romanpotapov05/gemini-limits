import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'app',
  manifest: ({ browser }) => ({
    name: 'Usage Limits for Gemini',
    description:
      'Displays your remaining Gemini usage limits directly inside the chat interface.',
    version: '1.0.0',
    incognito: 'not_allowed',
    permissions: ['storage', 'alarms'],
    host_permissions: ['https://gemini.google.com/*'],
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'usage-limits-for-gemini@romanpotapov.dev',
          strict_min_version: '140.0',
          data_collection_permissions: {
            required: ['none'],
          },
        },
      },
    }),
  }),
  webExt: {
    startUrls: ['https://gemini.google.com'],
  },
});