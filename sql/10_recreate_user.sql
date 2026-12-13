-- 10_recreate_user.sql — re-link profiles after deleting/recreating an auth user.
-- Paste into Supabase → SQL Editor → Run. Idempotent.
--
-- WHY THIS EXISTS: profiles.id references auth.users(id) ON DELETE CASCADE.
-- Deleting a user removes its profile row. Recreating the user gives it a
-- NEW uuid, so 05_seed.sql's email match creates a fresh profile — but if the
-- seed isn't re-run, the user logs in to "no profile".
--
-- USAGE: recreate the auth user in Authentication → Users (Auto Confirm ON),
-- then run this file. Repeat for every recreated user. It does NOT touch
-- cases, workers, companies, or messages.

insert into profiles (id, company_id, role, display_name)
select u.id,
       case u.email
         when 'bocchi@tsunagu.demo' then 'aaaaaaaa-0000-4000-8000-000000000001'::uuid
         when 'miku@tsunagu.demo'   then 'bbbbbbbb-0000-4000-8000-000000000001'::uuid
         when 'teto@tsunagu.demo'   then null
       end,
       case when u.email = 'teto@tsunagu.demo' then 'coop' else 'employer' end,
       case u.email
         when 'bocchi@tsunagu.demo' then 'bocchi (Aichi Parts)'
         when 'miku@tsunagu.demo'   then 'miku (Toyohashi Metal)'
         when 'teto@tsunagu.demo'   then 'teto (Cooperative)'
       end
from auth.users u
where u.email in ('bocchi@tsunagu.demo','miku@tsunagu.demo','teto@tsunagu.demo')
on conflict (id) do update
  set company_id = excluded.company_id,
      role = excluded.role,
      display_name = excluded.display_name;

select display_name, role, coalesce(company_id::text,'(null)') as company
from profiles order by display_name;

select
  (select count(*) from auth.users) as auth_users,
  (select count(*) from profiles)   as profiles,
  (select count(*) from cases)      as cases,
  (select count(*) from messages)   as messages;