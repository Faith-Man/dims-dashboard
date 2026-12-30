-- TASK-0372 · 3N1 check-in recording path · PROPOSED, NOT APPLIED to any DIMS database.
-- Kept outside supabase/migrations on purpose. Applying it needs Dominion1st's own approval, by name.
-- Adds three functions and one trigger. Creates no table, drops nothing, changes no existing row, policy, schedule or function.
-- Reuses public.notifications, its unique dedupe_key, and dims_internal.enqueue_notification (in-app only).
begin;

create function public.kubernesis_record_check_in(p_entry jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'dims_internal', 'pg_temp'
as $fn$
declare
  k text; v text;
  v_agent text; v_kind text; v_source text; v_relay text; v_status text; v_ref text; v_ctx text; v_hold text;
  v_test boolean; v_date text; v_key text; v_task public.tasks%rowtype; v_by text; v_receipt text; v_id uuid; v_row public.notifications%rowtype; v_reported timestamptz;
begin
  -- Who may record: a signed-in DIMS administrator, or a direct database session. Never anonymous, never an ordinary account.
  if auth.uid() is not null and public.med_is_admin() then v_by := 'administrator session ' || auth.uid()::text;
  elsif auth.uid() is null and session_user = 'postgres' then v_by := 'database session';
  else raise exception 'Not allowed to record check-ins' using errcode = '42501'; end if;

  if p_entry is null or jsonb_typeof(p_entry) <> 'object' then raise exception 'Entry must be an object' using errcode = '22023'; end if;
  -- Unknown fields are refused, so an entry cannot smuggle in "verified", "check_in_date", "recorded_by" and so on.
  for k in select jsonb_object_keys(p_entry) loop
    if k <> all (array['agent','kind','source','relayed_by','reported_at','reported_status','completed','next_action','blocker','evidence_url','context','hold','hold_by','hold_reason','release_of','release_basis','second_channel','task_number','event_ref']) then
      raise exception 'Unknown field: %', k using errcode = '22023'; end if;
    if jsonb_typeof(p_entry->k) not in ('string','null') then raise exception 'Field % must be text', k using errcode = '22023'; end if;
    if length(p_entry->>k) > 500 then raise exception 'Field % is longer than 500 characters', k using errcode = '22023'; end if;
  end loop;

  v_agent := btrim(p_entry->>'agent'); v_kind := btrim(p_entry->>'kind'); v_source := btrim(p_entry->>'source');
  v_relay := nullif(btrim(p_entry->>'relayed_by'),''); v_status := nullif(btrim(p_entry->>'reported_status'),'');
  v_ref := nullif(btrim(p_entry->>'event_ref'),''); v_ctx := nullif(btrim(p_entry->>'context'),''); v_hold := nullif(btrim(p_entry->>'hold'),'');
  v_test := v_agent = 'test-agent';
  if v_agent is null or v_agent not in ('nikao','claude','chatgpt','test-agent') then raise exception 'Unknown agent' using errcode = '22023'; end if;
  if v_kind is null or v_kind not in ('daily','started','checkpoint','blocked','completed','critical','hold') then raise exception 'Unknown check-in kind' using errcode = '22023'; end if;
  if v_source is null or v_source not in ('relayed','direct') then raise exception 'Source must be relayed or direct' using errcode = '22023'; end if;
  if v_source = 'relayed' and v_relay is null then raise exception 'A relayed entry must say who relayed it' using errcode = '22023'; end if;
  if v_source = 'relayed' and lower(v_relay) = v_agent then raise exception 'An agent cannot relay itself' using errcode = '22023'; end if;
  if v_source = 'direct' and v_relay is not null then raise exception 'A direct entry cannot name a relay' using errcode = '22023'; end if;
  if v_status is null then raise exception 'Reported status is required' using errcode = '22023'; end if;
  if v_ctx is not null and v_ctx not in ('GREEN','AMBER','RED','UNKNOWN') then raise exception 'Unknown CONTEXT state' using errcode = '22023'; end if;
  if (v_kind = 'hold') <> (v_hold is not null) then raise exception 'SELAH HOLD is recorded only as its own hold entry' using errcode = '22023'; end if;
  if v_hold is not null and (v_hold not in ('on','off') or nullif(btrim(p_entry->>'hold_by'),'') is null or nullif(btrim(p_entry->>'hold_reason'),'') is null) then
    raise exception 'SELAH HOLD needs on or off, who, and why' using errcode = '22023'; end if;
  -- DIMS-POL-0003 section 9: release needs Dominion1st's authorization or completed second-channel verification, with evidence, for one named HOLD.
  if v_hold = 'off' then
    if coalesce(btrim(p_entry->>'release_basis'),'') not in ('dominion1st_authorization','second_channel_verification') then raise exception 'A HOLD release must state its authorized basis' using errcode = '22023'; end if;
    if nullif(btrim(p_entry->>'evidence_url'),'') is null then raise exception 'A HOLD release needs an evidence link' using errcode = '22023'; end if;
    if not exists (select 1 from public.notifications h where h.dedupe_key = btrim(p_entry->>'release_of') and h.event_type = 'agent_check_in' and h.metadata->>'agent' = v_agent and h.metadata->>'hold' = 'on') then
      raise exception 'A HOLD release must name an existing HOLD on this agent' using errcode = '22023'; end if;
  elsif nullif(btrim(p_entry->>'release_of'),'') is not null or nullif(btrim(p_entry->>'release_basis'),'') is not null then raise exception 'Release details belong only on a HOLD release' using errcode = '22023'; end if;
  if v_kind = 'blocked' and nullif(btrim(p_entry->>'blocker'),'') is null then raise exception 'A blocked entry must name the blocker' using errcode = '22023'; end if;
  if nullif(btrim(p_entry->>'evidence_url'),'') is not null and p_entry->>'evidence_url' !~ '^https://' then raise exception 'Evidence must be an https link' using errcode = '22023'; end if;
  if v_kind = 'daily' then v_ref := null;
  elsif v_ref is null or v_ref !~ '^[A-Za-z0-9._-]{1,64}$' then raise exception 'Event reference missing or malformed' using errcode = '22023'; end if;
  if nullif(btrim(p_entry->>'reported_at'),'') is not null then
    v_reported := (p_entry->>'reported_at')::timestamptz;
    if v_reported > now() + interval '5 minutes' then raise exception 'Reported time is in the future' using errcode = '22023'; end if;
  end if;
  if nullif(btrim(p_entry->>'task_number'),'') is not null then
    select * into v_task from public.tasks where task_number = btrim(p_entry->>'task_number');
    if not found then raise exception 'No such TETELESTAI task' using errcode = '22023'; end if;
  elsif v_kind in ('started','checkpoint','blocked','completed') then raise exception 'This kind of entry needs a TETELESTAI task' using errcode = '22023'; end if;

  -- The Eastern date and the recorded time come from the database clock, never from the entry.
  v_date := to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD');
  v_key := case when v_test then 'TEST:' else '' end || 'agent_check_in:' || v_agent || ':' || v_date || ':' || v_kind || case when v_kind = 'daily' then '' else ':' || v_ref end;
  v_receipt := gen_random_uuid()::text;
  v_id := dims_internal.enqueue_notification(
    case when v_task.id is null then 'system' else 'task' end, v_task.id, v_task.project_id, v_task.id, 'agent_check_in',
    case when v_test then 'TEST ONLY · ' else '' end || v_agent || ' check-in: ' || v_kind, v_status,
    case v_kind when 'critical' then 'critical' when 'blocked' then 'warning' else 'info' end, v_key,
    jsonb_strip_nulls((p_entry - 'task_number') || jsonb_build_object('agent', v_agent, 'kind', v_kind, 'source', v_source, 'relayed_by', v_relay, 'reported_status', v_status,
      'event_ref', v_ref, 'context', v_ctx, 'hold', v_hold, 'check_in_date', v_date, 'verification_status', 'not_verified', 'recorded_by', v_by, 'receipt', v_receipt)
      || case when v_test then '{"test":true}'::jsonb else '{}'::jsonb end));
  select * into v_row from public.notifications where id = v_id;
  -- First entry wins. A repeat changes nothing and says so.
  return jsonb_build_object('id', v_id, 'recorded', v_row.metadata->>'receipt' = v_receipt, 'duplicate', v_row.metadata->>'receipt' <> v_receipt, 'dedupe_key', v_key, 'recorded_at', v_row.created_at);
end $fn$;
revoke all on function public.kubernesis_record_check_in(jsonb) from public, anon;
grant execute on function public.kubernesis_record_check_in(jsonb) to authenticated;

-- Tells the page whether recording exists, whether this account may record, and the first day a check-in is due:
-- the day after installation, fixed at install time, so nobody is shown as Missed for a day they could not check in.
do $do$ begin
  execute format($f$create function public.kubernesis_check_in_status() returns jsonb language sql stable security definer set search_path to 'pg_temp' as $b$
    select jsonb_build_object('operational_from', %L, 'can_record', public.med_is_admin()) $b$ $f$, to_char((now() at time zone 'America/New_York')::date + 1, 'YYYY-MM-DD'));
end $do$;
revoke all on function public.kubernesis_check_in_status() from public, anon;
grant execute on function public.kubernesis_check_in_status() to authenticated;

-- Today any signed-in account may update any notification. This keeps check-ins readable and dismissible but not editable or forgeable.
create function dims_internal.guard_check_in() returns trigger language plpgsql set search_path to 'pg_temp' as $fn$
begin
  -- Deleting a task or project clears its link here through the existing foreign key. That must keep working.
  if pg_trigger_depth() > 1 and (to_jsonb(new) - 'task_id' - 'project_id') = (to_jsonb(old) - 'task_id' - 'project_id') then return new; end if;
  if (old.event_type = 'agent_check_in' or new.event_type = 'agent_check_in')
     and (to_jsonb(new) - 'status' - 'read_at' - 'dismissed_at') is distinct from (to_jsonb(old) - 'status' - 'read_at' - 'dismissed_at') then
    raise exception 'Check-in records cannot be edited. Record a new entry instead.' using errcode = '42501';
  end if;
  return new;
end $fn$;
create trigger trg_guard_check_in before update on public.notifications for each row execute function dims_internal.guard_check_in();
commit;

-- Rollback (recorded check-ins stay in place):
--   drop trigger trg_guard_check_in on public.notifications;
--   drop function dims_internal.guard_check_in();
--   drop function public.kubernesis_check_in_status();
--   drop function public.kubernesis_record_check_in(jsonb);
