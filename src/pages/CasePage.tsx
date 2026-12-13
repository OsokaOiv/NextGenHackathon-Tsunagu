import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { translateText } from '../lib/translate'
import { notifyBrowser, requestNotificationPermission } from '../lib/notify'
import { strings } from '../lib/strings'
import type { WorkerCaseView } from '../lib/types'

// /c/:caseId — the worker's secret link. No login. The UUID is the only key.
// Demo case 11111111-… is public by design (it sits on a slide).
function LanguageToggle({
  lang,
  onChange,
}: {
  lang: keyof typeof strings
  onChange: (l: keyof typeof strings) => void
}) {
  return (
    <div style={{ display: 'flex', gap: 8, margin: '8px 0' }}>
      {(['en', 'vi'] as const).map((code) => (
        <button
          key={code}
          className={`btn ${lang === code ? 'btn-primary' : 'btn-outline'}`}
          style={{ minHeight: 32, padding: '4px 12px', fontSize: 13 }}
          onClick={() => onChange(code)}
        >
          {code === 'en' ? 'English' : 'Tiếng Việt'}
        </button>
      ))}
    </div>
  )
}

export default function CasePage() {
  const { caseId } = useParams<{ caseId: string }>()
  // Start from the case's own language once loaded; the worker can switch.
  const [langOverride, setLangOverride] = useState<keyof typeof strings | null>(null)
  const [view, setView] = useState<WorkerCaseView | null | 'notfound'>(null)
  const [loading, setLoading] = useState(true)
  const [justEscalated, setJustEscalated] = useState(false)
  const [confirmError, setConfirmError] = useState(false)
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const prevStatus = useRef<string | null>(null)
  const prevMessageCount = useRef<number | null>(null)

  useEffect(() => {
    requestNotificationPermission()
  }, [])

  const caseLang = view && view !== 'notfound' ? view.case.original_lang : 'en'
  const lang: keyof typeof strings =
    langOverride ?? (caseLang === 'vi' ? 'vi' : 'en')
  const t = strings[lang]

  const langRef = useRef(lang)
  langRef.current = lang

  const load = useCallback(async () => {
    if (!supabase || !caseId) return
    const { data } = await supabase.rpc('get_case', { p_case_id: caseId })
    // Validate the shape before trusting it — a malformed payload must not
    // render as a half-empty case.
    const ok =
      data && typeof data === 'object' && 'case' in data && 'messages' in data
    if (ok) {
      const v = data as WorkerCaseView
      const before = prevStatus.current
      const beforeMsgs = prevMessageCount.current
      const s = strings[langRef.current]
      if (
        before !== null &&
        v.case.status === 'fixed_pending_confirmation' &&
        before !== 'fixed_pending_confirmation'
      ) {
        notifyBrowser(s.employerMarkedFixed, v.company_name)
      }
      // (worker's own Yes/No actions need no notification)
      if (
        beforeMsgs !== null &&
        v.messages.length > beforeMsgs &&
        v.messages[v.messages.length - 1]?.author === 'employer'
      ) {
        notifyBrowser(s.newEmployerReply, v.company_name)
      }
      prevStatus.current = v.case.status
      prevMessageCount.current = v.messages.length
    }
    setView(ok ? (data as WorkerCaseView) : 'notfound')
    setLoading(false)
  }, [caseId])

  useEffect(() => {
    load()
    const timer = setInterval(load, 10_000)
    return () => clearInterval(timer)
  }, [load])

  // Worker message → case thread, with a Japanese translation for the
  // employer (null if translation fails; the employer still sees the original).
  async function sendComment(): Promise<boolean> {
    if (!supabase || !caseId) return false
    const body = comment.trim()
    if (!body) return false
    setSending(true)
    const src = view && view !== 'notfound' ? view.case.original_lang : lang
    const ja = await translateText(body, 'ja', src || lang)
    const { data: ok, error } = await supabase.rpc('add_worker_message', {
      p_case_id: caseId,
      p_body: body,
      p_lang: src || lang,
      p_translated: ja ?? '',
    })
    setSending(false)
    if (error || ok === false) {
      setConfirmError(true)
      return false
    }
    setComment('')
    return true
  }

  async function sendOnly() {
    if (await sendComment()) load()
  }

  async function confirm(fixed: boolean) {
    if (!supabase || !caseId) return
    // FIX: post the optional comment FIRST. confirm_case(true) closes the
    // case, and a closed case no longer accepts messages, so the old order
    // silently dropped every "Yes" comment.
    await sendComment()
    const { data: ok } = await supabase.rpc('confirm_case', {
      p_case_id: caseId,
      p_fixed: fixed,
    })
    if (ok === false) {
      setConfirmError(true) // wrong status or unknown UUID — don't pretend
      return
    }
    if (!fixed) setJustEscalated(true) // optimistic: don't wait for the poll
    load()
  }

  if (loading) {
    return (
      <div className="container">
        <p className="muted">{t.loading}</p>
      </div>
    )
  }

  if (view === 'notfound' || !view) {
    return (
      <div className="container">
        <div className="banner gray">{t.caseNotFound}</div>
        <LanguageToggle lang={lang} onChange={setLangOverride} />
      </div>
    )
  }

  const { case: c, messages, company_name } = view
  const escalated = c.status === 'escalated' || justEscalated

  return (
    <div className="container">
      <h1>{t.myReport}</h1>
      <p className="muted small">{company_name}</p>
      <LanguageToggle lang={lang} onChange={setLangOverride} />
      <p className="small muted">🔖 {t.bookmarkHint}</p>

      {confirmError && (
        <div className="banner red">{t.confirmError}</div>
      )}
      {escalated && (
        <div className="banner orange">{t.sentToCoop}</div>
      )}
      {c.status === 'closed' && (
        <div className="banner green">{t.yesFixed} ✓</div>
      )}

      <div className="card">
        <div className="small muted">{new Date(c.created_at).toLocaleString()}</div>
        <p style={{ whiteSpace: 'pre-wrap' }}>{c.description_original}</p>
      </div>

      <h2>{t.replyFromEmployer}</h2>
      {messages.length === 0 && <p className="muted">{t.waitingEmployer}</p>
      }
      {messages.map((m) => (
        <div key={m.id} className={`thread-msg ${m.author}`}>
          <div className="small muted">
            {m.author === 'employer' ? '🏢' : '👷'}{' '}
            {new Date(m.created_at).toLocaleString()}
          </div>
          <div style={{ whiteSpace: 'pre-wrap' }}>
            {m.author === 'employer'
              ? m.body_translated ?? m.body_original
              : m.body_original}
          </div>
        </div>
      ))}

      {c.status !== 'closed' && c.status !== 'fixed_pending_confirmation' && (
        <div style={{ marginTop: 20 }}>
          <label htmlFor="worker-message">{t.messageLabel}</label>
          <textarea
            id="worker-message"
            value={comment}
            maxLength={2000}
            onChange={(e) => setComment(e.target.value)}
          />
          <button
            className="btn btn-primary"
            style={{ marginTop: 8 }}
            disabled={sending || !comment.trim()}
            onClick={sendOnly}
          >
            {sending ? '…' : t.sendMessage}
          </button>
        </div>
      )}

      {c.status === 'fixed_pending_confirmation' && (
        <div style={{ marginTop: 20 }}>
          <label htmlFor="worker-comment">{t.commentLabel}</label>
          <textarea
            id="worker-comment"
            value={comment}
            maxLength={2000}
            placeholder={t.commentPlaceholder}
            onChange={(e) => setComment(e.target.value)}
          />
          <p className="small muted">{t.commentOptional}</p>
          <div className="btn-row">
            <button className="btn btn-yes" disabled={sending} onClick={() => confirm(true)}>
              {t.yesFixed}
            </button>
            <button className="btn btn-no" disabled={sending} onClick={() => confirm(false)}>
              {t.noNotFixed}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}