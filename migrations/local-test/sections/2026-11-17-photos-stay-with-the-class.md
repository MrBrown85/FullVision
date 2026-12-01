# Photos stay with the class (2026111704, 2026-11-17)

One file, `../2026111704_photos_stay_with_class.sql`, applied to gradebook-prod on 2026-11-17 (pre-check: no rows; post-check: all ok), 17 KB. It adds `public.course_opened` (one row per class, `last_opened_at`, on delete cascade with the class, row security on, no grants) with a row for every class that exists, stamped with the apply's time; `note_course_opened(p_course_id, p_idempotency_key)` (idempotent, runs as its owner, `fv_owns_course`; another teacher's class, one in the trash or one that is gone answers false and changes nothing); and replaces `_photo_keep_class` whole, md5-checked before and after, so the nightly job deletes a class's photos only after 365 days without it being opened (Keep Photos Until no longer deletes). It changes no existing row. `photos_stay.py` runs on a database rebuilt from the repo (`scripts/db-rebuild.mjs --check`), which has the same function md5s as gradebook-prod:

```bash
DATABASE_URL=postgresql://postgres@127.0.0.1:54511/ph_base node scripts/db-rebuild.mjs --check   # an empty database
PGPORT=54511 PGDATABASE=ph_base python3 photos_stay.py                                            # every scenario
DATABASE_URL=postgresql://postgres@127.0.0.1:54511/postgres npm run test:db                     # the rule tests (the baseline has the file)
```

Scenarios (the script's docstring says what each checks): `stamp`, `year` (eight classes through `photo_lifecycle_nightly` as pg_cron calls it: opened 364 days ago kept, 366 gone; archived 366 gone, archived 10 kept; in the trash skipped; no stamp and made today kept, made 400 days ago gone; a Keep Photos Until day passed yesterday kept; what goes, what is queued and logged, what stays; a second night), `without` (the same classes without the file: the two checks that must differ do), `oldapp` (`set_course_send_work` with `keep_photos_until` accepted and answered as before, and it deletes nothing), `purge` (`fv_retention_cleanup`: the class, its stamp and its pages go), `race` (the nightly step and an open on connections of their own, both orders, three rounds), `apply` (fourteen guards, each named by the pre-check; only the header's changes; no existing row; every class stamped with one time; the header's md5s; pre-check, post-check, a second run, lock timeout, size), `undo` (PART 1 alone puts the old step back and stamps still land; the full undo leaves the catalog and every row as before; a changed function stops it; a second run; the file applies again).

Result on 2026-11-17, PostgreSQL 17.12 (Postgres.app), from an empty database: **122 of 122**. `npm run test:db` with the file loaded: every rule test passed (349 functions, 81 tables with an owner, `course_opened` among them); without it, as before (348 functions).

The pre-check (`photos-stay-live-precheck.sql`, catalog facts only, returns only the rows that differ) was run read-only on gradebook-prod on Nov 17 and returned no rows; after the apply the post-check said ok on every row.

Since the apply, `migrations/baseline/` has the file, so a rebuilt database is the database after it: `photos_stay.py` takes each scenario's copy back to before the file with the full undo (proven by `undo` to leave the catalog exactly as before) and goes on from there.

**The undo's levers (review of PR 1514).** PART 0, added after the review, deletes nothing: it stamps every class as opened now, so the year rule takes nothing for 365 days and Keep Photos Until stays off. It is the first lever. PART 1 puts the old nightly step back, which brings Keep Photos Until's deleting back on the setting each class still holds (End of Year: the night after June 30; End of Term: the night after the term the class is in ends), so it deletes photos. Scenario `levers` proves both: after PART 0 the nightly job deletes nothing, a class unopened for 366 days and one whose End of Term ends today included; after PART 1 the End of Term class, opened today, loses its photos the night after its term ends.

Result after the review (2026-11-17, PostgreSQL 17.12, a database rebuilt from the refreshed baseline): **133 of 133**, `levers` included. `npm run test:db` on the same baseline: every rule test passed, `course_opened` now one of live's own tables.

Not verified here: pg_cron itself, the Storage service and the removal worker (the queue rows are checked, not the files), gradebook-prod itself.
