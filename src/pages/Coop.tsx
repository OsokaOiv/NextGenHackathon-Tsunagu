import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Case, Profile } from '../lib/types'
import { Topbar } from '../components/Topbar'
import { CaseRow } from '../components/CaseRow'

const POLL_MS = 10_000

// /coop — teto. Escalated cases only. Polls every 10 s: a fresh escalation
// must appear on stage without a reload and without depending on Realtime.
export default function Coop() {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined)
  const [cases, setCases] = useState<Case[] | null>(null)
  const [companies, setCompanies] = useState<Record<string, string>>({})
  const [workers, setWorkers] = useState<Record<string, string>>({})
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    if (!supabase) return
    const [{ data: caseData }, { data: companyData }, { data: workerData }] =
      await Promise.all([
        supabase.from('cases').select('*').eq('status', 'escalated')
          .order('updated_at', { ascending: false }),
        supabase.from('companies').select('id, name'),
        supabase.from('workers').select('id, display_name'),
      ])
    if (caseData) setCases(caseData as Case[])
    if (companyData) {
      setCompanies(Object.fromEntries(companyData.map((c) => [c.id, c.name])))
    }
    if (workerData) {
      setWorkers(Object.fromEntries(workerData.map((w) => [w.id, w.display_name])))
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
    const channel = supabase!
      .channel('coop-cases')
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

  return (
    <div className="container">
      <Topbar title="Cooperative — escalations" />
      <h2>Escalated cases</h2>
      <p className="muted small">
        Cases the worker says are not fixed, or the employer let pass the
        7-day deadline. This page is the cooperative's legal-duty record.
      </p>
      {cases === null && <p className="muted">Loading…</p>}
      {cases !== null && cases.length === 0 && (
        <div className="banner gray">No escalations.</div>
      )}
      {cases?.map((c) => (
        <div key={c.id}>
          <div className="small muted" style={{ marginBottom: 4 }}>
            {companies[c.company_id] ?? ''}
          </div>
          <CaseRow
            c={c}
            workerName={c.worker_id ? workers[c.worker_id] ?? 'anonymous' : 'anonymous'}
          />
        </div>
      ))}
    </div>
  )
}