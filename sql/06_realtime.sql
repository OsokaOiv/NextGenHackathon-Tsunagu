-- 06_realtime.sql — live dashboard updates (best-effort; polling is primary).
-- Both tables must be in the publication, and REPLICA IDENTITY FULL is
-- required so UPDATE payloads carry the old/new status rows.

alter table cases    replica identity full;
alter table messages replica identity full;

do $$
begin
  alter publication supabase_realtime add table cases;
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table messages;
exception when duplicate_object then null;
end;
$$;