# The Edge Function's Login May Run the Four Write Your Work Functions (2026121002, 2026-12-10)

`../2026121002_student_submit_writing_revision_grants.sql` grants EXECUTE on `student_submit.revision_start` (eight arguments), `writing`, `writing_save` and `writing_start` to the login `fv_student_submit`, where it exists. 2026112702 had granted them to `service_role` only, so students handing in a revision or typed work were refused with "permission denied for function" from about Nov 30.

No harness scenario: the file changes grants only (no function, table or row), and the baseline holds no `fv_` login, so a rebuilt database shows no change. The file is a no-op where the login does not exist.

Guard: `tests/edge-function-grants.test.js` reads every `student_submit.<name>(` an edge function calls and fails when a current signature (from the baseline) is not granted to that function's login in the migrations. With this file left out it reports exactly the four functions above.

Applied on live on 2026-12-10, about 15:30 UTC, through Supabase's migration tool as `student_submit_writing_revision_grants`, on Colin's OK, with the four statements the file holds.
