// Supabase Edge Function: translate
// Deploy via the Supabase dashboard editor. Name it exactly `translate`.
// Turn OFF "Enforce JWT Verification" — workers are not logged in.
// Secret required: GOOGLE_TRANSLATE_API_KEY (Supabase → Edge Functions → Secrets).
//
// Abuse controls (specs/03 §3): the meaningful ones are the input cap and the
// language allowlist — together they bound cost per request to ~2k chars.
// The per-IP throttle is best-effort ceremony: Deno isolates cold-start and
// don't share memory, so the counter resets. Do not debug it. The real
// security control is rotating the Google key after the event.

const ALLOWED = new Set(['ja', 'vi', 'en', 'ne', 'id', 'tl'])
const MAX_CHARS = 2000

// Best-effort only. Resets on cold start; not shared across isolates.
const hits = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 30 // requests per minute per IP

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const entry = hits.get(ip)
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 })
    return false
  }
  entry.count += 1
  return entry.count > RATE_LIMIT
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return json({ error: 'method not allowed' }, 405)
  }

  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  if (rateLimited(ip)) {
    return json({ error: 'rate limited' }, 429)
  }

  let body: { text?: string; target?: string; source?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'invalid JSON' }, 400)
  }

  const { text, target, source } = body
  if (typeof text !== 'string' || text.trim().length === 0) {
    return json({ error: 'text is required' }, 400)
  }
  if (text.length > MAX_CHARS) {
    return json({ error: `text exceeds ${MAX_CHARS} characters` }, 400)
  }
  if (typeof target !== 'string' || !ALLOWED.has(target)) {
    return json({ error: 'target not allowed' }, 400)
  }
  if (source !== undefined && !ALLOWED.has(source)) {
    return json({ error: 'source not allowed' }, 400)
  }

  const key = Deno.env.get('GOOGLE_TRANSLATE_API_KEY')
  if (!key) {
    return json({ error: 'GOOGLE_TRANSLATE_API_KEY secret is not set' }, 500)
  }

  const params = new URLSearchParams({ q: text, target, key, format: 'text' })
  if (source) params.set('source', source)

  const res = await fetch(
    `https://translation.googleapis.com/language/translate/v2?${params.toString()}`,
    { method: 'POST' },
  )
  const data = await res.json()

  if (!res.ok) {
    // Pass Google's error through — Guide A troubleshooting reads it from
    // the Edge Function logs.
    return json({ error: 'google translate error', detail: data }, res.status)
  }

  const translatedText =
    data?.data?.translations?.[0]?.translatedText ?? null
  return json({ translatedText })
})

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}