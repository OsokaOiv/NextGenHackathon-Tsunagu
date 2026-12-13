-- 09_grants.sql — table-level grants for the authenticated role.
-- Run this ONCE in Supabase → SQL Editor if you already ran 01–06 before
-- the grants were added to 01_schema.sql. Idempotent — safe to re-run.
--
-- Why: RLS is a second gate after grants. Without these, every direct table
-- query returns 42501 "permission denied for table profiles" even though the
-- RLS policies exist. The security-definer RPCs masked this because they run
-- as the table owner.

grant select on companies, profiles, workers, cases, messages to authenticated;
grant update on cases to authenticated;
grant insert on messages to authenticated;

-- anon gets nothing: workers go through the security-definer RPCs.
-- No DELETE, no TRUNCATE for anyone via the API.

-- Verify: as an authenticated user the app can now read its own profile.
select 'grants applied' as status;