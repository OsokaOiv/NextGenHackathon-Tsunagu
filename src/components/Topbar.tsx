import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

export function Topbar({ title, showQr }: { title: string; showQr?: boolean }) {
  return (
    <div className="topbar">
      <Link to="/" className="brand">Tsunagu</Link>
      <span className="muted small">{title}</span>
      <span style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        {showQr && <Link to="/qr">QR</Link>}
        <button
          className="btn btn-outline"
          style={{ minHeight: 36, padding: '6px 12px' }}
          onClick={() => supabase?.auth.signOut().then(() => (window.location.href = '/'))}
        >
          Log out
        </button>
      </span>
    </div>
  )
}