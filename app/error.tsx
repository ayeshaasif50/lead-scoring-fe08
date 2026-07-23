'use client';

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="route-error-page">
      <section className="route-error-card" role="alert">
        <div className="route-error-icon" aria-hidden="true">!</div>
        <p className="eyebrow">Route error handled</p>
        <h1>Something went wrong</h1>
        <p>
          This page failed safely instead of showing a blank screen. Try the route again or return to the lead-scoring assistant.
        </p>
        <div className="route-error-actions">
          <button type="button" onClick={reset}>Try again</button>
          <a href="/">Return home</a>
        </div>
      </section>
    </main>
  );
}
