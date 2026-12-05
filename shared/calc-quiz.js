// @ts-check
/* calc-quiz.js — a quiz's suggestions (quizSuggestions): the grade math for quizzes, moved from shared/calc.js on
   2026-12-05 (G2 of the Quiz Answers Board build) so calc.js stays under its size limit. It is calc.js's: it uses
   calc.js's pointsToProf and _onPaper, and nothing outside calc.js and this file works out a grade (CLAUDE.md rule
   3). A plain script: it loads right after calc.js wherever quizzes are graded. Never a grade: only the quiz screens
   read it, and only Grader.confirmQuiz makes one a score. */

/* A quiz's sums, on paper, and a question's points as a number. */
/** @param {any[]} l @param {(x: any) => number} f */
const _quizSum = (l, f) => l.reduce((n, x) => _onPaper(n + f(x)), 0);
/** @param {any} q */
const _quizWorth = q => Number(q.points) || 0;

/** Right: a Choice's exact set of choices, the True or False, a Number within the tolerance, ends in, on paper; or
   one of the key's accepted answers (2026120501), that answer exactly.
   @param {any} q @param {any} ans @param {any} k */
function _quizRightAnswer(q, ans, k) {
  const sorted = (/** @type {any} */ x) => (Array.isArray(x) ? JSON.stringify(x.slice().sort()) : null);
  const same = (/** @type {any} */ want, /** @type {number} */ within) => {
    if (q.kind === 'choice') return sorted(ans) !== null && sorted(ans) === sorted(want);
    if (q.kind === 'true_false') return typeof ans === 'boolean' && ans === want;
    if (q.kind !== 'number' || typeof ans !== 'number' || typeof want !== 'number') return false;
    return _onPaper(Math.abs(ans - want)) <= _onPaper(within);
  };
  const accepted = /** @type {any[]} */ (Array.isArray(k.accepted) ? k.accepted : []);
  return same(k.answer, Number(k.tolerance) || 0) || accepted.some(x => same(x, 0));
}

/** One answer's mark, { earned, result }. The first that applies (the Quiz Answers Board, Overrides; G2 of
   docs/plans/quiz-board-build-plan.md): the question Dropped for everyone, or Doesn't Count for this student
   (result out: earns 0 and is out of the student's possible); Change Points for this student, or Count As Right
   (full points); Give Everyone Full Points; on a Text question the points given by hand (mark_quiz_answer), then
   Points for This Answer (the answer's group); on any other kind Points for This Answer, then the key and its
   accepted answers. No answer earns 0, and a Text answer with no points waits. Points never go above what the
   question is worth now.
   @param {any} q @param {any} a the answer, or none @param {any} v the teacher's review of it, or none @param {any} k */
function _quizMarkAnswer(q, a, v, k) {
  const worth = _quizWorth(q);
  const r = (/** @type {number} */ earned, /** @type {string} */ result) => ({ earned, result });
  const given = (/** @type {any} */ p) => {
    const e = Math.min(Number(p), worth);
    return r(e, e >= worth ? 'right' : e > 0 ? 'partly' : 'wrong');
  };
  const why = v ? v.reason : null;
  if (q.for_everyone === 'dropped' || why === 'out') return r(0, 'out');
  if (why === 'changed' && v.points != null) return given(v.points);
  if (why === 'right' || q.for_everyone === 'full_points') return r(worth, 'right');
  if (q.kind === 'text' && a && a.given_points != null) return given(a.given_points);
  if (why === 'answer' && v.points != null) return given(v.points);
  if (!a) return r(0, 'wrong');
  if (q.kind === 'text') return r(0, 'waiting');
  return _quizRightAnswer(q, a.answer, k) ? r(worth, 'right') : r(0, 'wrong');
}

/** An answer left blank: none, or nothing in it. @param {any} a */
function _quizBlank(a) {
  const x = a ? a.answer : null;
  return x == null || (typeof x === 'string' && !x.trim()) || (Array.isArray(x) && !x.length);
}

