# Lead Scoring Assistant — FE-08 Completed

This project completes the **Error states, empty states, edge cases (FE-08)** checkpoint for the existing AI lead-scoring interface.

## Implemented requirements

- First-run empty state with useful click-to-fill examples.
- Whitespace/empty-input protection and disabled send state.
- Layout-matched loading skeleton for pending or intentionally slow requests.
- Global `useChat` error handling with a retry action that retries the failed message instead of duplicating the conversation.
- Designed network/service failure state.
- Designed AI mid-stream interruption state that preserves partial text and offers retry.
- Friendly HTTP 429/rate-limit state.
- Designed no-results state with a useful next action.
- Tool execution error state for invalid budgets, including retry.
- `app/error.tsx` route error boundary plus a dedicated `/route-error` sabotage route.
- `app/loading.tsx` route-level loading UI and `app/not-found.tsx`.
- Stop-generation action while a request is pending/streaming.
- Offline browser detection.
- Mobile Safari safeguards: `100dvh`, 16px composer font, safe-area padding, contained scrolling, and responsive cards.
- Accessible focus states, labels, `aria-live`, alerts, and reduced-motion support.

## Run locally

```bash
npm install
cp .env.local.example .env.local
# Add your Google Gemini key to .env.local
npm run dev
```

Open `http://localhost:3000`.

## Reviewer test controls

Expand **Reviewer test controls** above the composer and choose the behavior for the next request:

1. **Normal request** — live Gemini + scoreLead tool.
2. **Slow response** — pauses before the live request so the skeleton is visible.
3. **Network failure** — returns HTTP 503 before the stream starts.
4. **Mid-stream failure** — streams partial text and then emits a recoverable stream error.
5. **Rate limit (429)** — returns a real HTTP 429 response.
6. **No results** — returns a successful stream that renders the no-results UI.
7. **Route error test** — opens `/route-error`, intentionally throws, and is caught by `app/error.tsx`.

The Retry button automatically switches the retry to **Normal request**, preventing a test failure from looping.

## Manual sabotage checklist

Also verify real browser conditions in Chrome DevTools:

- Network → **Offline**, then send a message.
- Network → **Slow 3G**, then send a message.
- Start a response and click **Stop**.
- Enter only spaces and confirm Send stays disabled.
- Clear the conversation and confirm the first-run empty state returns.
- Test a narrow mobile viewport and, where possible, real iOS Safari.

## Suggested submission recording

Record these in one short clip:

1. Happy path: submit a complete lead and show the score card.
2. Mid-stream failure: choose the test mode, show the partial response and error, then click Retry and show recovery.
3. No-results or rate-limit state.
4. Mobile responsive view.

## Suggested portal notes

> Implemented first-run and no-results empty states, whitespace validation, layout-matched skeletons, route and chat error handling, network/429/mid-stream recovery, and a retry that only re-runs the failed message. Added reviewer test controls for deterministic sabotage and verified responsive `100dvh`/safe-area behavior for mobile Safari.

## Deployment

Deploy to Vercel and add `GOOGLE_GENERATIVE_AI_API_KEY` under **Project Settings → Environment Variables**. Submit the public preview URL plus a public recording or screenshots showing the happy path and at least two handled failure states.
