-- TASK-0372 · Nikao's own daily check-in · PROPOSED, NOT APPLIED to any DIMS database.
-- Applying it adds a permission, so it needs Dominion1st's own approval, by name.
-- Adds one function. Changes no existing function, table, row, policy or trigger: kubernesis_record_check_in stays exactly as installed.
-- The caller cannot choose the agent, kind, source, date, event or HOLD: they are fixed here, so this path can only ever write
-- one Nikao daily entry per Eastern day, December 31, 2026 through January 6, 2027.
-- LIMIT: a service-role key proves a trusted server connection, not which agent is holding it. Entries stay "not verified".
begin;
create function public.kubernesis_record_nikao_daily(p_entry jsonb)
returns jsonb language plpgsql security definer set search_path to 'public', 'dims_internal', 'pg_temp'
as $fn$
declare
  k text; v_status text; v_ctx text; v_date text; v_key text; v_receipt text; v_id uuid; v_row public.notifications%rowtype;
begin
  -- The role the connection actually switched to, which the caller cannot set through the API. A signed-in user is refused.
  if auth.uid() is not null or coalesce(current_setting('role', true), '') <> 'service_role' then
    raise exception 'Not allowed to record this check-in' using errcode = '42501'; end if;
  v_date := to_char(now() at time zone 'America/New_York', 'YYYY-MM-DD');
  if v_date < '2026-12-31' then raise exception 'This check-in path starts on December 31, 2026' using errcode = '42501'; end if;
  if v_date > '2027-01-06' then raise exception 'This check-in path ended on January 6, 2027' using errcode = '42501'; end if;
  if p_entry is null or jsonb_typeof(p_entry) <> 'object' then raise exception 'Entry must be an object' using errcode = '22023'; end if;
  for k in select jsonb_object_keys(p_entry) loop
    if k <> all (array['reported_status','completed','next_action','blocker','evidence_url','context']) then raise exception 'Unknown field: %', k using errcode = '22023'; end if;
    if jsonb_typeof(p_entry->k) not in ('string','null') then raise exception 'Field % must be text', k using errcode = '22023'; end if;
    if length(p_entry->>k) > 500 then raise exception 'Field % is longer than 500 characters', k using errcode = '22023'; end if;
  end loop;
  v_status := nullif(btrim(p_entry->>'reported_status'),''); v_ctx := nullif(btrim(p_entry->>'context'),'');
  if v_status is null then raise exception 'Reported status is required' using errcode = '22023'; end if;
  if v_ctx is not null and v_ctx not in ('GREEN','AMBER','RED','UNKNOWN') then raise exception 'Unknown CONTEXT state' using errcode = '22023'; end if;
  if nullif(btrim(p_entry->>'evidence_url'),'') is not null and p_entry->>'evidence_url' !~ '^https://' then raise exception 'Evidence must be an https link' using errcode = '22023'; end if;
  -- Same key as the main recorder, so the two paths can never produce two Nikao dailies for one day.
  v_key := 'agent_check_in:nikao:' || v_date || ':daily'; v_receipt := gen_random_uuid()::text;
  v_id := dims_internal.enqueue_notification('system', null, null, null, 'agent_check_in', 'nikao check-in: daily', v_status, 'info', v_key,
    jsonb_strip_nulls(p_entry || jsonb_build_object('agent','nikao','kind','daily','source','direct','reported_status',v_status,'context',v_ctx,
      'check_in_date',v_date,'verification_status','not_verified','recorded_by','shared service role, Nikao daily path (identity not verified)','receipt',v_receipt)));
  select * into v_row from public.notifications where id = v_id;
  return jsonb_build_object('id', v_id, 'recorded', v_row.metadata->>'receipt' = v_receipt, 'duplicate', v_row.metadata->>'receipt' <> v_receipt, 'dedupe_key', v_key, 'recorded_at', v_row.created_at);
end $fn$;
revoke all on function public.kubernesis_record_nikao_daily(jsonb) from public, anon, authenticated;
grant execute on function public.kubernesis_record_nikao_daily(jsonb) to service_role;
commit;
-- Rollback (recorded check-ins stay in place):
--   drop function public.kubernesis_record_nikao_daily(jsonb);
