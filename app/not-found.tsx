export default function NotFound() {
  return (
    <main className="route-error-page">
      <section className="route-error-card">
        <div className="route-error-icon" aria-hidden="true">404</div>
        <p className="eyebrow">Page not found</p>
        <h1>This route does not exist</h1>
        <p>The requested page may have moved. Your lead-scoring workspace is still available.</p>
        <div className="route-error-actions">
          <a href="/">Return home</a>
        </div>
      </section>
    </main>
  );
}
