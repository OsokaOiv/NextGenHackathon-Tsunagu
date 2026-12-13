import { Link } from 'react-router-dom'
import type { Case } from '../lib/types'

export function isOverdue(c: Case): boolean {
  return (
    c.status !== 'closed' &&
    c.status !== 'escalated' &&
    new Date(c.fix_due_at).getTime() < Date.now()
  )
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  open: { label: 'open', cls: '' },
  replied: { label: 'replied', cls: '' },
  fixed_pending_confirmation: { label: 'awaiting worker', cls: 'orange' },
  escalated: { label: 'escalated', cls: 'red' },
  closed: { label: 'closed', cls: 'gray' },
}

export function CaseRow({
  c,
  workerName,
  to,
}: {
  c: Case
  workerName: string
  to?: string
}) {
  const overdue = isOverdue(c)
  const badge = STATUS_BADGE[c.status]
  const translationPending =
    c.description_original && !c.description_ja &&
    Date.now() - new Date(c.created_at).getTime() > 10_000

  const inner = (
    <>
      <div className="row-top">
        <span>{workerName} — {c.category ?? 'issue'}</span>
        <span className={`badge ${badge.cls}`}>{badge.label}</span>
      </div>
      <div className="row-sub">
        {c.description_ja ?? c.description_original}
        {translationPending && (
          <span className="badge orange" style={{ marginLeft: 8 }}>
            translation pending — check Edge Function logs
          </span>
        )}
      </div>
      <div className="row-sub">
        {overdue ? '🔴 overdue · ' : ''}
        fix by {new Date(c.fix_due_at).toLocaleDateString()}
      </div>
    </>
  )

  if (!to) {
    return <div className={`case-row ${overdue ? 'overdue' : ''}`}>{inner}</div>
  }
  return (
    <Link to={to} className={`case-row ${overdue ? 'overdue' : ''}`}>
      {inner}
    </Link>
  )
}