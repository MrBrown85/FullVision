/*
 * Every save function checks ownership: the lists for that test in
 * tests/db/run.mjs.
 *
 * A SECURITY DEFINER function runs as its owner, so row security does not
 * apply inside it: the function itself must check that the caller owns each
 * row it touches. Every one a signed-in teacher may run (read from the
 * catalog, never from a list here) must do one of these, or be on ALLOWED:
 *
 *   - call one of HELPERS, each of which compares the row's teacher with
 *     auth.uid(); or
 *   - scope its rows by the caller: `teacher_id = auth.uid()` (or a variable
 *     set from auth.uid()), or insert the caller's id as teacher_id.
 *
 * A new function fails the run until it does one of those or is added to
 * ALLOWED with its reason. A listed function that is gone, no longer runs as
 * its owner, or now checks ownership after all also fails, so the list stays
 * short.
 *
 * This reads the function's text, so it shows a check is there, not that it
 * guards the right row. SAMPLE, and the call of every function with teacher
 * B's ids in run.mjs, test what the checks do.
 */

/* The ownership helpers: each answers whether the signed-in teacher owns the
   row, by its class's teacher_id = auth.uid(). Their own text is checked like
   every other function's. */
export const HELPERS = {
  fv_owns_course: 'the class',
  fv_owns_enrollment: "the student's place in a class",
  fv_owns_assessment: 'the assessment',
  fv_owns_term_rating: 'the term rating',
  fv_owns_score_cell: 'a student and an assessment of one class',
  fv_owns_tag_score_cell: 'a student, an assessment and a competency of one class',
  fv_owns_rubric_score_cell: 'a student, an assessment and a rubric criterion of one class',
  fv_owns_rubric_check_cell: 'a student, an assessment and a rubric check of one class',
};

/* SECURITY DEFINER functions a teacher may run that check no row's owner, each
   with why that is safe. Keyed by schema.name(identity arguments), so a new
   signature is looked at again. */
export const ALLOWED = {
  'public._fv_release_orphan_teacher_email()':
    "Sign-in: frees the caller's own verified email from an old teacher row whose sign-in account is gone; it touches only rows with that email and no account.",
  'fv_private.newer_wins_since()':
    'Returns one time, the same for every teacher: when 2026121601 was first applied. It takes no argument and reads no row of any teacher.',
  'fv_private.class_settings_newer_since()':
    'Returns one time, the same for every teacher: when 2026121608 was first applied. It takes no argument and reads no row of any teacher.',
  'fv_private.mark_rule_since()':
    'Returns one time, the same for every teacher: when 2026121801 was first applied. It takes no argument and reads no row of any teacher.',
  'public.delete_rubric(p_id uuid, p_idempotency_key uuid, p_made_ms_ago bigint)':
    'Goes on only with the class fv_private.rubric_lock_first answers, which is null unless fv_owns_course says the rubric is the caller’s (2026122401). SAMPLE calls it with another teacher’s rubric.',
  'public.restore_rubric(p_id uuid, p_idempotency_key uuid, p_made_ms_ago bigint)':
    'As delete_rubric: rubric_lock_first answers null for a rubric that is not the caller’s, and it then acts on nothing. Called with another teacher’s deleted rubric in section 2 of run.mjs.',
  'public.delete_rubric_forever(p_id uuid, p_deleted_at timestamp with time zone, p_idempotency_key uuid)':
    'As delete_rubric: rubric_lock_first answers null for a rubric that is not the caller’s, and it then acts on nothing. Called with another teacher’s deleted rubric in section 2 of run.mjs.',
  'public.rls_auto_enable()':
    'An event trigger that turns on row security for a new table; it cannot be called, only fired by CREATE TABLE.',
};

/*
 * Behaviour checks for a sample of save and read functions, across scores,
 * comments, classes, students, bulletins and quizzes. Each is called by
 * teacher A with teacher B's ids, and must be refused with B's rows
 * unchanged and nothing of B's given back. The same call with A's own ids
 * (every `b.` read as `a.`) must run and act, so the refusal is the
 * ownership check and not a bad call.
 *
 * `mixed` cases pass A's own class or assessment with one of B's ids: the
 * function checks the first and must not trust it for the second. They must
 * leave B's rows alone; refusal is not required, since a function may skip an
 * id that is not in the class.
 *
 * `${a.kind}` and `${b.kind}` stand for the ids rls_test.seed() answers with.
 */
