#!/usr/bin/env bash
# Runs the proposed SQL in a throwaway local Postgres with a synthetic copy of the DIMS structure. Never connects to DIMS.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; bin="$(ls -d /usr/lib/postgresql/*/bin | tail -1)"; d="$(mktemp -d)"
as() { if [ "$(id -u)" = 0 ]; then chown -R postgres "$d"; su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
as "$bin/initdb -D $d/db -U postgres -A trust >/dev/null && $bin/pg_ctl -D $d/db -o '-k $d -h \"\"' -w start >/dev/null"
trap 'as "$bin/pg_ctl -D $d/db -m immediate stop >/dev/null"; rm -rf "$d"' EXIT
P="psql -h $d -U postgres -v ON_ERROR_STOP=1 -qAt"
$P <<'S'
create role anon; create role authenticated; create role authenticator login; create role service_role bypassrls; grant anon, authenticated, service_role to authenticator; alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create schema auth; create schema dims_internal; grant usage on schema auth to anon, authenticated, service_role;
create table auth.users(id uuid primary key, raw_app_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
create function public.med_is_admin() returns boolean language sql stable security definer set search_path to 'pg_catalog','auth' as $$ select exists(select 1 from auth.users u where u.id=auth.uid() and coalesce(u.raw_app_meta_data->>'dims_role','')='administrator') $$;
create table public.projects(id uuid primary key default gen_random_uuid());
create table public.tasks(id uuid primary key default gen_random_uuid(), project_id uuid references public.projects, task_number text unique, title text, status text, verification_status text);
create table public.notifications(id uuid primary key default gen_random_uuid(), entity_type text not null default 'system' check (entity_type = any(array['system','project','task'])), entity_id uuid, project_id uuid references public.projects on delete set null, task_id uuid references public.tasks on delete set null, event_type text not null, title text not null, message text, severity text not null default 'info' check (severity = any(array['info','success','warning','critical'])), status text not null default 'unread' check (status = any(array['unread','read','dismissed'])), dedupe_key text unique, metadata jsonb not null default '{}', created_at timestamptz not null default now(), read_at timestamptz, dismissed_at timestamptz);
create table public.notification_outbox(id uuid primary key default gen_random_uuid(), notification_id uuid not null references public.notifications on delete cascade, channel text not null default 'in_app' check (channel = any(array['in_app','email','webhook'])), destination text, status text not null default 'pending', payload jsonb not null default '{}', dedupe_key text unique, created_at timestamptz not null default now());
alter table public.notifications enable row level security; alter table public.notification_outbox enable row level security;
create policy notifications_authenticated_select on public.notifications for select to authenticated using (true);
create policy notifications_authenticated_update on public.notifications for update to authenticated using (true) with check (status = any(array['unread','read','dismissed']));
grant select, insert, update, delete on public.notifications to authenticated;
CREATE FUNCTION dims_internal.enqueue_notification(p_entity_type text, p_entity_id uuid, p_project_id uuid, p_task_id uuid, p_event_type text, p_title text, p_message text, p_severity text, p_dedupe_key text, p_metadata jsonb DEFAULT '{}'::jsonb) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','dims_internal','pg_temp' AS $f$
declare v_notification_id uuid; begin
  insert into public.notifications (entity_type, entity_id, project_id, task_id, event_type, title, message, severity, dedupe_key, metadata) values (p_entity_type, p_entity_id, p_project_id, p_task_id, p_event_type, p_title, p_message, coalesce(p_severity,'info'), p_dedupe_key, coalesce(p_metadata,'{}'::jsonb)) on conflict (dedupe_key) do nothing returning id into v_notification_id;
  if v_notification_id is null then select id into v_notification_id from public.notifications where dedupe_key = p_dedupe_key;
  else insert into public.notification_outbox (notification_id, channel, status, payload, dedupe_key) values (v_notification_id,'in_app','sent',jsonb_build_object('notification_id',v_notification_id,'event_type',p_event_type,'title',p_title,'message',p_message,'severity',coalesce(p_severity,'info')),p_dedupe_key||':in_app') on conflict (dedupe_key) do nothing; end if;
  return v_notification_id; end $f$;
revoke all on function dims_internal.enqueue_notification(text,uuid,uuid,uuid,text,text,text,text,text,jsonb) from public;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a','{"dims_role":"administrator"}'),('00000000-0000-0000-0000-00000000000b','{}');
insert into public.tasks(task_number,title,status,verification_status) values ('TEST-0001','Synthetic','in_progress','not_submitted');
insert into public.notifications(event_type,title,dedupe_key) values ('task_overdue','Synthetic other notice','other');
S
$P -f "$here/TASK-0372_check_in_recording.sql"
n=0; ok() { n=$((n+1)); if [ "$2" = "$3" ]; then echo "ok $n - $1"; else echo "not ok $n - $1 (got: $2)"; exit 1; fi; }
main() { $P -c "select md5(pg_get_functiondef('public.kubernesis_record_check_in(jsonb)'::regprocedure)||coalesce(proacl::text,'')) from pg_proc where oid='public.kubernesis_record_check_in(jsonb)'::regprocedure"; }
A="psql -h $d -U authenticator -d postgres -qAt"
as_user() { $A -c "set role $1" -c "select set_config('request.jwt.claim.sub','$2',false)" -c "$3" 2>&1 | tail -n +2 | grep -v -E '^(LINE|CONTEXT|PL/|QUERY)' | tail -1; }
ADM=00000000-0000-0000-0000-00000000000a; USR=00000000-0000-0000-0000-00000000000b
O='{"agent":"nikao","kind":"daily","source":"direct","reported_status":"x"}'; E='{"reported_status":"Synthetic","completed":"c","next_action":"n","context":"GREEN"}'
new() { as_user "$1" "$2" "select kubernesis_record_nikao_daily('$3')${4:-}"; }
ok "FINDING CONFIRMED: today's recorder refuses a service-role connection" "$(as_user service_role '' "select kubernesis_record_check_in('$O')")" "ERROR:  Not allowed to record check-ins"
m="$(main)"; $P -f "$here/TASK-0372_nikao_daily_check_in.sql"
ok "the installed recorder is unchanged, text and permissions" "$(main)" "$m"
ok "and still refuses a service-role connection" "$(as_user service_role '' "select kubernesis_record_check_in('$O')")" "ERROR:  Not allowed to record check-ins"
D="ERROR:  permission denied for function kubernesis_record_nikao_daily"
ok "anonymous cannot use the new path" "$(new anon '' "$E")" "$D"
ok "an ordinary account cannot" "$(new authenticated $USR "$E")" "$D"
ok "a signed-in administrator cannot (they have the main path)" "$(new authenticated $ADM "$E")" "$D"
ok "a service-role connection carrying a user is refused" "$(new service_role $USR "$E")" "ERROR:  Not allowed to record this check-in"
ok "a direct database session is refused here" "$($P -c "select kubernesis_record_nikao_daily('$E')" 2>&1 | sed -n 's/^ERROR:  //p')" "Not allowed to record this check-in"
for f in agent kind source relayed_by hold hold_by release_of release_basis task_number event_ref reported_at check_in_date verified recorded_by; do
  ok "caller cannot send $f" "$(new service_role '' "{\"$f\":\"claude\",\"reported_status\":\"x\"}")" "ERROR:  Unknown field: $f"; done
ok "status is required" "$(new service_role '' '{"completed":"c"}')" "ERROR:  Reported status is required"
ok "non-https evidence is refused" "$(new service_role '' '{"reported_status":"x","evidence_url":"http://a"}')" "ERROR:  Evidence must be an https link"
ok "unknown context is refused" "$(new service_role '' '{"reported_status":"x","context":"BLUE"}')" "ERROR:  Unknown CONTEXT state"
ok "over 500 characters is refused" "$(new service_role '' "{\"reported_status\":\"$(printf 'x%.0s' $(seq 501))\"}")" "ERROR:  Field reported_status is longer than 500 characters"
ok "every refusal wrote nothing" "$($P -c "select count(*) from notifications where event_type='agent_check_in'")" 0
for i in 1 2 3 4 5 6 7 8; do new service_role '' "$E" "->>'recorded'" > "$d.$i" & done; wait
ok "eight at once: exactly one recorded" "$(cat "$d".[1-8] | grep -c true)/$(cat "$d".[1-8] | grep -c false)" "1/7"; rm -f "$d".[1-8]
ok "it is Nikao, daily, direct, NOT verified, Eastern date, honest recorder" "$($P -c "select concat_ws('|',metadata->>'agent',metadata->>'kind',metadata->>'source',metadata->>'verification_status',(metadata->>'check_in_date')=to_char(now() at time zone 'America/New_York','YYYY-MM-DD'),metadata->>'recorded_by',metadata ? 'relayed_by') from notifications where event_type='agent_check_in'")" "nikao|daily|direct|not_verified|t|service role, Nikao daily path|f"
ok "the main recorder sees it as today's entry: no second Nikao daily" "$($P -c "select kubernesis_record_check_in('$O')->>'duplicate'")" true
ok "in-app only" "$($P -c "select count(*)||'/'||count(*) filter (where channel<>'in_app') from notification_outbox")" "1/0"
ok "a signed-in edit is refused" "$(as_user authenticated $USR "update notifications set message='z' where event_type='agent_check_in'")" "ERROR:  Check-in records cannot be edited. Record a new entry instead."
sed "s/> '2027-01-06'/> '2000-01-01'/; s/create function/create or replace function/" "$here/TASK-0372_nikao_daily_check_in.sql" > "$d/late.sql"; chmod 644 "$d/late.sql"; $P < "$d/late.sql"
ok "after the end date it refuses" "$(new service_role '' "$E")" "ERROR:  This check-in path ended on January 6, 2027"
$P -c "drop function kubernesis_record_nikao_daily(jsonb)"
ok "rollback keeps the record and the main recorder" "$($P -c "select count(*) from notifications where event_type='agent_check_in'")$(main)" "1$m"
echo "ALL $n PASSED"
