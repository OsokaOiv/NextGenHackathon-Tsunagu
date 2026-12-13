// Domain types. Mirror the schema in sql/01_schema.sql and specs/04-data-model.md.

export type CaseStatus =
  | 'open'
  | 'replied'
  | 'fixed_pending_confirmation'
  | 'closed'
  | 'escalated'

export type Role = 'employer' | 'coop'

export interface Company {
  id: string
  slug: string
  name: string
}

export interface Profile {
  id: string
  company_id: string | null
  role: Role
  display_name: string
}

export interface Worker {
  id: string
  company_id: string
  display_name: string
  language: string
}

export interface Case {
  id: string
  company_id: string
  worker_id: string | null
  category: string | null
  description_original: string
  original_lang: string
  description_ja: string | null
  status: CaseStatus
  owner: string | null
  reply_due_at: string
  fix_due_at: string
  serious: boolean
  created_at: string
  updated_at: string
  closed_at: string | null
}

export interface Message {
  id: string
  case_id: string
  author: 'worker' | 'employer'
  body_original: string
  body_translated: string | null
  lang: string
  created_at: string
}

// get_kpis() RPC result — the ONLY place KPI numbers are computed.
export interface Kpis {
  open_count: number
  overdue_count: number
  yen_at_risk: number
  avg_days_to_fix: number | null
}

export interface WorkerCaseView {
  case: Case
  messages: Message[]
  company_name: string
}