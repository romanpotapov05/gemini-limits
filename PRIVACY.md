# Privacy Policy — Usage Limits for Gemini

**Usage Limits for Gemini** is an open-source browser extension that displays your remaining Gemini usage limits directly inside the `gemini.google.com` interface.

## Data Accessed & Processed
- **Destination:** All network requests are sent exclusively to Google (`https://gemini.google.com`) using your existing browser session cookies and a session-derived XSRF token (`at`) to retrieve your current usage quota.
- **Background Polling:** The extension periodically polls `https://gemini.google.com` in the background to keep the displayed quota up to date.
- **Local Storage:** Normalized quota percentages, reset timestamps, and rate-limit backoff timestamps are stored locally in your browser via `browser.storage.local`.
- **Automatic Cleanup:** Cached quota data is automatically cleared if your Gemini session becomes unauthenticated.

## Data Sharing & Tracking
- **No developer or third-party servers:** Aside from direct first-party requests to Google (`https://gemini.google.com`), the extension never transmits your data, cookies, tokens, or prompts anywhere.
- **No analytics or tracking:** No telemetry, advertising, or user tracking is included.
- **No data sale:** We do not collect, sell, or share any personal information.

## Chrome Web Store Limited Use Disclosure
The use of information received from Google APIs or `gemini.google.com` adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-privacy), including the Limited Use requirements.

## Contact
If you have questions about this policy, open an issue in the project's GitHub repository.