const KEY = 'gen_random_uuid()';
export const SAMPLE = [
  // Scores (the one-cell writes run as the caller; row security refuses)
  { area: 'scores', fn: 'upsert_score', sql: `public.upsert_score('\${b.enrollment}', '\${b.assessment}', 5)` },
  {
    area: 'scores',
    fn: 'upsert_score',
    mixed: true,
    sql: `public.upsert_score('\${a.enrollment}', '\${b.assessment}', 5)`,
  },
  {
    area: 'scores',
    fn: 'return_grades',
    sql: `public.return_grades('\${b.assessment}', array['\${b.enrollment}']::uuid[], ${KEY})`,
  },
  {
    area: 'scores',
    fn: 'return_grades',
    mixed: true,
    sql: `public.return_grades('\${a.assessment}', array['\${b.enrollment}']::uuid[], ${KEY})`,
  },
  // Comments
  {
    area: 'comments',
    fn: 'save_score_comment',
    sql: `public.save_score_comment('\${b.enrollment}', '\${b.assessment}', 'Taken')`,
  },
  {
    area: 'comments',
    fn: 'save_writing_comments',
    sql: `public.save_writing_comments('\${b.submission}', '[]'::jsonb, null, ${KEY})`,
  },
  // Classes
  {
    area: 'classes',
    fn: 'update_course',
    sql: `public.update_course('\${b.course}', '{"name": "Taken"}'::jsonb)`,
  },
  { area: 'classes', fn: 'delete_course', sql: `public.delete_course('\${b.course}')` },
  {
    area: 'classes',
    fn: 'set_course_send_work',
    sql: `public.set_course_send_work('\${b.course}', '{"send_work": true}'::jsonb, ${KEY})`,
  },
  { area: 'classes', fn: 'delete_rubric', sql: `public.delete_rubric('\${b.rubric}', ${KEY}, 0)` },
  // Students
  {
    area: 'students',
    fn: 'update_student',
    sql: `public.update_student('\${b.student}', '{"preferred_name": "Taken"}'::jsonb)`,
  },
  {
    area: 'students',
    fn: 'create_student_and_enroll',
    sql: `public.create_student_and_enroll('\${b.course}', 'Intruder')`,
  },
  {
    area: 'students',
    fn: 'create_student_and_enroll',
    mixed: true,
    // A new class of A's, so A's own student can join it in the call with A's ids.
    sql: `public.create_student_and_enroll(public.create_course('Sample'), 'Intruder', p_existing_student_id => '\${b.student}')`,
  },
  {
    area: 'students',
    fn: 'set_student_page_options',
    mixed: true,
    sql: `public.set_student_page_options('\${a.course}', array['\${b.enrollment}']::uuid[], 'hide', true, ${KEY})`,
  },
  // Bulletins
  {
    area: 'bulletins',
    fn: 'post_bulletin',
    sql: `public.post_bulletin('\${b.course}', '{"kind": "announcement", "body": "Taken"}'::jsonb, '[]'::jsonb, ${KEY})`,
  },
  {
    area: 'bulletins',
    fn: 'edit_bulletin',
    sql: `public.edit_bulletin('\${b.bulletin}', '{"body": "Taken"}'::jsonb, ${KEY})`,
  },
  { area: 'bulletins', fn: 'delete_bulletin', sql: `public.delete_bulletin('\${b.bulletin}', ${KEY})` },
  { area: 'bulletins', fn: 'list_bulletins', sql: `public.list_bulletins('\${b.course}')` },
  // Quizzes
  {
    area: 'quizzes',
    fn: 'save_quiz',
    // The proficiency piece has no quiz yet, so A's own call makes one.
    sql: `public.save_quiz('\${b.assessment_prof}','{"shuffle_questions": true, "shuffle_choices": true, "tries": 1, "counts": "best", "shows": "answers", "add_total": false, "after_due": "keep", "accept_until": null, "updated_at": null, "questions": []}'::jsonb, ${KEY})`,
  },
  {
    area: 'quizzes',
    fn: 'mark_quiz_answer',
    sql: `public.mark_quiz_answer('\${b.quiz_attempt}', '\${b.quiz_question}', 1, 'Taken', ${KEY})`,
  },
  {
    area: 'quizzes',
    fn: 'reopen_quiz',
    sql: `public.reopen_quiz('\${b.assessment}', '\${b.enrollment}', ${KEY})`,
  },
  {
    area: 'quizzes',
    fn: 'reopen_quiz',
    mixed: true,
    sql: `public.reopen_quiz('\${a.assessment}', '\${b.enrollment}', ${KEY})`,
  },
  { area: 'quizzes', fn: 'list_quiz', sql: `public.list_quiz('\${b.assessment}')` },
];

