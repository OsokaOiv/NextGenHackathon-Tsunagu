-- 03_escalation.sql — idempotent escalation, with or without pg_cron.
-- pg_cron is not guaranteed on free-tier projects. If it can't be enabled,
-- the app calls run_escalation() on dashboard load instead (src/pages/Dashboard).
-- Source: specs/04-data-model.md §4.

create or replace function run_escalation()
returns integer
  language plpgsql security definer set search_path = public as
$$
declare
  v_count integer;
begin
  update cases set status = 'escalated', updated_at = now()
  where status not in ('closed', 'escalated') and now() > fix_due_at;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- The app calls this from the dashboard as the no-cron fallback. It is safe
-- for anyone to invoke: it only ever applies the deadline rule.
revoke all on function run_escalation() from public;
grant execute on function run_escalation() to anon, authenticated;

-- Optional: schedule it every 5 minutes if pg_cron is available.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('tsunagu-escalate', '*/5 * * * *', 'select run_escalation()');
  end if;
exception when others then
  -- Extension unavailable on this project: the app-side fallback covers it.
  raise notice 'pg_cron not available — app will call run_escalation() on dashboard load';
end;
$$;