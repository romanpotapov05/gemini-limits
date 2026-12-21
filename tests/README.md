# Testing Usage Limits for Gemini

Run from the repository root with Bun 1.4.5 (the version used for verification).

```sh
bun install --frozen-lockfile
bun run test
```

Run a subset with `bun test tests/integration` or `bun test tests/unit`.
Use `bun run test --coverage` for line and function coverage. The overall
coverage figure includes the test helpers.

## Integration scenarios

| File | Scenarios |
| --- | --- |
| [content](integration/content.test.js) | Initial refresh through messaging, background requests, storage and Shadow DOM. Clearing the badge on sign-out. Cached display when messaging fails. A late initial read racing a storage change. Late and replaced inputs, including form and container fallbacks. Enter and English/Russian send clicks, debounce timing, ignored edits and unrelated events. Cleanup on invalidation. |
| [background](integration/background.test.js) | Install, update and startup polling. Welcome tab on first install. Alarm reuse and filtering. Concurrent refreshes share requests. Rate limiting persists a deadline, rounds the alarm delay up and resumes at expiry. Transient errors retain the cache, sign-out clears it. Recovery from failed storage and alarm operations. |
| [api](integration/api.test.js) | Credentialed session request and encoded token exchange. Prefixed, framed and unframed RPC data. Skipping damaged frames and unrelated entries. Ratio rounding, missing values, reset timestamp formats, invalid rows and unusable payloads. HTTP authentication failures, server errors and rejected requests at both stages. |
| [storage](integration/storage.test.js) | Save, read, clear and unsubscribe. Filtering by storage area and provider key. Rejection of malformed records and nonfinite fields on reads and updates. |

## Unit scenarios

- [Badge](unit/badge.test.js) checks the weekly fallback, status color boundaries,
  short-window priority, local reset formatting, tooltip text and empty state.
- [Retry delay](unit/retry.test.js) checks seconds, HTTP dates, expired dates,
  missing or invalid headers and minimum/maximum bounds. The parser is private,
  so these cases use a single synthetic 429 through the public API.

## Test boundaries

The helpers substitute WXT registration functions, extension events, local
storage, alarms, tabs and fetch. LinkeDOM provides DOM events, selectors and
Shadow DOM. Content tests use Bun fake timers and simulate animation frames.
Tests replace globals and restore them after each case. Run them sequentially
within a process.

- No real Gemini account, cookies or network are used. Synthetic responses
  cannot detect changes to Gemini's markup, token format or RPC schema.
  Rejected fetches simulate network failures without waiting for a real timeout.
- No packaged extension runs in Chrome or Firefox. Browser permissions,
  service-worker suspension and restart, cross-context delivery timing, actual
  alarm scheduling and persistence across browser restarts remain unverified.
- DOM assertions cover state and placement. They do not verify layout, CSS
  rendering, native tooltip appearance or the static welcome page's contents.
  The install test checks the welcome tab URL.
