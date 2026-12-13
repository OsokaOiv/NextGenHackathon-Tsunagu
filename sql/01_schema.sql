-- 01_schema.sql — tables + RLS.
-- Order matters: 01 → 02 → 03 → 04 → 06, then create the 3 auth users, then 05.
-- Source of truth: specs/04-data-model.md.

create extension if not exists "pgcrypto";

-- ---------- tables ----------

create table if not exists companies (
  id   uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null
);

create table if not exists profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  company_id   uuid references companies (id),
  role         text not null check (role in ('employer', 'coop')),
  display_name text not null
);

create table if not exists workers (
  id           uuid primary key default gen_random_uuid(),
  company_id   uuid not null references companies (id),
  display_name text not null,
  language     text not null default 'vi',
  anonymous_allowed boolean not null default true
);

create table if not exists cases (
  id                   uuid primary key default gen_random_uuid(),
  company_id           uuid not null references companies (id),
  worker_id            uuid references workers (id),
  category             text,
  description_original text not null,
  original_lang        text not null default 'vi',
  description_ja       text,
  status               text not null default 'open'
                       check (status in ('open','replied','fixed_pending_confirmation','closed','escalated')),
  owner                text,
  reply_due_at         timestamptz not null,
  fix_due_at           timestamptz not null,
  serious              boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  closed_at            timestamptz
);

create table if not exists messages (
  id              uuid primary key default gen_random_uuid(),
  case_id         uuid not null references cases (id) on delete cascade,
  author          text not null check (author in ('worker','employer')),
  body_original   text not null,
  body_translated text,
  lang            text not null default 'vi',
  created_at      timestamptz not null default now()
);

create index if not exists cases_company_idx on cases (company_id);
create index if not exists cases_status_idx  on cases (status);
create index if not exists messages_case_idx on messages (case_id);

-- ---------- helper: the caller's role/company ----------

create or replace function auth_role() returns text
  language sql stable security definer set search_path = public as
  $$ select role from profiles where id = auth.uid() $$;

create or replace function auth_company() returns uuid
  language sql stable security definer set search_path = public as
  $$ select company_id from profiles where id = auth.uid() $$;

-- ---------- RLS ----------

alter table companies enable row level security;
alter table profiles  enable row level security;
alter table workers   enable row level security;
alter table cases     enable row level security;
alter table messages  enable row level security;

-- companies: any signed-in user may read company names (needed for joins)
create policy companies_read on companies for select
  to authenticated using (true);

-- profiles: a user reads only their own profile
create policy profiles_self on profiles for select
  to authenticated using (id = auth.uid());

-- workers: employers see their own company's roster (for display names)
create policy workers_own_company on workers for select
  to authenticated using (company_id = auth_company());

-- workers: the cooperative sees workers attached to escalated cases
-- (so a name can be shown next to an escalation). Without this, teto's
-- auth_company() is NULL and every escalated worker shows as "anonymous".
create policy workers_coop_escalated on workers for select
  to authenticated using (
    auth_role() = 'coop'
    and exists (select 1 from cases c
                where c.worker_id = workers.id and c.status = 'escalated')
  );

-- cases: employers read their own company; the cooperative reads escalated.
create policy cases_employer_select on cases for select
  to authenticated using (company_id = auth_company());

create policy cases_coop_select on cases for select
  to authenticated using (auth_role() = 'coop' and status = 'escalated');

-- cases: employers may update their own non-closed cases, but the only
-- statuses they may WRITE are 'replied' and 'fixed_pending_confirmation'.
-- This blocks closing (worker RPC only) and escalating (worker RPC / cron).
-- Escalation is NOT terminal: an employer may still reply and mark fixed
-- after a case escalates; it stays visible to the coop until the worker
-- confirms. See specs/04-data-model.md §3.
create policy cases_employer_update on cases for update
  to authenticated
  using (company_id = auth_company() and status <> 'closed')
  with check (status in ('replied', 'fixed_pending_confirmation'));

-- messages: employers read/write their own company's threads.
create policy messages_employer_select on messages for select
  to authenticated using (
    exists (select 1 from cases c where c.id = messages.case_id
            and c.company_id = auth_company())
  );

create policy messages_employer_insert on messages for insert
  to authenticated with check (
    author = 'employer'
    and exists (select 1 from cases c where c.id = messages.case_id
                and c.company_id = auth_company())
  );

-- The cooperative reads messages only on escalated cases it can see.
create policy messages_coop_select on messages for select
  to authenticated using (
    auth_role() = 'coop'
    and exists (select 1 from cases c where c.id = messages.case_id
                and c.status = 'escalated')
  );

-- Anonymous (anon) users get NO direct table access. Everything a worker
-- does goes through the security-definer RPCs in 02_worker_functions.sql.

-- ---------- table-level grants ----------
-- RLS is a SECOND gate: it only filters rows AFTER the role has been granted
-- the privilege. Without these, authenticated users get 42501 "permission
-- denied for table profiles" even though the profiles_self policy exists.
-- (The security-definer RPCs masked this — they run as the table owner.)
--
-- RLS still decides WHICH rows each statement may touch; these grants only
-- open the door. anon gets NOTHING here: workers are anonymous and must go
-- through the security-definer RPCs.

grant select on companies, profiles, workers, cases, messages to authenticated;
grant update on cases to authenticated;            -- RLS with-check limits this
                                                  -- to status IN ('replied','fixed_pending_confirmation')
grant insert on messages to authenticated;        -- RLS with-check requires
                                                  -- author='employer' + own company
-- No DELETE, no TRUNCATE for anyone via the API.
-- No grants to anon at all.