export function NotConnected() {
  return (
    <div className="container">
      <div className="card">
        <h1>Tsunagu</h1>
        <p className="muted">
          Not connected to Supabase yet. Set <code>VITE_SUPABASE_URL</code> and{' '}
          <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> in Vercel → Settings →
          Environment Variables, then redeploy.
        </p>
        <p className="muted small">
          This is expected between Guide B steps 3 and 4 — not a bug.
        </p>
      </div>
    </div>
  )
}