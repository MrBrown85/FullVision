# Phone report last day in BC's day (2026112412, 2026-11-24)

One file, `../2026112412_phone_report_expiry_bc_day.sql`, **applied Nov 24 2026**. `public.create_phone_report` and `public.update_phone_report` refused a last day before `current_date`, which is UTC on live, so from 5 p.m. to midnight BC time a teacher could not set today as a link's last day. Each now compares with `(now() at time zone public._fv_timezone(<the class's course.timezone>))::date`, as `student_submit.report` and `student_submit.open` already do. The same file also moves a link's card codes to the end of the last day in BC (07:00 UTC the next day, not midnight in the session's zone, 5 p.m. BC): one more edit in `update_phone_report` and one in `student_submit.issue_slips`, the only two functions that set `student_access_code.expires_at` from a report's `expires_on`. In all, exact in-place edits (found once each, md5 checked) in three functions, and one grant: both functions are security invoker, so the teacher runs them, and `public._fv_timezone` was `service_role` only ("permission denied for function _fv_timezone"); the file grants it to `authenticated` (pure, reads no table, md5 unchanged, `anon` still refused). It needs 2026112411 applied. No row is read or written. Files: `phone-report-expiry-live-fingerprints.sql` (no rows means a match), `-live-precheck.sql` (no rows), `-live-postcheck.sql` (all ok), `-undo.sql`, harness `phone_report_expiry.py`.

```bash
export PGPORT=54931 PYTHONDONTWRITEBYTECODE=1
# the templates must be a rebuild of the repo with 2026112411 applied on top (as live is)
PGDATABASE=ol_icu python3 phone_report_expiry.py fingerprints   # once, on a template that does not have this file
PGDATABASE=ol_icu python3 phone_report_expiry.py
PGDATABASE=ol_c python3 phone_report_expiry.py
```

Scenarios: `clock` (a copy of each function on a clock the test sets: before the file at 00:30 UTC Nov 25 Nov 24 is refused, the fault; after, Nov 24 is accepted and Nov 23 refused, at 07:30 UTC Nov 24 is refused; the second before and after BC midnight, summer, a Toronto class, blank and unknown zones, another teacher; then the real functions on the real clock in four session time zones), `apply` and `undo`. 111 checks pass on ICU en-US and on C, including the card's end at 07:00 UTC the next day in four session time zones.
