-- 08_diag_whoami.sql — diagnostic only. Paste into Supabase SQL Editor → Run.
-- Returns what Postgres sees for the CURRENT authenticated request:
-- the auth.uid(), the JWT role, and whether a profile row is visible.
-- Safe to keep; harmless (returns only the caller's own info).

create or replace function whoami()
returns json
  language plpgsql stable security definer set search_path = public as
$$
begin
  return json_build_object(
    'auth_uid', auth.uid(),
    'auth_role', auth.role(),
    'profile_visible', exists (select 1 from profiles where id = auth.uid()),
    'profile_role', (select role from profiles where id = auth.uid())
  );
end;
$$;

revoke all on function whoami() from public;
grant execute on function whoami() to anon, authenticated;

-- Also show, from the SQL editor side (service role, bypasses RLS):
select u.email, u.id::text as auth_id,
       (p.id is not null) as has_profile,
       p.role, p.display_name
from auth.users u
left join profiles p on p.id = u.id
order by u.email;