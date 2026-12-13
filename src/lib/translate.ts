import { translateUrl, publishableKey } from './supabase'

// Calls the `translate` edge function. Returns null on any failure — callers
// must never block on translation (specs/03 §3: the case is created with
// description_ja = null and the dashboard shows the "translation pending"
// state with a retry). The function URL is public by design; the abuse
// controls (2000-char cap, language allowlist) live in the function.

const MAX_CHARS = 2000
// Keep in sync with the edge function's allowlist and LANGUAGE_OPTIONS.
const ALLOWED = new Set(['ja', 'vi', 'en', 'ne', 'id', 'tl'])

export async function translateText(
  text: string,
  target: string,
  source?: string,
): Promise<string | null> {
  if (!translateUrl || !publishableKey) return null
  if (!text.trim() || text.length > MAX_CHARS) return null
  if (!ALLOWED.has(target)) return null
  if (source && !ALLOWED.has(source)) return null

  try {
    const res = await fetch(translateUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // The function has JWT verification OFF (workers are anonymous),
        // but the publishable key identifies the project.
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
      body: JSON.stringify({ text, target, source }),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { translatedText?: string }
    return data.translatedText ?? null
  } catch {
    return null
  }
}