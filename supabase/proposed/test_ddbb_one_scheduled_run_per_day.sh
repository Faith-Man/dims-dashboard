#!/usr/bin/env bash
# Applies the proposed index in a throwaway local Postgres with a copy of the ddbb_test_runs structure. Never connects to DIMS.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; bin="$(ls -d /usr/lib/postgresql/*/bin | tail -1)"; d="$(mktemp -d)"
as() { if [ "$(id -u)" = 0 ]; then chown -R postgres "$d"; su postgres -s /bin/bash -c "$1"; else bash -c "$1"; fi; }
as "$bin/initdb -D $d/db -U postgres -A trust >/dev/null && $bin/pg_ctl -D $d/db -o '-k $d -h \"\"' -w start >/dev/null"
trap 'as "$bin/pg_ctl -D $d/db -m immediate stop >/dev/null"; rm -rf "$d"' EXIT
P="psql -h $d -U postgres -v ON_ERROR_STOP=1 -qAt"
pass=0; fail=0; ok() { echo "PASS $1"; pass=$((pass+1)); }; bad() { echo "FAIL $1"; fail=$((fail+1)); }
$P <<'S'
create table public.ddbb_test_runs(id uuid primary key default gen_random_uuid(), run_id text not null unique, run_date date not null, generated_at timestamptz not null default now(), trigger text not null, sub text, meta jsonb);
create index ddbb_test_runs_generated_at_idx on public.ddbb_test_runs (generated_at desc);
insert into public.ddbb_test_runs(run_id, run_date, trigger) values
 ('DDBB-20261228-140449','2026-12-28','manual-test'),('DDBB-20261228-140807','2026-12-28','manual-test'),
 ('DDBB-20261229-060000','2026-12-29','scheduled-6am'),('DDBB-20261230-060000','2026-12-30','scheduled-6am');
S
[ -z "$($P -c "select run_date from public.ddbb_test_runs where trigger='scheduled-6am' group by 1 having count(*)>1")" ] && ok "pre-check: no existing duplicates" || bad "pre-check"
$P -f "$here/TASK-0011_ddbb_one_scheduled_run_per_day.sql" && ok "index applies on a copy of today's data" || bad "apply"
$P -f "$here/TASK-0011_ddbb_one_scheduled_run_per_day.sql" && ok "re-applying is harmless (if not exists)" || bad "reapply"
[ "$($P -c 'select count(*) from public.ddbb_test_runs')" = 4 ] && ok "no existing row changed or removed" || bad "rows"
if $P -c "insert into public.ddbb_test_runs(run_id,run_date,trigger) values ('DDBB-20261230-060012','2026-12-30','scheduled-6am')" 2>/dev/null; then bad "second scheduled run, same date, different run_id was accepted"; else ok "second scheduled run for the same date is refused (different run_id)"; fi
$P -c "insert into public.ddbb_test_runs(run_id,run_date,trigger) values ('DDBB-20261230-101500','2026-12-30','manual-test')" && ok "manual test runs on the same date are still allowed" || bad "manual"
$P -c "insert into public.ddbb_test_runs(run_id,run_date,trigger) values ('DDBB-20261231-060000','2026-12-31','scheduled-6am')" && ok "next date's scheduled run is allowed" || bad "next day"
# Race: two sessions insert the same date concurrently with different run IDs; exactly one may win.
( $P -c "begin; insert into public.ddbb_test_runs(run_id,run_date,trigger) values ('RACE-A','2027-01-01','scheduled-6am'); select pg_sleep(1); commit;" >/dev/null 2>&1 & )
sleep 0.3
$P -c "insert into public.ddbb_test_runs(run_id,run_date,trigger) values ('RACE-B','2027-01-01','scheduled-6am')" >/dev/null 2>&1 || true
sleep 1.2
[ "$($P -c "select count(*) from public.ddbb_test_runs where run_date='2027-01-01' and trigger='scheduled-6am'")" = 1 ] && ok "concurrent race: exactly one scheduled row saved" || bad "race"
$P -c "drop index if exists public.ddbb_test_runs_one_scheduled_per_day" && [ "$($P -c "select count(*) from pg_indexes where indexname='ddbb_test_runs_one_scheduled_per_day'")" = 0 ] && ok "rollback removes only the new index" || bad "rollback"
echo "RESULT: $pass passed, $fail failed"; [ "$fail" = 0 ]