/** One sent try, marked: each question's mark, and its earned, possible, waiting and blank answers, leaving out
   every question that does not count for this student.
   @param {any[]} qs @param {any} key @param {any} t */
function _quizMarkTry(qs, key, t) {
  const by = /** @type {Record<string, any>} */ ({});
  const said = /** @type {Record<string, any>} */ ({});
  const got = /** @type {Record<string, any>} */ ({});
  (t.answers || []).forEach((/** @type {any} */ a) => (by[a.question_id] = a));
  (t.reviews || []).forEach((/** @type {any} */ v) => (said[v.question_id] = v));
  qs.forEach(q => (got[q.id] = _quizMarkAnswer(q, by[q.id], said[q.id], (key && key[q.id]) || q.key || {})));
  const live = qs.filter(q => got[q.id].result !== 'out');
  const m = /** @type {any} */ ({
    attempt_id: t.attempt_id,
    try: t.try,
    sent_at: t.sent_at,
    possible: _quizSum(live, _quizWorth),
    questions: got,
  });
  m.earned = _quizSum(live, q => got[q.id].earned);
  m.waiting = live.filter(q => got[q.id].result === 'waiting').length;
  m.blank = live.filter(q => _quizBlank(by[q.id])).length;
  return m;
}

/** Competencies: each one's questions that count for this student give a whole level by the table, from three
   questions (decision 4); a 0-point question carries no evidence and counts toward none. Points and
   Complete/Incomplete: every competency reads the total's level. s is quizSuggestions' { counted, held, last,
   state, total, complete }.
   @param {any[]} qs @param {any} set @param {any} s @param {any} [scale] */
function _quizCompetencies(qs, set, s, scale) {
  const counted = s.counted;
  const counts = (/** @type {any} */ q) =>
    counted ? counted.questions[q.id].result !== 'out' : q.for_everyone !== 'dropped';
  return (set.tagIds || []).map((/** @type {string} */ tagId) => {
    const mine = qs.filter(q => q.tag_id === tagId && _quizWorth(q) > 0 && counts(q));
    const earned = counted ? _quizSum(mine, q => counted.questions[q.id].earned) : 0;
    const c = { tagId, questions: mine.length, earned, possible: _quizSum(mine, _quizWorth), state: '', level: 0 };
    const waits = s.held || (!!counted && mine.some(q => counted.questions[q.id].result === 'waiting'));
    if (set.scoring === 'points' || s.complete) c.state = s.state === 'level' ? 'total' : s.state;
    else
      c.state = !s.last ? 'not_sent' : mine.length < 3 || !(c.possible > 0) ? 'too_few' : waits ? 'waiting' : 'level';
    c.level = c.state === 'total' ? s.total.level : c.state === 'level' ? pointsToProf(earned, c.possible, scale) : 0;
    return c;
  });
}

/** What Points or Complete/Incomplete scoring writes for the try that counts: score, and outOf, the student's own
   total (null for the piece's): the piece's total less the points that don't count for them, so 8 of their 9 is
   8 / 9 (Colin, Dec 5), never scaled back to the piece's. `of` is the total the suggested level reads against.
   @param {any} counted @param {boolean} complete @param {number} full what every question that is not dropped is worth @param {number} piece */
function _quizScore(counted, complete, full, piece) {
  if (complete) return { score: counted.blank ? 0 : COMPLETE_MAX_POINTS, outOf: null, of: COMPLETE_MAX_POINTS };
  const own = counted.possible === full ? null : _onPaper(piece - (full - counted.possible));
  const outOf = own === null || own > 0 ? own : counted.possible;
  return { score: counted.earned, outOf, of: outOf || piece };
}

