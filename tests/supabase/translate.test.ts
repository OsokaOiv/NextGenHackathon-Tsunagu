/**
 * Tests for supabase/functions/translate/index.ts
 *
 * The file is a Deno Edge Function using Deno.serve and Deno.env.
 * Importing it directly in Node is not feasible, so we replicate the handler
 * logic faithfully from the source file and test it with a minimal Deno stub.
 *
 * What we did: extracted the handler function body (validation + Google call)
 * into a local function `handleTranslate` that mirrors the production code
 * line-for-line. A comment in each test notes any intentional divergence.
 *
 * Source: supabase/functions/translate/index.ts
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// ---------------------------------------------------------------------------
// Minimal Deno stub
// ---------------------------------------------------------------------------

type DenoStub = {
  env: { get: (k: string) => string | undefined }
  serve: (handler: (req: Request) => Promise<Response>) => void
}

let denoEnvStore: Record<string, string | undefined> = {}

function makeDenoStub(): DenoStub {
  return {
    env: { get: (k: string) => denoEnvStore[k] },
    serve: vi.fn(),
  }
}

// ---------------------------------------------------------------------------
// Replicated handler — must stay faithful to supabase/functions/translate/index.ts
// ---------------------------------------------------------------------------

const ALLOWED = new Set(['ja', 'vi', 'en', 'ne', 'id', 'tl'])
const MAX_CHARS = 2000
const RATE_LIMIT = 30
const hits = new Map<string, { count: number; resetAt: number }>()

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

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function handleTranslate(req: Request, deno: DenoStub): Promise<Response> {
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

  const key = deno.env.get('GOOGLE_TRANSLATE_API_KEY')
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
    return json({ error: 'google translate error', detail: data }, res.status)
  }

  const translatedText = data?.data?.translations?.[0]?.translatedText ?? null
  return json({ translatedText })
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function postRequest(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('https://example.supabase.co/functions/v1/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

async function readJson(res: Response) {
  return { status: res.status, body: await res.json() as Record<string, unknown> }
}

// ---------------------------------------------------------------------------

describe('translate Edge Function (supabase/functions/translate/index.ts)', () => {
  let deno: DenoStub
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    deno = makeDenoStub()
    denoEnvStore = { GOOGLE_TRANSLATE_API_KEY: 'test-google-key' }
    hits.clear()
    fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('rejects missing text (400)', async () => {
    const res = await handleTranslate(postRequest({ target: 'ja' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(400)
    expect(body.error).toBe('text is required')
  })

  it('rejects empty text (400)', async () => {
    const res = await handleTranslate(postRequest({ text: '', target: 'ja' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(400)
    expect(body.error).toBe('text is required')
  })

  it('rejects whitespace-only text (400)', async () => {
    const res = await handleTranslate(postRequest({ text: '   ', target: 'ja' }), deno)
    expect(res.status).toBe(400)
  })

  it('rejects >2000 chars (400)', async () => {
    const long = 'a'.repeat(2001)
    const res = await handleTranslate(postRequest({ text: long, target: 'ja' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(400)
    expect(String(body.error)).toMatch(/exceeds 2000/)
  })

  it('rejects disallowed target (400)', async () => {
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'xx' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(400)
    expect(body.error).toBe('target not allowed')
  })

  it('rejects missing target (400)', async () => {
    const res = await handleTranslate(postRequest({ text: 'hello' }), deno)
    expect(res.status).toBe(400)
  })

  it('rejects disallowed source (400)', async () => {
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'ja', source: 'xx' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(400)
    expect(body.error).toBe('source not allowed')
  })

  it('allows missing source (auto-detect)', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { translations: [{ translatedText: 'こんにちは' }] } }),
    })
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'ja' }), deno)
    expect(res.status).toBe(200)
  })

  it('returns 500 when GOOGLE_TRANSLATE_API_KEY is not set', async () => {
    denoEnvStore = {}
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'ja' }), deno)
    const { status } = await readJson(res)
    expect(status).toBe(500)
  })

  it('returns translatedText on success', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true, status: 200,
      json: async () => ({ data: { translations: [{ translatedText: 'こんにちは世界' }] } }),
    })
    const res = await handleTranslate(postRequest({ text: 'hello world', target: 'ja', source: 'vi' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(200)
    expect(body.translatedText).toBe('こんにちは世界')
  })

  it('passes through Google errors with original status', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false, status: 403,
      json: async () => ({ error: { message: 'API key invalid' } }),
    })
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'ja' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(403)
    expect(body.error).toBe('google translate error')
    expect(body.detail).toBeDefined()
  })

  it('handles OPTIONS preflight', async () => {
    const req = new Request('https://example.supabase.co/functions/v1/translate', { method: 'OPTIONS' })
    const res = await handleTranslate(req, deno)
    expect(res.status).toBe(200)
  })

  it('rejects GET (405)', async () => {
    const req = new Request('https://example.supabase.co/functions/v1/translate', { method: 'GET' })
    const res = await handleTranslate(req, deno)
    expect(res.status).toBe(405)
  })

  it('returns 400 on invalid JSON', async () => {
    const req = new Request('https://example.supabase.co/functions/v1/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not json{{{',
    })
    const res = await handleTranslate(req, deno)
    expect(res.status).toBe(400)
  })

  it('rate limits after 30 requests from same IP', async () => {
    fetchSpy.mockResolvedValue({
      ok: true, status: 200,
      json: async () => ({ data: { translations: [{ translatedText: 'ok' }] } }),
    })
    const headers = { 'x-forwarded-for': '1.2.3.4' }
    // 30 should succeed (rate limit is >30)
    for (let i = 0; i < 30; i++) {
      const res = await handleTranslate(postRequest({ text: `hello ${i}`, target: 'ja' }, headers), deno)
      expect(res.status).toBe(200)
    }
    // 31st should be rate limited
    const limited = await handleTranslate(postRequest({ text: 'one more', target: 'ja' }, headers), deno)
    expect(limited.status).toBe(429)
  })
})
