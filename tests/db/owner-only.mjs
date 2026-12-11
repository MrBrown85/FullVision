/*
 * Functions with no fixed search_path, and why each must stay owner-only
 * (tests/db/run.mjs, "owner only"; docs/decisions/2026-12-10-security-advisor-accepted.md).
 *
 * Supabase's security advisor flags a function whose search_path is not fixed
 * (lint 0011): a caller who sets their own search_path could make an unqualified
 * name in it mean something else. These eight carry no fixed search_path by
 * decision, so no role but their owner may run them. The test reads every
 * function in public, fv_private and student_submit from the rebuilt database:
 *
 *   - one with no fixed search_path that is not listed here fails (fix its
 *     search_path, or list it here with its reason);
 *   - one listed here that has a fixed search_path now, or is gone, fails (take
 *     it off);
 *   - one listed here that any role but its owner may run fails: PUBLIC, anon,
 *     authenticated, service_role, fv_student_submit, fv_teacher_cards or any
 *     other. The check runs after the edge-function logins get the grants the
 *     migrations give them (tests/db/login-grants.mjs).
 *
 * service_role is not allowed either: pg_cron runs the two nightly procedures
 * as their owner (postgres), and the quiz helpers are called only by each
 * other and by get_class_bundle, which runs as its owner (security definer),
 * so no caller needs a grant.
 *
 * Nov 27 2026 showed why the procedures stay as they are: 2026112701 gave them
 * a fixed search_path for the advisor, and both nightly jobs failed at their
 * first COMMIT every night until 2026120107 took it off again.
 *
 * Keyed by schema.name(arguments as pg_get_function_identity_arguments gives
 * them), so a new signature is looked at again.
 */
const QUIZ_HELPER =
  'A quiz helper get_class_bundle calls once an answer (2026120805). A SET clause would add a settings change to every call; every name in it is pg_catalog or written with its schema.';
const NIGHTLY =
  'A nightly procedure that commits after each class. PostgreSQL refuses COMMIT in a procedure with a SET clause ("invalid transaction termination"), so it cannot fix its search_path. Every name in it is written with its schema.';

export const NO_FIXED_SEARCH_PATH = {
  'public.grade_return_repair_nightly()': NIGHTLY,
  'public.photo_lifecycle_nightly()': NIGHTLY,
  'fv_private.quiz_spelled(p_text text, p_rules jsonb)': QUIZ_HELPER,
  'fv_private.quiz_short_waits(p_answer jsonb, p_key_answer jsonb, p_accepted jsonb, p_rules jsonb)': QUIZ_HELPER,
  'fv_private.quiz_on_paper(p double precision)': QUIZ_HELPER,
  'fv_private.quiz_number_unit(p_unit text)': QUIZ_HELPER,
  'fv_private.quiz_number_read(p_answer jsonb, p_body jsonb, OUT value double precision, OUT unit text)': QUIZ_HELPER,
  'fv_private.quiz_number_waits(p_answer jsonb, p_body jsonb, p_key_answer jsonb, p_tolerance numeric, p_accepted jsonb, p_rules jsonb)':
    QUIZ_HELPER,
};
