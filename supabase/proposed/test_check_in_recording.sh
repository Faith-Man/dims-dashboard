#!/usr/bin/env bash
# Runs the proposed SQL in a throwaway local Postgres with a synthetic copy of the DIMS structure. Never connects to DIMS.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; bin="$(ls -d /usr/lib/postgresql/*/bin | tail -1)"; d="$(mktemp -d)"
as() { if [ "$(id -u)" = 0 ]; then chown -R postgres "$d"; su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
as "$bin/initdb -D $d/db -U postgres -A trust >/dev/null && $bin/pg_ctl -D $d/db -o '-k $d -h \"\"' -w start >/dev/null"
trap 'as "$bin/pg_ctl -D $d/db -m immediate stop >/dev/null"; rm -rf "$d"' EXIT
P="psql -h $d -U postgres -v ON_ERROR_STOP=1 -qAt"
$P <<'S'
create role anon; create role authenticated; create role authenticator login; grant anon, authenticated to authenticator;
create schema auth; create schema dims_internal; grant usage on schema auth to anon, authenticated;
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
before="$($P -c "select md5(string_agg(n::text,'' order by id)) from notifications n")"
$P -f "$here/TASK-0372_check_in_recording.sql"
n=0; ok() { n=$((n+1)); if [ "$2" = "$3" ]; then echo "ok $n - $1"; else echo "not ok $n - $1 (got: $2)"; exit 1; fi; }
ok "installing changes no existing row" "$($P -c "select md5(string_agg(n::text,'' order by id)) from notifications n")" "$before"
E1='{"agent":"test-agent","kind":"daily","source":"relayed","relayed_by":"Test Relay","reported_status":"Synthetic"}'
rec() { $P -c "select public.kubernesis_record_check_in('$1')->>'$2'"; }
bad() { $P -c "select public.kubernesis_record_check_in('$1')" 2>&1 | sed -n 's/^ERROR:  //p' | head -1; }
ok "first entry is recorded" "$(rec "$E1" recorded)" true
ok "repeat is refused as a duplicate" "$(rec "${E1/Synthetic/Changed}" duplicate)" true
ok "first entry wins; one row; entity system; event agent_check_in" "$($P -c "select count(*)||entity_type||event_type||(metadata->>'reported_status') from notifications where event_type='agent_check_in' group by entity_type,event_type,metadata")" "1systemagent_check_inSynthetic"
ok "relay, NOT verified, recorder and Eastern date are set by the database" "$($P -c "select (metadata->>'relayed_by')||'|'||(metadata->>'verification_status')||'|'||(metadata->>'recorded_by')||'|'||((metadata->>'check_in_date')=to_char(now() at time zone 'America/New_York','YYYY-MM-DD')) from notifications where event_type='agent_check_in'")" "Test Relay|not_verified|database session|true"
S1='{"agent":"test-agent","kind":"started","source":"relayed","relayed_by":"Test Relay","reported_status":"Started","task_number":"TEST-0001","event_ref":"r1"}'
ok "task event is recorded" "$(rec "$S1" recorded)" true
ok "task event uses entity task and links the task" "$($P -c "select entity_type||(n.task_id=t.id)||(entity_id=t.id) from notifications n, tasks t where metadata->>'kind'='started'")" "tasktruetrue"
ok "same event retried is a duplicate" "$(rec "$S1" duplicate)" true
ok "a new event reference is a new record" "$(rec "${S1/r1/r2}" recorded)" true
ok "task itself is untouched" "$($P -c "select status||verification_status from tasks")" "in_progressnot_submitted"
ok "claiming verified is refused" "$(bad "${E1/\"kind\"/\"verified\":\"yes\",\"kind\"}")" "Unknown field: verified"
ok "choosing your own date is refused" "$(bad "${E1/\"kind\"/\"check_in_date\":\"2026-01-01\",\"kind\"}")" "Unknown field: check_in_date"
ok "relay must be named" "$(bad '{"agent":"claude","kind":"daily","source":"relayed","reported_status":"x"}')" "A relayed entry must say who relayed it"
ok "self-relay is refused" "$(bad '{"agent":"nikao","kind":"daily","source":"relayed","relayed_by":"Nikao","reported_status":"x"}')" "An agent cannot relay itself"
ok "unknown agent is refused" "$(bad "${E1/test-agent/grok}")" "Unknown agent"
ok "started without a task is refused" "$(bad "${E1/daily/started\",\"event_ref\":\"z}")" "This kind of entry needs a TETELESTAI task"
ok "unknown task is refused" "$(bad "${S1/TEST-0001/TEST-9999}")" "No such TETELESTAI task"
ok "non-https evidence is refused" "$(bad "${E1/\"kind\"/\"evidence_url\":\"javascript:1\",\"kind\"}")" "Evidence must be an https link"
H1='{"agent":"test-agent","kind":"hold","hold":"on","hold_by":"Test Relay","hold_reason":"Synthetic","event_ref":"h1","source":"relayed","relayed_by":"Test Relay","reported_status":"HOLD"}'
ok "hold without who and why is refused" "$(bad "${H1/\"hold_by\":\"Test Relay\",/}")" "SELAH HOLD needs on or off, who, and why"
ok "hold hidden inside another kind is refused" "$(bad "${E1/\"kind\"/\"hold\":\"off\",\"kind\"}")" "SELAH HOLD is recorded only as its own hold entry"
ok "hold is recorded" "$(rec "$H1" recorded)" true
HK="$($P -c "select dedupe_key from notifications where metadata->>'hold'='on'")"
R0="${H1/\"on\"/\"off\"}"; R0="${R0/h1/h2}"; R1="${R0/\"agent\"/\"release_basis\":\"dominion1st_authorization\",\"agent\"}"; R2="${R1/\"agent\"/\"evidence_url\":\"https://example.com/e\",\"agent\"}"
ok "bare hold:off is refused (ChatGPT finding 1)" "$(bad "$R0")" "A HOLD release must state its authorized basis"
ok "release without evidence is refused" "$(bad "$R1")" "A HOLD release needs an evidence link"
ok "release that names no real hold is refused" "$(bad "$R2")" "A HOLD release must name an existing HOLD on this agent"
ok "complete release is recorded, stamped with who recorded it" "$(rec "${R2/\"agent\"/\"release_of\":\"$HK\",\"agent\"}" recorded)$($P -c "select metadata->>'recorded_by' from notifications where metadata->>'hold'='off'")" "truedatabase session"
A="psql -h $d -U authenticator -d postgres -qAt"
as_user() { $A -c "set role $1" -c "select set_config('request.jwt.claim.sub','$2',false)" -c "$3" 2>&1 | tail -n +2 | grep -v -E '^(LINE|CONTEXT|PL/|QUERY)' | tail -1; }
ADM=00000000-0000-0000-0000-00000000000a; USR=00000000-0000-0000-0000-00000000000b; D1="${E1/test-agent/claude}"
ok "anonymous cannot record" "$(as_user anon '' "select kubernesis_record_check_in('$D1')")" "ERROR:  permission denied for function kubernesis_record_check_in"
ok "ordinary account cannot record" "$(as_user authenticated $USR "select kubernesis_record_check_in('$D1')")" "ERROR:  Not allowed to record check-ins"
ok "signed-in role with no user cannot record" "$(as_user authenticated '' "select kubernesis_record_check_in('$D1')")" "ERROR:  Not allowed to record check-ins"
ok "administrator can record" "$(as_user authenticated $ADM "select kubernesis_record_check_in('$D1')->>'recorded'")" true
ok "administrator is stamped as recorder" "$($P -c "select metadata->>'recorded_by' from notifications where metadata->>'agent'='claude'")" "administrator session $ADM"
ST="select (kubernesis_check_in_status()->>'can_record')||'|'||((kubernesis_check_in_status()->>'operational_from')::date - (now() at time zone 'America/New_York')::date)"
ok "status: administrator may record, first due day is tomorrow" "$(as_user authenticated $ADM "$ST")" "true|1"
ok "status: ordinary account may not record" "$(as_user authenticated $USR "$ST")" "false|1"
ok "status: anonymous is refused" "$(as_user anon '' "$ST")" "ERROR:  permission denied for function kubernesis_check_in_status"
G="ERROR:  Check-in records cannot be edited. Record a new entry instead."
ok "signed-in edit of a check-in is refused" "$(as_user authenticated $USR "update notifications set metadata=metadata||'{\"source\":\"direct\"}' where event_type='agent_check_in'")" "$G"
ok "turning another notice into a check-in is refused" "$(as_user authenticated $USR "update notifications set event_type='agent_check_in' where dedupe_key='other'")" "$G"
ok "marking a check-in read still works" "$(as_user authenticated $USR "with u as (update notifications set status='read',read_at=now() where event_type='agent_check_in' returning 1) select count(*)>0 from u")" t
ok "other notices can still be updated" "$(as_user authenticated $USR "with u as (update notifications set status='read' where dedupe_key='other' returning 1) select count(*) from u")" 1
C="${S1/r1/race}"; for i in 1 2 3 4 5 6 7 8; do $P -c "select kubernesis_record_check_in('$C')->>'recorded'" > "$d.$i" & done; wait
ok "eight at once: exactly one recorded" "$(cat "$d".[1-8] | grep -c true)/$(cat "$d".[1-8] | grep -c false)" "1/7"; rm -f "$d".[1-8]
ok "every delivery row is in-app; none email or webhook" "$($P -c "select count(*) filter (where channel<>'in_app')||'/'||(count(*)=(select count(*) from notifications where event_type='agent_check_in')) from notification_outbox")" "0/true"
$P -c "copy (select json_agg(json_build_object('event_type',event_type,'dedupe_key',dedupe_key,'metadata',metadata,'created_at',created_at,'task',(select json_build_object('task_number',t.task_number,'title',t.title,'verification_status',t.verification_status) from tasks t where t.id=n.task_id))) from notifications n where event_type='agent_check_in') to stdout" | sed 's/\\\\/\\/g' > "${CHECK_IN_ROWS_OUT:-/dev/null}"
ok "a signed-in account cannot clear a task link" "$(as_user authenticated $USR "update notifications set task_id=null where event_type='agent_check_in'")" "$G"
ok "deleting a task still works and keeps its check-ins" "$($P -c "with x as (delete from tasks returning 1) select count(*) from x" -c "select count(*)>0 and bool_and(task_id is null) from notifications where metadata->>'kind'='started'" | tr '\n' ' ')" "1 t "
$P -c "drop trigger trg_guard_check_in on notifications" -c "drop function dims_internal.guard_check_in()" -c "drop function kubernesis_check_in_status()" -c "drop function kubernesis_record_check_in(jsonb)"
ok "rollback runs and keeps the records" "$($P -c "select count(*)>0 from notifications where event_type='agent_check_in'")" t
echo "ALL $n PASSED"
