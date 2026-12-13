-- 07_repair_profiles.sql — diagnose and repair missing profiles.
-- Paste the ENTIRE file into Supabase → SQL Editor and Run. Idempotent.
-- Reuses the exact email→company/role/display_name mapping from 05_seed.sql
-- so the result matches a clean run of 01+05.
--
-- What it does:
--   1. Diagnostic: every auth.users row, whether it has a profile, and the email.
--   2. Insert/update profiles for auth users whose email is one of the three
--      known addresses (bocchi, miku, teto). Same logic as 05_seed.sql.
--   3. WARNING for any auth user whose email is NOT one of the three known
--      addresses (no profile is created for unknowns — that's a security
--      decision for the team).
--   4. Final counts (auth_users, profiles, cases) + reminder that cases = 9.

-- -------------------------------------------------------------------------
-- 1. Diagnostic: all auth users and whether they have a profile
-- -------------------------------------------------------------------------
do $$
declare
  r record;
begin
  raise notice '--- 07_repair_profiles: diagnostic ---';
  for r in
    select
      u.id,
      u.email,
      (p.id is not null) as has_profile,
      p.role,
      p.display_name,
      p.company_id
    from auth.users u
    left join profiles p on p.id = u.id
    order by u.email
  loop
    raise notice 'auth user: %  id=%  has_profile=%  role=%  display_name=%',
      r.email, r.id, r.has_profile, coalesce(r.role, '(none)'), coalesce(r.display_name, '(none)');
    if not r.has_profile then
      raise notice '  -> MISSING profile for % (%)', r.email, r.id;
    end if;
  end loop;

  if not exists (select 1 from auth.users) then
    raise notice 'No rows in auth.users — create the 3 demo users first (Guide A step 4), then re-run this file.';
  end if;
end;
$$;

-- -------------------------------------------------------------------------
-- 2. Insert/update profiles for the three known emails
--    (same mapping as 05_seed.sql — do not edit without updating 05 too)
-- -------------------------------------------------------------------------
insert into profiles (id, company_id, role, display_name)
select u.id,
       case
         when u.email = 'bocchi@tsunagu.demo' then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid
         when u.email = 'miku@tsunagu.demo'   then 'bbbbbbbb-0000-4000-8000-000000000001'::uuid
         when u.email = 'teto@tsunagu.demo'   then null
       end,
       case
         when u.email = 'teto@tsunagu.demo' then 'coop'
         else 'employer'
       end,
       case u.email
         when 'bocchi@tsunagu.demo' then 'bocchi (Aichi Parts)'
         when 'miku@tsunagu.demo'   then 'miku (Toyohashi Metal)'
         when 'teto@tsunagu.demo'   then 'teto (Cooperative)'
       end
from auth.users u
where u.email in ('bocchi@tsunagu.demo', 'miku@tsunagu.demo', 'teto@tsunagu.demo')
 on conflict (id) do update
  set company_id = excluded.company_id,
      role = excluded.role,
      display_name = excluded.display_name;

-- -------------------------------------------------------------------------
-- 3. WARNING for auth users with unexpected emails
--    (no profile is created — the team must decide)
-- -------------------------------------------------------------------------
do $$
declare
  r record;
  v_found boolean := false;
begin
  for r in
    select u.id, u.email
    from auth.users u
    where u.email not in ('bocchi@tsunagu.demo', 'miku@tsunagu.demo', 'teto@tsunagu.demo')
    order by u.email
  loop
    if not v_found then
      raise warning 'Unexpected auth user email(s) — no profile was created for these. Fix the email or add a policy decision:';
      v_found := true;
    end if;
    raise warning '  unexpected: %  id=%', r.email, r.id;
  end loop;

  if v_found then
    raise notice 'A stray personal email will NOT silently become an employer. Correct the email in Authentication → Users, then re-run this file.';
  end if;
end;
$$;

-- -------------------------------------------------------------------------
-- 4. Final counts + reminder
-- -------------------------------------------------------------------------
do $$
declare
  v_auth integer;
  v_profiles integer;
  v_cases integer;
begin
  select count(*) into v_auth from auth.users;
  select count(*) into v_profiles from profiles;
  select count(*) into v_cases from cases;

  raise notice '--- final counts ---';
  raise notice 'auth.users: %', v_auth;
  raise notice 'profiles:   %', v_profiles;
  raise notice 'cases:      %', v_cases;

  if v_auth = 3 and v_profiles = 3 then
    raise notice 'Profiles look correct (3 auth users, 3 profiles).';
  elsif v_auth <> v_profiles then
    raise warning 'auth.users count (%) != profiles count (%) — check the diagnostic above.', v_auth, v_profiles;
  end if;

  if v_cases <> 9 then
    raise warning 'cases is % but should be 9. If you truncated, re-run 05_seed.sql (or 99_reset_demo.sql then 05).', v_cases;
  else
    raise notice 'cases = 9 — OK.';
  end if;

  raise notice 'If you recently deleted/recreated an auth user, note that profiles cascades on delete — this file has now recreated the missing profile row.';
end;
$$;
