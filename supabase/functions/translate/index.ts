// Supabase Edge Function: translate
// Deploy via the Supabase dashboard editor. Name it exactly `translate`.
// Turn OFF "Enforce JWT Verification" — workers are not logged in.
//
// Provider: MyMemory (free, no API key).
//   https://api.mymemory.translated.net/get?q=...&langpair=en|ja&de=EMAIL
//   The `de` parameter is a contact email; per MyMemory's usage limits it
//   raises the free daily quota from 5,000 to 50,000 chars/day:
//   https://mymemory.translated.net/doc/usagelimits.php
//
// Secrets (Supabase → Edge Functions → Secrets):
//   MYMEMORY_EMAIL            your email (required for the 50k/day tier)
//   GOOGLE_TRANSLATE_API_KEY  optional fallback provider (leave unset to
//                             use MyMemory only)
//
// Constraint: MyMemory accepts at most 500 BYTES per `q`, so longer texts
// are chunked by sentence (each <= 450 bytes) and re-joined.

const ALLOWED = new Set(['ja', 'vi', 'en', 'ne', 'id', 'tl'])
const MAX_CHARS = 2000
const MYMEMORY_MAX_BYTES = 450 // stay under the documented 500-byte limit
const PROVIDER = 'mymemory'

// Best-effort rate limit only (Deno isolates cold-start). The input cap and
// allowlist are the real abuse controls.
const hits = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 30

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

  try {
    const translatedText =
      PROVIDER === 'mymemory' || !Deno.env.get('GOOGLE_TRANSLATE_API_KEY')
        ? await translateMyMemory(text, target, source)
        : await translateGoogle(text, target, source)
    return json({ translatedText, provider: PROVIDER })
  } catch (err) {
    return json(
      { error: 'translation provider error', detail: String(err) },
      502,
    )
  }
})

// --- MyMemory -------------------------------------------------------------

async function translateMyMemory(
  text: string,
  target: string,
  source?: string,
): Promise<string> {
  const email = Deno.env.get('MYMEMORY_EMAIL')
  if (!email) {
    throw new Error('MYMEMORY_EMAIL secret is not set (needed for 50k chars/day)')
  }

  // MyMemory requires an explicit source language. If the caller didn't
  // provide one, default to English (the demo languages are en/vi).
  const src = source ?? 'en'
  const langpair = `${src}|${target}`

  const pieces: string[] = []
  for (const chunk of chunkByBytes(text, MYMEMORY_MAX_BYTES)) {
    const params = new URLSearchParams({
      q: chunk,
      langpair,
      de: email,
      mt: '1',
    })
    const res = await fetch(
      `https://api.mymemory.translated.net/get?${params.toString()}`,
    )
    const data = await res.json()
    if (!res.ok || data.responseStatus !== 200) {
      throw new Error(
        `MyMemory error: ${data.responseStatus ?? res.status} ${data.responseDetails ?? ''}`,
      )
    }
    pieces.push(data.responseData?.translatedText ?? '')
  }
  return pieces.join('')
}

// Split on sentence boundaries where possible, keeping every piece under the
// byte limit (UTF-8 bytes, not JS chars).
function chunkByBytes(text: string, maxBytes: number): string[] {
  const encoder = new TextEncoder()
  if (encoder.encode(text).length <= maxBytes) return [text]

  const sentences = text.split(/(?<=[.!?。！？\n])\s*/)
  const chunks: string[] = []
  let current = ''

  const fits = (s: string) => encoder.encode(s).length <= maxBytes
  const push = () => {
    if (current) chunks.push(current)
    current = ''
  }

  for (const sentence of sentences) {
    const candidate = current + sentence
    if (fits(candidate)) {
      current = candidate
      continue
    }
    push()
    if (fits(sentence)) {
      current = sentence
      continue
    }
    // A single sentence exceeds the byte cap: hard-split it.
    let rest = sentence
    while (rest) {
      let take = rest.length
      while (take > 0 && !fits(rest.slice(0, take))) take--
      if (take === 0) break
      chunks.push(rest.slice(0, take))
      rest = rest.slice(take)
    }
  }
  push()
  return chunks.length ? chunks : [text]
}

// --- Google (optional fallback) -------------------------------------------

async function translateGoogle(
  text: string,
  target: string,
  source?: string,
): Promise<string> {
  const key = Deno.env.get('GOOGLE_TRANSLATE_API_KEY')
  if (!key) throw new Error('GOOGLE_TRANSLATE_API_KEY is not set')

  const params = new URLSearchParams({ q: text, target, key, format: 'text' })
  if (source) params.set('source', source)

  const res = await fetch(
    `https://translation.googleapis.com/language/translate/v2?${params.toString()}`,
    { method: 'POST' },
  )
  const data = await res.json()
  if (!res.ok) {
    throw new Error(`Google translate error: ${JSON.stringify(data)}`)
  }
  return data?.data?.translations?.[0]?.translatedText ?? ''
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}