/** A quiz's suggestions for one student, by the plan's rules (docs/plans/
   quizzes-plan.md, "Grade math"; the overrides, docs/plans/quiz-board-build-
   plan.md, G2). Never a grade: only the quiz results screen reads them,
   nothing is written, and only Grader.confirmQuiz makes one a score.
   questions (list_quiz's active ones, each with its for_everyone), key (by
   question id, or each question's own, with its accepted answers), tries
   (the student's sent ones, list_quiz_tries, each with its reviews),
   settings { tries, counts, scoring (competencies, points or complete),
   tagIds, maxPoints }, scale (the class's Points to Proficiency table).
   score is what Points scoring writes: the earned points, as earned.
   outOf is the student's own total, written with it (score.out_of,
   2026120502), or null when it is the piece's: when a question does not
   count for this student (Doesn't Count, or Dropped for everyone), their
   score is out of what still counts, 8 / 9 on a 10-point quiz, never scaled
   back to 10 (Colin, Dec 5: docs/decisions/2026-12-05-quiz-grading-math.md).
   The level reads the same percent either way. complete is
   Complete/Incomplete scoring's: Complete when the try that counts left no
   answer blank (Best: any sent try).
   @param {any[]} questions @param {any} key @param {any[]} tries @param {any} settings @param {any} [scale] */
function quizSuggestions(questions, key, tries, settings, scale) {
  const qs = (questions || []).filter(q => q && q.id && !q.archived_at);
  const set = settings || {};
  const worth = _quizWorth;
  // full: every active question, as written; possible: without the dropped ones.
  const full = _quizSum(qs, worth);
  const possible = _quizSum(
    qs.filter(q => q.for_everyone !== 'dropped'),
    worth,
  );
  const marks = (tries || [])
    .filter(t => t && t.sent_at)
    .sort((a, b) => a.try - b.try)
    .map(t => _quizMarkTry(qs, key, t));
  // One whole try counts: the last sent (Latest, and a one-try quiz), or the higher total, the later on a tie (Best,
  // which waits while any try has a Text answer waiting). Complete/Incomplete: the last, or under Best the last
  // with no blank answer; it never waits.
  const mode = set.tries !== 1 && set.counts === 'best' ? 'best' : 'latest';
  const complete = set.scoring === 'complete';
  const held = !complete && mode === 'best' && marks.length > 1 && marks.some(m => m.waiting);
  const last = marks[marks.length - 1];
  const best = () =>
    complete
      ? marks.filter(m => !m.blank).pop() || last
      : marks.reduce((b, m) =>
          _onPaper(m.earned / (m.possible || 1)) >= _onPaper(b.earned / (b.possible || 1)) ? m : b,
        );
  const counted = held || !last ? null : mode === 'latest' ? last : best();
  let state = !last ? 'not_sent' : !counted || (counted.waiting && !complete) ? 'waiting' : 'level';
  if (state === 'level' && !complete && !(counted.possible > 0)) state = 'none';
  const total = {
    earned: counted ? counted.earned : 0,
    possible: counted ? counted.possible : possible,
    state,
    level: 0,
  };
  // The piece's total (the form keeps it the quiz's) is +set.maxPoints.
  const own = state === 'level' ? _quizScore(counted, complete, possible, +set.maxPoints || possible) : null;
  const score = own ? own.score : null;
  if (own) total.level = pointsToProf(own.score, own.of, scale);
  const competencies = _quizCompetencies(qs, set, { counted, held, last, state, total, complete }, scale);
  const waiting = held ? _quizSum(marks, m => m.waiting) : counted ? counted.waiting : 0;
  // marked: what confirm_quiz stores for the try that counts, and what a returned student is shown.
  const marked = counted ? { earned: counted.earned, possible: counted.possible, questions: counted.questions } : null;
  return {
    mode,
    tries: marks,
    counted,
    waiting,
    total,
    competencies,
    marked,
    score,
    outOf: own ? own.outOf : null,
    complete: complete && score !== null ? score > 0 : null,
  };
}

/** @type {any} */ (window.Calc).quizSuggestions = quizSuggestions;
