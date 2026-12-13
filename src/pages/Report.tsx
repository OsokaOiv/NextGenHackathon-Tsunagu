import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { translateText } from '../lib/translate'
import { LANGUAGE_OPTIONS, strings } from '../lib/strings'
import type { Worker } from '../lib/types'

// /r/:companySlug — no login, no app. v1 ships English + Vietnamese.
export default function Report() {
  const { companySlug } = useParams<{ companySlug: string }>()
  const navigate = useNavigate()

  const [lang, setLang] = useState<keyof typeof strings>('en')
  const t = strings[lang]

  const [workers, setWorkers] = useState<Worker[] | null>(null)
  const [companyName, setCompanyName] = useState<string>('')
  const [workerId, setWorkerId] = useState<string | null>(null)
  const [anonymous, setAnonymous] = useState(false)
  const [text, setText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])

  useEffect(() => {
    if (!supabase || !companySlug) return
    let cancelled = false
    // Anon has no direct table access — the roster comes from a
    // security-definer RPC (company name + picker list only).
    supabase.rpc('get_roster', { p_company_slug: companySlug }).then(({ data }) => {
      if (cancelled || !data) return
      const roster = data as {
        company: { id: string; name: string }
        workers: Array<{ id: string; display_name: string }>
      }
      setCompanyName(roster.company.name)
      setWorkers(
        roster.workers.map((w) => ({
          id: w.id,
          company_id: roster.company.id,
          display_name: w.display_name,
          language: 'en',
        })),
      )
    })
    return () => {
      cancelled = true
    }
  }, [companySlug])

  async function submit() {
    if (!supabase || !companySlug || !text.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      const { data: caseId, error: rpcError } = await supabase.rpc('submit_report', {
        p_company_slug: companySlug,
        p_worker_id: anonymous ? null : workerId,
        p_lang: lang,
        p_text: text.trim(),
      })
      if (rpcError || !caseId) throw rpcError ?? new Error('submit failed')

      // Fire-and-forget translation: the report is already saved. If Google
      // fails, the dashboard shows the "translation pending" state. Stored
      // via a security-definer RPC — anon has no direct UPDATE on cases.
      translateText(text.trim(), 'ja', lang).then((ja) => {
        if (ja) {
          supabase!.rpc('set_translation', { p_case_id: caseId, p_ja: ja }).then(() => {})
        }
      })

      navigate(`/c/${caseId}`)
    } catch {
      setError(t.submitError)
      setSubmitting(false)
    }
  }

  // Keep the form mounted while offline — unmounting would wipe the
  // worker's draft on a venue Wi-Fi blip. Disable submit instead.
  return (
    <div className="container">
      <h1>{t.describeProblem}</h1>
      {companyName && <p className="muted">{companyName}</p>}
      {!online && <div className="banner gray">{t.offline}</div>}

      <label>{t.languageLabel}</label>
      <div className="radio-list">
        {LANGUAGE_OPTIONS.map((opt) => (
          <div
            key={opt.code}
            className={`radio-item ${lang === opt.code ? 'selected' : ''} ${opt.enabled ? '' : 'disabled'}`}
            onClick={() => opt.enabled && setLang(opt.code as keyof typeof strings)}
          >
            <input type="radio" checked={lang === opt.code} readOnly disabled={!opt.enabled} />
            {opt.label}
          </div>
        ))}
      </div>

      <label>{t.whoAreYou}</label>
      <div className="radio-list">
        <div
          className={`radio-item ${anonymous ? 'selected' : ''}`}
          onClick={() => setAnonymous(true)}
        >
          <input type="radio" checked={anonymous} readOnly />
          {t.anonymous}
        </div>
        {(workers ?? []).map((w) => (
          <div
            key={w.id}
            className={`radio-item ${!anonymous && workerId === w.id ? 'selected' : ''}`}
            onClick={() => {
              setAnonymous(false)
              setWorkerId(w.id)
            }}
          >
            <input type="radio" checked={!anonymous && workerId === w.id} readOnly />
            {w.display_name}
          </div>
        ))}
      </div>

      <label htmlFor="desc">{t.describeLabel}</label>
      <textarea
        id="desc"
        value={text}
        maxLength={2000}
        placeholder={t.describePlaceholder}
        onChange={(e) => setText(e.target.value)}
      />

      {error && <div className="banner red" style={{ marginTop: 12 }}>{error}</div>}

      <button
        className="btn btn-primary"
        style={{ width: '100%', marginTop: 16 }}
        disabled={submitting || !online || !text.trim() || (!anonymous && !workerId)}
        onClick={submit}
      >
        {submitting ? t.loading : t.submit}
      </button>
    </div>
  )
}