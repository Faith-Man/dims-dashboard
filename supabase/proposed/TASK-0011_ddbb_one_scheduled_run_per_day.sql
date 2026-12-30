-- TASK-0011 PROPOSED, NOT APPLIED (3N1 msgs 44/45, 2026-12-30). Additive only; changes no existing row.
-- Makes "one scheduled 6:00 AM run per New York date" a database rule, so two racing calls with different
-- run IDs cannot both save. The server already treats the duplicate refusal (HTTP 409) as "today is done".
-- run_date is already the New York date (the server computes it in America/New_York).
-- Pre-check (read-only), must return no rows before applying:
--   select run_date, count(*) from public.ddbb_test_runs where trigger = 'scheduled-6am' group by 1 having count(*) > 1;
create unique index if not exists ddbb_test_runs_one_scheduled_per_day
  on public.ddbb_test_runs (run_date)
  where trigger = 'scheduled-6am';
-- Rollback: drop index if exists public.ddbb_test_runs_one_scheduled_per_day;
