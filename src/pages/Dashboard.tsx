import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { translateText } from '../lib/translate'
import { notifyBrowser, notifyToast, onToast, requestNotificationPermission } from '../lib/notify'
import { strings } from '../lib/strings'
import type { Case, Kpis, Message, Profile, Worker } from '../lib/types'
import { Topbar } from '../components/Topbar'
import { KpiHeader } from '../components/KpiHeader'
import { CaseRow } from '../components/CaseRow'

const DASH_STRINGS = strings.en

const POLL_MS = 10_000

export default function Dashboard() {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [kpis, setKpis] = useState<Kpis | null>(null)
  const [cases, setCases] = useState<Case[] | null>(null)
  const [workers, setWorkers] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<Case | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const prevIds = useRef<Set<string>>(new Set())
  const prevStatus = useRef<Map<string, string>>(new Map())
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const t = DASH_STRINGS

  // Request browser-notification permission once the dashboard is in use.
  useEffect(() => {
    requestNotificationPermission()
  }, [])

  // Global toast listener (mark-fixed, reply-sent, worker-confirmed, …).
  useEffect(() => {
    return onToast((toastMsg) => {
      setToast(toastMsg.text)
      setTimeout(() => setToast(null), 5000)
    })
  }, [])

  // Polling and Realtime both call load(); debounce so a simultaneous tick +
  // change event doesn't interleave two fetches (duplicate toasts, stale
  // detail panel).
  const load = useCallback(async () => {
    if (!supabase) return
    // pg_cron-free fallback: idempotent, safe on every load.
    supabase.rpc('run_escalation').then(() => {})

    const [{ data: kpiData }, { data: caseData }, { data: workerData }] = await Promise.all([
      supabase.rpc('get_kpis'),
      supabase.from('cases').select('*').order('created_at', { ascending: false }),
      supabase.from('workers').select('id, display_name'),
    ])

    if (kpiData) setKpis(kpiData as Kpis)
    if (workerData) {
      setWorkers(Object.fromEntries((workerData as Worker[]).map((w) => [w.id, w.display_name])))
    }
    if (caseData) {
      const list = caseData as Case[]
      // Toast on genuinely new reports (not the first load).
      if (prevIds.current.size > 0) {
        const fresh = list.filter((c) => !prevIds.current.has(c.id))
        if (fresh.length > 0) {
          setToast(`${t.newReportToast} (${fresh.length})`)
          notifyBrowser(t.newReportToast, `${fresh.length} new report(s)`)
          setTimeout(() => setToast(null), 5000)
        }
      }
      // Feedback when a worker answers the fix confirmation.
      for (const c of list) {
        const before = prevStatus.current.get(c.id)
        if (before === 'fixed_pending_confirmation' && c.status === 'closed') {
          notifyToast(t.workerConfirmedFixed)
          notifyBrowser(t.workerConfirmedFixed, c.description_ja ?? c.description_original)
        }
        if (before === 'fixed_pending_confirmation' && c.status === 'escalated') {
          notifyToast(t.workerRejected)
          notifyBrowser(t.workerRejected, c.description_ja ?? c.description_original)
        }
      }
      prevStatus.current = new Map(list.map((c) => [c.id, c.status]))
      prevIds.current = new Set(list.map((c) => c.id))
      setCases(list)
      // Keep an open detail panel in sync with fresh data.
      setSelected((sel) => (sel ? list.find((c) => c.id === sel.id) ?? null : null))
    }
  }, [])

  const scheduleLoad = useCallback(() => {
    if (loadTimer.current) clearTimeout(loadTimer.current)
    loadTimer.current = setTimeout(() => load(), 300)
  }, [load])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) {
        setProfile(null)
        return
      }
      // Explicit eq('id', auth.uid()) mirrors the RLS predicate
      // profiles_self (id = auth.uid()); maybeSingle() treats 0 rows as
      // 'no profile' instead of throwing like single() would.
      const { data: p } = await supabase!
        .from('profiles')
        .select('*')
        .eq('id', data.session.user.id)
        .maybeSingle()
      setProfile((p as Profile) ?? null)
    })
  }, [])

  useEffect(() => {
    if (!profile) return
    load()
    const timer = setInterval(load, POLL_MS)

    // Realtime is best-effort — polling above is the guarantee.
    const channel = supabase!
      .channel('dashboard-cases')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cases' }, scheduleLoad)
      .subscribe()

    return () => {
      clearInterval(timer)
      if (loadTimer.current) clearTimeout(loadTimer.current)
      supabase!.removeChannel(channel)
    }
  }, [profile, load])

  if (profile === undefined) {
    return <div className="container"><p className="muted">Loading…</p></div>
  }
  if (profile === null) return <Navigate to="/login" replace />

  // "Open" must match get_kpis(): open|replied only. Escalated belongs to
  // /coop; fixed_pending_confirmation is the worker's move, not an open case.
  const open = (cases ?? []).filter(
    (c) => c.status === 'open' || c.status === 'replied',
  )
  const awaiting = (cases ?? []).filter(
    (c) => c.status === 'fixed_pending_confirmation',
  )

  return (
    <div className="container">
      <Topbar title={profile.display_name} showQr />
      <KpiHeader kpis={kpis} />

      {selected ? (
        <CaseDetail
          c={selected}
          workerName={selected.worker_id ? workers[selected.worker_id] ?? 'anonymous' : 'anonymous'}
          onBack={() => setSelected(null)}
          onChanged={load}
        />
      ) : (
        <>
          <h2>Open cases</h2>
          {cases === null && <p className="muted">Loading…</p>}
          {cases !== null && open.length === 0 && (
            <div className="banner gray">No open cases. Every problem heard.</div>
          )}
          {open.map((c) => (
            <div key={c.id} onClick={() => setSelected(c)} style={{ cursor: 'pointer' }}>
              <CaseRow
                c={c}
                workerName={c.worker_id ? workers[c.worker_id] ?? 'anonymous' : 'anonymous'}
              />
            </div>
          ))}
          {awaiting.length > 0 && (
            <>
              <h2 style={{ marginTop: 20 }}>Awaiting worker confirmation</h2>
              {awaiting.map((c) => (
                <div key={c.id} onClick={() => setSelected(c)} style={{ cursor: 'pointer' }}>
                  <CaseRow
                    c={c}
                    workerName={c.worker_id ? workers[c.worker_id] ?? 'anonymous' : 'anonymous'}
                  />
                </div>
              ))}
            </>
          )}
        </>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}

function CaseDetail({
  c,
  workerName,
  onBack,
  onChanged,
}: {
  c: Case
  workerName: string
  onBack: () => void
  onChanged: () => void
}) {
  const t = DASH_STRINGS
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)

  const loadMessages = useCallback(async () => {
    if (!supabase) return
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('case_id', c.id)
      .order('created_at')
    if (data) setMessages(data as Message[])
  }, [c.id])

  // FIX: refresh the thread every 5 s and whenever the case row changes.
  // Before, it loaded once when the case was opened, so a worker's reply
  // never showed up on the employer side.
  useEffect(() => {
    loadMessages()
    const timer = setInterval(loadMessages, 5_000)
    return () => clearInterval(timer)
  }, [loadMessages, c.updated_at, c.status])

  async function sendReply() {
    if (!supabase || !reply.trim()) return
    setSending(true)
    // Translate into the worker's language (English or Vietnamese); if Google
    // fails, store null and the worker page falls back to the Japanese
    // original. The case's original_lang drives the target.
    const target = c.original_lang === 'vi' ? 'vi' : 'en'
    const translated = await translateText(reply.trim(), target, 'ja')
    await supabase.from('messages').insert({
      case_id: c.id,
      author: 'employer',
      body_original: reply.trim(),
      body_translated: translated,
      lang: 'ja',
    })
    if (c.status === 'open') {
      await supabase.from('cases').update({ status: 'replied' }).eq('id', c.id)
    }
    setReply('')
    setSending(false)
    await loadMessages()
    notifyToast(t.replySent)
    onChanged()
  }

  async function markFixed() {
    if (!supabase) return
    if (!window.confirm(t.markFixedConfirm)) return
    await supabase
      .from('cases')
      .update({ status: 'fixed_pending_confirmation' })
      .eq('id', c.id)
    notifyToast(t.markedFixed)
    onChanged()
  }

  async function retryTranslation() {
    const ja = await translateText(c.description_original, 'ja', c.original_lang)
    if (ja && supabase) {
      await supabase.rpc('set_translation', { p_case_id: c.id, p_ja: ja })
      onChanged()
    }
  }

  const canMarkFixed =
    c.status === 'replied' || c.status === 'escalated'

  return (
    <div>
      <button className="btn btn-outline" style={{ minHeight: 36, marginBottom: 12 }} onClick={onBack}>
        ← Back to cases
      </button>

      <div className="card">
        <div className="row-top">
          <h2 style={{ margin: 0 }}>{workerName} — {c.category ?? 'issue'}</h2>
          <span className={`badge ${c.status === 'escalated' ? 'red' : ''}`}>
            {c.status.replace(/_/g, ' ')}
          </span>
        </div>
        <p className="small muted">
          Reply due {new Date(c.reply_due_at).toLocaleString()} · Fix due{' '}
          {new Date(c.fix_due_at).toLocaleString()}
        </p>

        <h2 style={{ marginTop: 16 }}>日本語 (translation)</h2>
        {c.description_ja ? (
          <p style={{ whiteSpace: 'pre-wrap' }}>{c.description_ja}</p>
        ) : (
          <div className="banner orange">
            Translation pending — check Edge Function logs.{' '}
            <button className="btn btn-outline" style={{ minHeight: 30, padding: '2px 10px' }} onClick={retryTranslation}>
              Retry
            </button>
          </div>
        )}

        <h2>Original ({c.original_lang})</h2>
        <p className="muted" style={{ whiteSpace: 'pre-wrap' }}>{c.description_original}</p>
      </div>

      <h2>Thread</h2>
      {messages === null && <p className="muted">Loading…</p>}
      {messages?.length === 0 && <p className="muted">No messages yet.</p>}
      {messages?.map((m) => (
        <div key={m.id} className={`thread-msg ${m.author}`}>
          <div className="small muted">
            {m.author === 'employer' ? '🏢 employer' : '👷 worker'} ·{' '}
            {new Date(m.created_at).toLocaleString()}
          </div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{m.body_original}</div>
          {m.body_translated && (
            <div className="small muted" style={{ whiteSpace: 'pre-wrap' }}>
              → {m.body_translated}
            </div>
          )}
        </div>
      ))}

      <label htmlFor="reply">Reply (Japanese)</label>
      <textarea
        id="reply"
        value={reply}
        maxLength={2000}
        placeholder="修理が完了しました。確認してください。"
        onChange={(e) => setReply(e.target.value)}
      />
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button className="btn btn-primary" disabled={sending || !reply.trim()} onClick={sendReply}>
          {sending ? 'Sending…' : 'Send'}
        </button>
        <button className="btn btn-outline" disabled={!canMarkFixed} onClick={markFixed}>
          Mark as fixed
        </button>
      </div>
    </div>
  )
}