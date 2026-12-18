// @ts-check
/* data-quiz-copy.js — a quiz in a grade's copy (migration 2026120505; G7c of
   docs/plans/quiz-board-build-plan.md; docs/decisions/2026-12-05-quiz-returned-copy.md).

   A grade's copy holds the quiz the student is shown: the confirmed try, its marking and its For the Student notes.
   Where grades wait for Return, a change to any of them waits as a draft, as a score does, and the student is shown
   the quiz as it was last returned. The server adds it in _grade_copy; this device keeps its rows by the same rule
   (GradeState), so the copies it works out carry it too, and Confirm and a note run the rule as a score write does.
   Nothing here works out a grade. */

/** A student's quiz part of a copy: the try it comes from, the notes For the Student by question, and its marking. */
export type QuizCopyPart = { try: string | undefined; notes: Record<string, string>; marked: FvQuizTriesTry['marked'] };

/* Each student's quiz part on piece `aid`, as _grade_copy writes it: { sid: { quiz } }, a student with no confirmed
   try left out. Null while the piece's tries are not read on this page. */
export function _quizCopies(cid: string, aid: string): Record<string, { quiz: QuizCopyPart }> | null {
  const reply = typeof getQuizTries === 'function' ? getQuizTries(cid, aid) : null;
  if (!reply) return null;
  const out: Record<string, { quiz: QuizCopyPart }> = {};
  (reply.students || []).forEach((s: FvQuizTriesStudent) => {
    const t = (s.tries || []).find((x: FvQuizTriesTry) => x.marked);
    if (!t) return;
    const notes: Record<string, string> = {};
    (t.reviews || []).forEach((v: CalcQuizReview) => {
      if (v.note && !v.note_only_me) notes[v.question_id] = v.note;
    });
    out[s.enrollment_id] = { quiz: { try: t.attempt_id, notes: notes, marked: t.marked } };
  });
  return out;
}

/* One student's quiz part on piece `aid`, `memo` keeping each piece's _quizCopies for the caller. While the tries are
   not read on this page, the quiz a draft keeps (its returned copy) stands in, so a copy worked out here does not drop
   it; the server's rows, read again after the save, settle the rest. */
export function _quizPart(
  memo: Record<string, Record<string, { quiz: QuizCopyPart }> | null>,
  cid: string,
  aid: string,
  sid: string,
  row: { is_draft?: boolean; returned_copy?: { quiz?: QuizCopyPart } | null } | undefined,
) {
  if (!(aid in memo)) memo[aid] = _quizCopies(cid, aid);
  if (memo[aid]) return memo[aid][sid];
  const kept = row && row.is_draft && row.returned_copy && row.returned_copy.quiz;
  return kept ? { quiz: kept } : undefined;
}

/* A write that changes piece `aid`'s tries (Confirm, a note), then the Draft and Returned rule for each student
   whose quiz part it changed, as the server settles each one. Returns what `write` returns; the rule never throws. */
export function _quizGradeWrite<T>(cid: string, aid: string, write: () => T): T {
  const was = _gradesKept(cid) ? _quizCopies(cid, aid) : null;
  const out = write();
  if (!was) return out;
  try {
    const now = _quizCopies(cid, aid) || {};
    const a = _assessmentById(cid, aid);
    if (!a || isDibelsScored(a)) return out;
    const cells = _gradeCells(getScores(cid), getRubricChecks(cid))[aid] || {};
    const klass = getReturnSettings(cid);
    const rows = getGradeReturns(cid);
    const of = Object.assign({}, rows[aid]);
    const at = new Date().toISOString();
    let changed = false;
    Object.keys(Object.assign({}, was, now)).forEach(sid => {
      const cell = cells[sid];
      if (!cell || JSON.stringify(was[sid]) === JSON.stringify(now[sid])) return;
      const grade = _gradeOf(a, cell.entries, cell.checks);
      const kept = GradeState.afterWrite(
        klass,
        of[sid] || null,
        { ...grade, ...was[sid] },
        { ...grade, ...now[sid] },
        at,
      );
      if (kept) of[sid] = kept;
      else delete of[sid];
      changed = true;
    });
    if (!changed) return out;
    const next = Object.assign({}, rows, { [aid]: of });
    if (!Object.keys(of).length) delete next[aid];
    _saveGradeReturns(cid, next);
    // The server settles the same rows as the write lands; read them then.
    _refreshGradeReturnsSoon(cid);
  } catch (e) {
    _gradeStateFailed('keeping which grades are returned', e);
  }
  return out;
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, { _quizCopies, _quizPart, _quizGradeWrite });
