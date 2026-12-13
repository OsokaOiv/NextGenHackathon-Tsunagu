import { translateUrl, publishableKey } from './supabase'

// Translation, in this order:
//   1. MyMemory, called straight from the browser. Free, no API key, no
//      Supabase function to deploy. (Anonymous limit ~5,000 chars/day per IP:
//      plenty for the demo.)
//   2. The Supabase `translate` edge function, if it happens to be deployed.
//   3. null → the UI shows the original text / "translation pending" + Retry.
// Never throws, never blocks: the report or reply is saved either way.

const MAX_CHARS = 2000
const ALLOWED = new Set(['ja', 'vi', 'en', 'ne', 'id', 'tl'])
const MYMEMORY_MAX = 450 // MyMemory rejects queries over 500 bytes-ish; chunk

function chunks(text: string): string[] {
  const out: string[] = []
  let cur = ''
  for (const part of text.split(/(?<=[.!?。！？\n])/)) {
    if ((cur + part).length > MYMEMORY_MAX && cur) {
      out.push(cur)
      cur = ''
    }
    cur += part
    while (cur.length > MYMEMORY_MAX) {
      out.push(cur.slice(0, MYMEMORY_MAX))
      cur = cur.slice(MYMEMORY_MAX)
    }
  }
  if (cur) out.push(cur)
  return out
}

async function viaMyMemory(text: string, target: string, source: string): Promise<string | null> {
  if (source === target) return text
  const pieces: string[] = []
  for (const q of chunks(text)) {
    const url =
      'https://api.mymemory.translated.net/get?' +
      new URLSearchParams({ q, langpair: `${source}|${target}`, mt: '1' }).toString()
    const res = await fetch(url)
    if (!res.ok) return null
    const data = await res.json()
    const out: string | undefined = data?.responseData?.translatedText
    if (Number(data?.responseStatus) !== 200 || !out) return null
    // Quota / error messages come back as "translations" in capitals.
    if (/MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID LANGUAGE PAIR/i.test(out)) return null
    pieces.push(out)
  }
  return pieces.join(' ').trim() || null
}

async function viaEdgeFunction(text: string, target: string, source?: string): Promise<string | null> {
  if (!translateUrl || !publishableKey) return null
  const res = await fetch(translateUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    },
    body: JSON.stringify({ text, target, source }),
  })
  if (!res.ok) return null
  const data = (await res.json()) as { translatedText?: string }
  return data.translatedText ?? null
}

export async function translateText(
  text: string,
  target: string,
  source?: string,
): Promise<string | null> {
  if (!text.trim() || text.length > MAX_CHARS) return null
  if (!ALLOWED.has(target)) return null
  if (source && !ALLOWED.has(source)) return null
  // MyMemory needs an explicit source. Japanese text → 'ja', else assume the
  // worker side ('vi' if it has Vietnamese diacritics, otherwise 'en').
  const src =
    source ??
    (/[぀-ヿ一-龯]/.test(text)
      ? 'ja'
      : /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(text)
        ? 'vi'
        : 'en')

  try {
    const r = await viaMyMemory(text, target, src)
    if (r) return r
  } catch {
    // network / CORS problem → try the edge function
  }
  try {
    return await viaEdgeFunction(text, target, source)
  } catch {
    return null
  }
}
