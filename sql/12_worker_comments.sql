-- 12_worker_comments.sql — add the worker comment RPC to an existing DB.
-- Run ONCE in Supabase → SQL Editor if you set up before this feature.
-- Idempotent. No data changes.
--
-- Adds add_worker_message(case, body, lang, translated): lets a worker attach
-- a comment when answering "yes/no fixed". Security definer because anon
-- workers cannot INSERT into messages directly. Author is forced to 'worker'.

create or replace function add_worker_message(
  p_case_id uuid,
  p_body text,
  p_lang text,
  p_translated text
) returns boolean
  language plpgsql security definer set search_path = public as
$$
declare
  v_status text;
begin
  if p_body is null or length(trim(p_body)) = 0 or length(p_body) > 2000 then
    return false;
  end if;
  select status into v_status from cases where id = p_case_id;
  if not found then
    return false;
  end if;
  if v_status = 'closed' then  -- FIX: workers may write on any open case
    return false;
  end if;
  insert into messages (case_id, author, body_original, body_translated, lang)
  values (p_case_id, 'worker', p_body, nullif(p_translated, ''), coalesce(p_lang, 'en'));
  return true;
end;
$$;

revoke all on function add_worker_message(uuid, text, text, text) from public;
grant execute on function add_worker_message(uuid, text, text, text) to anon, authenticated;

select 'add_worker_message installed' as status;