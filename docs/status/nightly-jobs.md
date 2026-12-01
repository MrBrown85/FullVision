# The Nightly Database Jobs

Two pg_cron jobs clean up each night: `fv_photo_lifecycle_daily` (`photo_lifecycle_nightly`: expired sends and files, Keep Photos Until, stray files) and `fv_grade_return_repair_daily` (`grade_return_repair_nightly`: returned grades). Not behind a flag. The 10-minute file removal worker (`fv_photo_removal`) is a third job and kept running throughout.

- **What broke:** both jobs failed every night from Nov 27 to Dec 1 2026. `2026112701_support_report_limit.sql` gave the two procedures a `SET search_path` clause for Supabase's advisor, and PostgreSQL refuses `COMMIT` inside a routine with a `SET` clause. Each job failed at its first `COMMIT`. The last good runs were Nov 26.
- **The fix:** `2026120107_nightly_jobs_commit.sql` (#2155) takes the clause off both. Applied to live on Dec 1 2026 at 17:24 UTC. Nothing had piled up: every pre-flight count was 0. The advisor's lint 0011 lists the two procedures again; a procedure that commits per class cannot carry the clause.
- **Proof:** `migrations/local-test/nightly_jobs.py` runs every `fv_*` job's exact command the way pg_cron does, top level and autocommit. The earlier migration was only rehearsed on the catalog, so nothing had called the procedures this way.
- **Not checked:** the first scheduled run after the fix (`cron.job_run_details` the next morning) is not recorded here.
