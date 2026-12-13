import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// We mock the supabase module so translateUrl/publishableKey are defined,
// then import translateText dynamically.
vi.mock('../../src/lib/supabase', () => ({
  isConfigured: true,
  supabase: null,
  translateUrl: 'https://example.supabase.co/functions/v1/translate',
  publishableKey: 'test-publishable-key',
}))

import { translateText } from '../../src/lib/translate'

describe('translateText', () => {
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  // --- input validation ---

  it('rejects empty text', async () => {
    expect(await translateText('', 'ja')).toBeNull()
    expect(await translateText('   ', 'ja')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('rejects text longer than 2000 chars', async () => {
    const long = 'a'.repeat(2001)
    expect(await translateText(long, 'ja')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('accepts exactly 2000 chars', async () => {
    const text = 'a'.repeat(2000)
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ translatedText: 'ok' }),
    })
    expect(await translateText(text, 'ja')).toBe('ok')
    expect(fetchSpy).toHaveBeenCalledOnce()
  })

  it('rejects disallowed target language', async () => {
    expect(await translateText('hello', 'xx')).toBeNull()
    expect(await translateText('hello', 'fr')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('rejects disallowed source language', async () => {
    expect(await translateText('hello', 'ja', 'xx')).toBeNull()
    expect(await translateText('hello', 'ja', 'fr')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('allows all valid targets', async () => {
    for (const lang of ['ja', 'vi', 'en', 'ne', 'id', 'tl']) {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ translatedText: 'ok' }),
      })
      const result = await translateText('hello', lang)
      expect(result).toBe('ok')
    }
  })

  it('allows all valid sources', async () => {
    for (const lang of ['ja', 'vi', 'en', 'ne', 'id', 'tl']) {
      fetchSpy.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ translatedText: 'ok' }),
      })
      const result = await translateText('hello', 'ja', lang)
      expect(result).toBe('ok')
    }
  })

  it('allows undefined source (no source param)', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ translatedText: 'ok' }),
    })
    expect(await translateText('hello', 'ja')).toBe('ok')
  })

  // --- fetch behaviour ---

  it('returns null on non-ok response', async () => {
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
    expect(await translateText('hello', 'ja')).toBeNull()
  })

  it('returns null on network error', async () => {
    fetchSpy.mockRejectedValueOnce(new Error('network down'))
    expect(await translateText('hello', 'ja')).toBeNull()
  })

  it('sends correct payload', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ translatedText: 'translated' }),
    })
    await translateText('hello world', 'ja', 'vi')

    expect(fetchSpy).toHaveBeenCalledOnce()
    const [url, opts] = fetchSpy.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://example.supabase.co/functions/v1/translate')
    expect(opts.method).toBe('POST')
    const headers = opts.headers as Record<string, string>
    expect(headers['Content-Type']).toBe('application/json')
    expect(headers['apikey']).toBe('test-publishable-key')
    expect(headers['Authorization']).toBe('Bearer test-publishable-key')
    const body = JSON.parse(opts.body as string)
    expect(body).toEqual({ text: 'hello world', target: 'ja', source: 'vi' })
  })

  it('returns translatedText on success', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ translatedText: 'こんにちは世界' }),
    })
    expect(await translateText('hello', 'ja')).toBe('こんにちは世界')
  })

  it('returns null when translatedText is missing from response', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: async () => ({}),
    })
    expect(await translateText('hello', 'ja')).toBeNull()
  })
})
