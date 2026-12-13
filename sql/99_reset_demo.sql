-- 99_reset_demo.sql — restore the demo to its exact starting state.
-- Truncates cases + messages ONLY. Keeps companies, workers, profiles,
-- auth.users. Idempotent. Re-run 05_seed.sql immediately after.
-- Run: (a) after the acceptance test suite, (b) 30 min before the pitch.
-- No case may be closed between the final reset and the pitch — the 4.7-day
-- KPI has a one-row denominator.

truncate table messages, cases cascade;

-- Then: sql/05_seed.sql
--
-- If a throwaway test row slipped in (e.g. the anon submit_report smoke test),
-- this also removes it:
-- delete from cases where description_original = 'probe';