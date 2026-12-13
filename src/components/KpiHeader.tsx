import type { Kpis } from '../lib/types'

// The KPI numbers come from the get_kpis() RPC — the frontend never
// recomputes. The footnote makes the number auditable on stage.
export function KpiHeader({ kpis }: { kpis: Kpis | null }) {
  const yen = (n: number) => `¥${n.toLocaleString('en-US')}`
  return (
    <>
      <div className="kpi-grid">
        <div className="kpi">
          <div className="value">{kpis?.open_count ?? '—'}</div>
          <div className="label">open cases</div>
        </div>
        <div className="kpi overdue">
          <div className="value">{kpis?.overdue_count ?? '—'}</div>
          <div className="label">overdue</div>
        </div>
        <div className="kpi risk">
          <div className="value">{kpis ? yen(kpis.yen_at_risk) : '—'}</div>
          <div className="label">at risk (open + awaiting confirmation)</div>
        </div>
        <div className="kpi">
          <div className="value">{kpis?.avg_days_to_fix ?? '—'}</div>
          <div className="label">avg days to fix</div>
        </div>
      </div>
      <div className="kpi-footnote">
        10% on-time, 30% overdue/serious × ¥900k replacement cost — pilot
        assumption, not a measured result.
      </div>
    </>
  )
}