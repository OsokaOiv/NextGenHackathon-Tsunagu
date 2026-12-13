-- 04_dashboard.sql — get_kpis(): the SINGLE source of truth for KPI math.
-- The frontend renders what this returns; it never recomputes.
-- Source: specs/04-data-model.md §4.
--
--   replacement cost: ¥900,000 (pilot assumption)
--   P(leave): 10% on-time, 30% overdue or serious
--   at-risk = status NOT IN ('closed','escalated')
--   overdue = now() > fix_due_at AND status NOT IN ('closed','escalated')

create or replace function get_kpis()
returns json
  language sql stable security definer set search_path = public as
$$
  with visible as (
    -- RLS still applies through security definer's caller context for the
    -- dashboard, but get_kpis is scoped to the caller's company explicitly.
    select c.* from cases c
    where c.company_id = auth_company()
  ),
  at_risk as (
    select * from visible where status not in ('closed', 'escalated')
  )
  select json_build_object(
    'open_count',
      (select count(*) from visible where status in ('open', 'replied')),
    'overdue_count',
      (select count(*) from at_risk where now() > fix_due_at),
    'yen_at_risk',
      (select coalesce(sum(
        case when now() > fix_due_at or serious then 270000 else 90000 end
      ), 0) from at_risk),
    'avg_days_to_fix',
      (select round(avg(extract(epoch from (closed_at - created_at)) / 86400.0)::numeric, 1)
       from visible where status = 'closed' and closed_at is not null)
  );
$$;

revoke all on function get_kpis() from public;
grant execute on function get_kpis() to authenticated;