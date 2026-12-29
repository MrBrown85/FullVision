-- PostgreSQL lets everyone run a new function until it is told not to, so this comes after the last of them: in
-- student_submit each login runs what it was granted, and nothing else.
revoke all on all functions in schema student_submit from public;
