// Diagnostic: sign in as miku and see what the app sees.
// Usage: node scripts/check-miku-login.mjs <password>
const URL = 'https://yguqnvnttznkfupzasbt.supabase.co'
const KEY = 'sb_publishable_OCSqWhPYgj2NV0hXx36MNw_H7kmTR9Q'
const password = process.argv[2]
const email = process.argv[3] ?? 'miku@tsunagu.demo'
if (!password) {
  console.error('Usage: node scripts/check-miku-login.mjs <password> [email]')
  process.exit(1)
}

const auth = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
  method: 'POST',
  headers: { apikey: KEY, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
}).then((r) => r.json())

if (!auth.access_token) {
  console.log('LOGIN FAILED:', JSON.stringify(auth).slice(0, 300))
  process.exit(0)
}
console.log('✓ Logged in as', auth.user?.email, '| uid:', auth.user?.id)

const headers = {
  apikey: KEY,
  Authorization: `Bearer ${auth.access_token}`,
  'Content-Type': 'application/json',
}

// This is the exact query Login.tsx makes
const q1 = await fetch(`${URL}/rest/v1/profiles?select=role`, { headers })
console.log('profiles?select=role (no filter) ->', q1.status, (await q1.text()).slice(0, 300))

const q2 = await fetch(`${URL}/rest/v1/profiles?select=role&id=eq.${auth.user.id}`, { headers })
console.log('profiles?id=eq.<uid> ->', q2.status, (await q2.text()).slice(0, 300))

// Also test get_kpis (needs authenticated role)
const q3 = await fetch(`${URL}/rest/v1/rpc/get_kpis`, {
  method: 'POST',
  headers,
  body: '{}',
})
console.log('get_kpis ->', q3.status, (await q3.text()).slice(0, 300))