export function Header({ health }) {
  const dbConnected = health?.database?.connected;
  const dbStatus = health?.database?.status || 'checking';

  return (
    <header className="site-header">
      <div className="brand">
        <h1 className="brand-mark">Wordhaven</h1>
        <span className="brand-tagline">English Dictionary &amp; Personal Vocabulary Notebook</span>
      </div>

      <div
        className={`health-pill ${dbConnected ? 'ok' : 'warn'}`}
        title={
          dbConnected
            ? `MongoDB connected (${health?.database?.name || 'database'})`
            : `Database status: ${dbStatus}`
        }
      >
        <span className="health-dot" aria-hidden="true" />
        <span>{dbConnected ? 'MongoDB connected' : `Database ${dbStatus}`}</span>
      </div>
    </header>
  );
}
