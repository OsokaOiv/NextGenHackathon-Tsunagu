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
  // Logged-in-but-no-profile is a dead end, not a redirect: sending the user
  // to /dashboard just bounces them back here (the dashboard requires a
  // profile too). Show the actual problem instead of looping.
  const [noProfile, setNoProfile] = useState(false)
  const [authEmail, setAuthEmail] = useState<string | null>(null)
  const [authUserId, setAuthUserId] = useState<string | null>(null)
  const [diag, setDiag] = useState<string | null>(null)

  useEffect(() => {
    supabase?.auth.getSession().then(({ data }) => {
      if (data.session) void route()
    })
  }, [])

  async function route() {
    if (!supabase) return
    // Identify the signed-in user so the no-profile screen can show the exact
    // email/UUID (mystery → 5-second diagnosis) and so the profile query is
    // pinned to auth.uid() — matching the RLS policy `profiles_self`
    // (id = auth.uid()) instead of relying on PostgREST's implicit RLS filter.
    let userEmail: string | null = null
    let userId: string | null = null
    try {
      const { data: userData } = await supabase.auth.getUser()
      if (userData.user) {
        userEmail = userData.user.email ?? null
        userId = userData.user.id
      }
    } catch {
      // getUser may fail if the JWT is stale; fall back to the session
    }
    if (!userId) {
      const { data: sessionData } = await supabase.auth.getSession()
      const u = sessionData.session?.user
      if (u) {
        userEmail = u.email ?? null
        userId = u.id
      }
    }
    if (userEmail) setAuthEmail(userEmail)
    if (userId) setAuthUserId(userId)

    // Explicit eq('id', userId) mirrors the RLS predicate and avoids
    // ambiguity if RLS were misconfigured to expose multiple rows.
    // maybeSingle() is correct here: 0 rows means "no profile" (dead end),
    // not an error; single() would throw on the expected no-profile case.
    let profile = null
    if (userId) {
      const { data, error: profileError } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle()
      profile = data
      // Distinguish "no row" from "could not read" — they need different fixes.
      let diagMsg = ''
      if (profileError) {
        diagMsg = `profiles query failed: ${profileError.message} (code ${profileError.code ?? '?'})`
      } else if (!profile) {
        diagMsg = `no profile row for this user id in this project`
      }
      // Ask Postgres what it sees for this session (08_diag_whoami.sql).
      try {
        const { data: who } = await supabase.rpc('whoami')
        if (who) diagMsg += ` | whoami: ${JSON.stringify(who)}`
      } catch {
        // whoami not installed yet — fine
      }
      if (diagMsg) setDiag(diagMsg)
    } else {
      setDiag('no authenticated user id — session is not attached')
    }
    if (!profile) {
      setNoProfile(true)
      return
    }
    navigate(profile.role === 'coop' ? '/coop' : '/dashboard', { replace: true })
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

  if (noProfile) {
    return (
      <div className="container" style={{ maxWidth: 480 }}>
        <h1>Logged in — no profile</h1>
        <div
          style={{
            margin: '12px 0',
            padding: '12px 16px',
            background: '#f5f5f5',
            borderRadius: 8,
            border: '1px solid #ddd',
          }}
        >
          <div style={{ fontSize: 14, marginBottom: 4 }}>
            Signed in as <strong>{authEmail ?? '(loading…)'}</strong>
          </div>
          {authUserId && (
            <div
              className="small muted"
              style={{
                fontFamily: 'monospace',
                fontSize: 11,
                wordBreak: 'break-all',
                color: '#666',
              }}
            >
              {authUserId}
            </div>
          )}
        </div>
        <p className="muted">
          This account exists but has no row in <code>profiles</code>. The
          seed only creates profiles for these exact emails:
        </p>
        {diag && (
          <p
            className="small"
            style={{
              background: '#fff4e5',
              border: '1px solid #f0c36d',
              borderRadius: 6,
              padding: '8px 10px',
              fontFamily: 'monospace',
              wordBreak: 'break-all',
            }}
          >
            diagnostic: {diag}
          </p>
        )}
        <ul className="muted small">
          <li>bocchi@tsunagu.demo</li>
          <li>miku@tsunagu.demo</li>
          <li>teto@tsunagu.demo</li>
        </ul>
        <p className="muted small">
          Check that the email above matches one of the three listed addresses.
          If it does not, fix it in Supabase → Authentication → Users, then
          run <code>sql/07_repair_profiles.sql</code> in the SQL Editor — it
          will recreate the missing profile and print diagnostics.
        </p>
        {authUserId && (
          <p className="muted small">
            Tip: compare the UUID above against <code>auth.users.id</code> in
            the SQL Editor to confirm which auth row is signed in.
          </p>
        )}
        <button
          className="btn btn-outline"
          onClick={() =>
            supabase?.auth.signOut().then(() => {
              setNoProfile(false)
              setAuthEmail(null)
              setAuthUserId(null)
            })
          }
        >
          Sign out
        </button>
      </div>
    )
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
