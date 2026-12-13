/**
 * Tests for supabase/functions/translate/index.ts
 *
 * The file is a Deno Edge Function using Deno.serve and Deno.env.
 * Importing it directly in Node is not feasible, so we replicate the handler
 * logic faithfully from the source file and test it with a minimal Deno stub.
 *
 * Current provider: MyMemory (free, de=email for 50k chars/day). The handler
 * validates input, chunks text to the documented 500-byte limit, calls
 * https://api.mymemory.translated.net/get, and maps MyMemory's responseStatus
 * into HTTP errors.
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
// Replicated production logic (keep in sync with the edge function)
// ---------------------------------------------------------------------------

const ALLOWED = new Set(['ja', 'vi', 'en', 'ne', 'id', 'tl'])
const MAX_CHARS = 2000
const MYMEMORY_MAX_BYTES = 450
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

async function translateMyMemory(
  text: string,
  target: string,
  source: string | undefined,
  deno: DenoStub,
): Promise<string> {
  const email = deno.env.get('MYMEMORY_EMAIL')
  if (!email) {
    throw new Error('MYMEMORY_EMAIL secret is not set (needed for 50k chars/day)')
  }
  const src = source ?? 'en'
  const langpair = `${src}|${target}`
  const pieces: string[] = []
  for (const chunk of chunkByBytes(text, MYMEMORY_MAX_BYTES)) {
    const params = new URLSearchParams({ q: chunk, langpair, de: email, mt: '1' })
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
  try {
    const translatedText = await translateMyMemory(text, target, source, deno)
    return json({ translatedText, provider: 'mymemory' })
  } catch (err) {
    return json(
      { error: 'translation provider error', detail: String(err) },
      502,
    )
  }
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
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

// ---------------------------------------------------------------------------

describe('translate Edge Function (MyMemory)', () => {
  let deno: DenoStub
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    deno = makeDenoStub()
    denoEnvStore = { MYMEMORY_EMAIL: 'demo@tsunagu.test' }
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
    const res = await handleTranslate(
      postRequest({ text: 'a'.repeat(2001), target: 'ja' }),
      deno,
    )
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
    const res = await handleTranslate(
      postRequest({ text: 'hello', target: 'ja', source: 'xx' }),
      deno,
    )
    const { status, body } = await readJson(res)
    expect(status).toBe(400)
    expect(body.error).toBe('source not allowed')
  })

  it('defaults source to en when missing', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'こんにちは' },
      }),
    })
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'ja' }), deno)
    expect(res.status).toBe(200)
    const calledUrl = String(fetchSpy.mock.calls[0][0])
    expect(calledUrl).toContain('langpair=en%7Cja')
    expect(calledUrl).toContain('de=demo%40tsunagu.test')
  })

  it('returns 502 when MYMEMORY_EMAIL is not set', async () => {
    denoEnvStore = {}
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'ja' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(502)
    expect(body.error).toBe('translation provider error')
    expect(String(body.detail)).toMatch(/MYMEMORY_EMAIL/)
  })

  it('returns translatedText and provider on success', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'こんにちは世界' },
      }),
    })
    const res = await handleTranslate(
      postRequest({ text: 'hello world', target: 'ja', source: 'en' }),
      deno,
    )
    const { status, body } = await readJson(res)
    expect(status).toBe(200)
    expect(body.translatedText).toBe('こんにちは世界')
    expect(body.provider).toBe('mymemory')
  })

  it('passes through MyMemory errors as 502', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: 403,
        responseDetails: 'INVALID EMAIL',
      }),
    })
    const res = await handleTranslate(postRequest({ text: 'hello', target: 'ja' }), deno)
    const { status, body } = await readJson(res)
    expect(status).toBe(502)
    expect(body.error).toBe('translation provider error')
    expect(String(body.detail)).toMatch(/403/)
  })

  it('chunks text over 450 bytes into multiple MyMemory calls', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: '訳' },
      }),
    })
    const longText = 'This is a sentence. '.repeat(60) // ~1200 bytes
    const res = await handleTranslate(
      postRequest({ text: longText, target: 'ja', source: 'en' }),
      deno,
    )
    expect(res.status).toBe(200)
    expect(fetchSpy.mock.calls.length).toBeGreaterThan(1)
    const { body } = await readJson(res)
    expect(body.translatedText).toBe('訳'.repeat(fetchSpy.mock.calls.length))
  })

  it('handles OPTIONS preflight', async () => {
    const req = new Request('https://example.supabase.co/functions/v1/translate', {
      method: 'OPTIONS',
    })
    const res = await handleTranslate(req, deno)
    expect(res.status).toBe(200)
  })

  it('rejects GET (405)', async () => {
    const req = new Request('https://example.supabase.co/functions/v1/translate', {
      method: 'GET',
    })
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
      ok: true,
      status: 200,
      json: async () => ({
        responseStatus: 200,
        responseData: { translatedText: 'ok' },
      }),
    })
    const headers = { 'x-forwarded-for': '1.2.3.4' }
    for (let i = 0; i < 30; i++) {
      const res = await handleTranslate(
        postRequest({ text: `hello ${i}`, target: 'ja' }, headers),
        deno,
      )
      expect(res.status).toBe(200)
    }
    const limited = await handleTranslate(
      postRequest({ text: 'one more', target: 'ja' }, headers),
      deno,
    )
    expect(limited.status).toBe(429)
  })
})