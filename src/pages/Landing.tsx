import { Link } from 'react-router-dom'

export default function Landing() {
  return (
    <div className="container" style={{ paddingTop: 48 }}>
      <h1 style={{ fontSize: '2rem' }}>
        Every problem heard. Fixed in 7 days.
      </h1>
      <p className="muted" style={{ marginBottom: 32 }}>
        For foreign factory workers and the cooperatives that support them.
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 320 }}>
        <Link className="btn btn-primary" to="/r/aichi-parts">
          Report a problem / Gửi báo cáo
        </Link>
        <Link className="btn btn-outline" to="/login">
          Employer / Cooperative login
        </Link>
      </div>
    </div>
  )
}