/* ---------- reading a function's text ---------- */

/* The code of a function body with its comments and quoted text blanked, so
   a helper's name in a comment or a message does not count. */
export function codeOnly(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const two = src.slice(i, i + 2);
    if (two === '--') {
      const end = src.indexOf('\n', i);
      i = end < 0 ? src.length : end;
    } else if (two === '/*') {
      const end = src.indexOf('*/', i + 2);
      i = end < 0 ? src.length : end + 2;
      out += ' ';
    } else if (src[i] === "'") {
      let j = i + 1;
      while (j < src.length && !(src[j] === "'" && src[j + 1] !== "'")) j += src[j] === "'" ? 2 : 1;
      i = j + 1;
      out += "''";
    } else if (src[i] === '$' && /^\$\w*\$/.test(src.slice(i)) && !/\w/.test(src[i - 1] || '')) {
      const tag = /^\$\w*\$/.exec(src.slice(i))[0];
      const end = src.indexOf(tag, i + tag.length);
      i = end < 0 ? src.length : end + tag.length;
      out += "''";
    } else {
      out += src[i];
      i++;
    }
  }
  return out;
}

const UID_CALL = String.raw`auth\.uid\s*\(\s*\)`;

/* How a function checks that its caller owns the rows, from its body: the
   helpers it calls, and whether it scopes rows by auth.uid() (compares a
   teacher_id with it, or inserts it as teacher_id). `self` is the function's
   own name, which never counts as its own helper. */
export function ownershipCheck(self, src) {
  const code = codeOnly(src);
  const helpers = Object.keys(HELPERS).filter(h => h !== self && new RegExp(`\\b${h}\\s*\\(`).test(code));
  // auth.uid() itself, or a variable given its value.
  const vars = [
    ...code.matchAll(new RegExp(String.raw`\b(\w+)(?:\s+uuid)?\s*:=\s*\(?\s*(?:select\s+)?${UID_CALL}`, 'gi')),
    ...code.matchAll(new RegExp(String.raw`select\s+${UID_CALL}\s+into\s+(\w+)`, 'gi')),
  ].map(m => m[1]);
  const uid = [String.raw`\(\s*select\s+${UID_CALL}\s*\)`, UID_CALL]
    .concat([...new Set(vars)].map(v => `\\b${v}\\b`))
    .join('|');
  const compared =
    new RegExp(String.raw`\bteacher_id\s*=\s*(?:${uid})`, 'i').test(code) ||
    new RegExp(String.raw`(?:${uid})\s*=\s*(?:\w+\.)?teacher_id\b`, 'i').test(code);
  const inserted = [...code.matchAll(/insert\s+into\s+[\w.]+\s*\(([^)]*)\)\s*values\s*\(([^;]*)/gi)].some(m => {
    const at = m[1]
      .split(',')
      .map(c => c.trim().toLowerCase())
      .indexOf('teacher_id');
    if (at < 0) return false;
    const vals = [];
    let depth = 0;
    let cur = '';
    for (const ch of m[2]) {
      if (ch === ')' && depth === 0) break;
      if (ch === '(') depth++;
      if (ch === ')') depth--;
      if (ch === ',' && depth === 0) {
        vals.push(cur);
        cur = '';
      } else cur += ch;
    }
    vals.push(cur);
    return new RegExp(`^\\s*(?:${uid})\\s*$`, 'i').test(vals[at] || '');
  });
  const byUid = compared || inserted;
  return { helpers, byUid, ok: helpers.length > 0 || byUid };
}
