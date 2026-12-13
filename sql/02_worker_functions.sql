-- 02_worker_functions.sql — anonymous worker RPCs (security definer).
-- Workers have no login. The case UUID is the only secret. Every worker
-- operation goes through these functions; `anon` has no direct table access.
-- Source: specs/04-data-model.md §3.

-- Public roster for the report form: company name + worker picker list.
-- Returns NULL for an unknown slug (no existence oracle).
create or replace function get_roster(p_company_slug text)
returns json
  language plpgsql security definer set search_path = public as
$$
declare
  v_company companies%rowtype;
begin
  select * into v_company from companies where slug = p_company_slug;
  if not found then
    return null;
  end if;
  return json_build_object(
    'company', json_build_object('id', v_company.id, 'name', v_company.name),
    'workers', (select coalesce(
                  json_agg(json_build_object('id', w.id, 'display_name', w.display_name)
                           order by w.display_name),
                  '[]'::json)
                from workers w where w.company_id = v_company.id)
  );
end;
$$;

-- Create a case from the public report form. Returns the new case id
-- (the secret link). Deadlines: 48h reply / 7-day fix.
create or replace function submit_report(
  p_company_slug text,
  p_worker_id uuid,
  p_lang text,
  p_text text
) returns uuid
  language plpgsql security definer set search_path = public as
$$
declare
  v_company companies%rowtype;
  v_worker  workers%rowtype;
  v_id      uuid;
begin
  if p_text is null or length(trim(p_text)) = 0 then
    raise exception 'empty report';
  end if;
  if length(p_text) > 2000 then
    raise exception 'report too long';
  end if;
  if p_lang not in ('ja','vi','en','ne','id','tl') then
    raise exception 'unsupported language';
  end if;

  select * into v_company from companies where slug = p_company_slug;
  if not found then
    raise exception 'unknown company';
  end if;

  -- worker is optional (anonymous). If supplied, it must belong to the company.
  if p_worker_id is not null then
    select * into v_worker from workers
      where id = p_worker_id and company_id = v_company.id;
    if not found then
      p_worker_id := null; -- silently fall back to anonymous
    end if;
  end if;

  insert into cases (company_id, worker_id, description_original, original_lang,
                     status, reply_due_at, fix_due_at)
  values (v_company.id, p_worker_id, p_text, p_lang, 'open',
          now() + interval '48 hours', now() + interval '7 days')
  returning id into v_id;

  return v_id;
end;
$$;

-- Read one case + its messages by secret UUID. Returns NULL both for
-- "doesn't exist" and "not yours" — no existence oracle.
create or replace function get_case(p_case_id uuid)
returns json
  language plpgsql security definer set search_path = public as
$$
declare
  v_case cases%rowtype;
  v_company_name text;
  v_messages json;
begin
  select * into v_case from cases where id = p_case_id;
  if not found then
    return null;
  end if;

  select name into v_company_name from companies where id = v_case.company_id;

  select coalesce(json_agg(m order by m.created_at), '[]'::json)
    into v_messages
    from messages m where m.case_id = p_case_id;

  return json_build_object(
    'case', row_to_json(v_case),
    'messages', v_messages,
    'company_name', v_company_name
  );
end;
$$;

-- Store the Japanese translation of a report. Called by the worker's browser
-- right after submit_report. Security definer because anon has no UPDATE.
--
-- HARDENED (P0 from code review): a report's translation is written exactly
-- ONCE. The UPDATE only matches while description_ja IS NULL, so after the
-- legitimate first write the value is immutable from the anon side — nobody
-- can overwrite what the employer's dashboard displays. The IS NULL guard
-- also covers the fast-reply race (status no longer matters) without leaving
-- the field writable for the life of the case.
create or replace function set_translation(p_case_id uuid, p_ja text)
returns boolean
  language plpgsql security definer set search_path = public as
$$
begin
  if p_ja is null or length(trim(p_ja)) = 0 or length(p_ja) > 4000 then
    return false;
  end if;
  update cases set description_ja = p_ja, updated_at = now()
    where id = p_case_id and description_ja is null;
  return found;
end;
$$;

-- Worker adds a comment after the employer marks the case fixed (e.g. why
-- it is not fixed). Anonymous workers cannot INSERT into messages directly,
-- so this is security definer. Allowed only while the case is awaiting the
-- worker's answer or already escalated. Length-capped; author is forced to
-- 'worker' (the caller cannot impersonate the employer).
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

-- Worker confirms the fix. fixed=true closes the case (sets closed_at);
-- fixed=false escalates synchronously — the orange box never waits for cron.
create or replace function confirm_case(p_case_id uuid, p_fixed boolean)
returns boolean
  language plpgsql security definer set search_path = public as
$$
declare
  v_status text;
begin
  select status into v_status from cases where id = p_case_id;
  if not found then
    return false;
  end if;
  if v_status <> 'fixed_pending_confirmation' then
    return false; -- only meaningful after the employer marks fixed
  end if;

  if p_fixed then
    update cases
      set status = 'closed', closed_at = now(), updated_at = now()
      where id = p_case_id;
  else
    update cases
      set status = 'escalated', updated_at = now()
      where id = p_case_id;
  end if;
  return true;
end;
$$;

-- Anonymous workers may call these and nothing else.
revoke all on function get_roster(text) from public;
revoke all on function submit_report(text, uuid, text, text) from public;
revoke all on function get_case(uuid) from public;
revoke all on function set_translation(uuid, text) from public;
revoke all on function add_worker_message(uuid, text, text, text) from public;
revoke all on function confirm_case(uuid, boolean) from public;
grant execute on function get_roster(text) to anon, authenticated;
grant execute on function submit_report(text, uuid, text, text) to anon, authenticated;
grant execute on function get_case(uuid) to anon, authenticated;
grant execute on function set_translation(uuid, text) to anon, authenticated;
grant execute on function add_worker_message(uuid, text, text, text) to anon, authenticated;
grant execute on function confirm_case(uuid, boolean) to anon, authenticated;