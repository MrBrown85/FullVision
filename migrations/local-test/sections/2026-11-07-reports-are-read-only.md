# Reports are read-only (2026-11-07)

`20261107_no_report_reply.sql` was tested on `gradebook-prod` inside a
transaction that always rolls back (it ends by raising an error): the four
teacher functions, `student_submit.check` and `student_submit.submit` were
replaced, the reply questionnaire and template deleted, the column dropped
and both kind checks rebuilt. `_phone_report_json` came back without
`reply_questionnaire_id` or `replied_at`, no function still named the
column, a `report_reply` template insert failed the check, and an unknown
token to `submit` still returned `expired`. A read afterwards showed nothing
had changed. `phone_reports.py` and `questionnaires.py` were written for the
Oct 25 migrations and expected the reply. Since 2026-11-10 they read which
database they are given: with this migration loaded (as live has it)
`phone_reports.py` checks the reply is gone (35 checks; 37 where it still
exists) and `questionnaires.py` counts 17 templates, not 18 (42 either way).
See "S3-M1" below for why the harness now loads this file.
