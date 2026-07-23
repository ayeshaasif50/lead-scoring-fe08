'use client';

import { useState } from 'react';

export default function RouteErrorTestPage() {
  const [shouldThrow, setShouldThrow] = useState(false);

  if (shouldThrow) {
    throw new Error(
      'Intentional route error used to verify app/error.tsx.'
    );
  }

  return (
    <main className="route-error-page">
      <section className="route-error-card">
        <div className="route-error-icon" aria-hidden="true">
          !
        </div>

        <p className="eyebrow">Error-boundary test</p>

        <h1>Test the route error state</h1>

        <p>
          This page is safe during deployment. Click the button below
          to test the designed error screen.
        </p>

        <div className="route-error-actions">
          <button
            type="button"
            onClick={() => setShouldThrow(true)}
          >
            Trigger test error
          </button>

          <a href="/">Return home</a>
        </div>
      </section>
    </main>
  );
}