import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

// /login — Supabase email/password for employers and the cooperative.
export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => {
      if (data.session) route()
    })
  }, [])

  async function route() {
    if (!supabase) return
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .single()
    navigate(profile?.role === 'coop' ? '/coop' : '/dashboard', { replace: true })
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (signInError) {
      setError('Login failed. Wrong password, or the user does not exist yet.')
      setBusy(false)
      return
    }
    await route()
  }

  return (
    <div className="container" style={{ maxWidth: 420 }}>
      <h1>Log in</h1>
      <p className="muted small">Employers and cooperative staff.</p>
      <form onSubmit={signIn}>
        <label htmlFor="email">Email</label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <div className="banner red" style={{ marginTop: 12 }}>{error}</div>}
        <button
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 16 }}
          disabled={busy || !email || !password}
          type="submit"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  )
}