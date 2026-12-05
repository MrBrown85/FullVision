// @ts-check
/* What the teacher's overrides write, for the card's By Student and By Question (Quiz Answers Board, slice G4;
   Overrides of the board; docs/decisions/2026-12-05-quiz-grading-math.md, point 6). Each is a call to the data
   wrappers (QuizOverrides, QuizTries), every one idempotent, and returns a Promise. A group is the answers
   teacher/quiz-card-groups.js folds into one row: a list of { attempt, v (the review), ... }. Nothing here works
   out a grade: calc-quiz.js reads what these keep, and only Confirm writes a score. */
window.QuizCardOverride = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  /** The reasons that belong to one student alone, which a row's points never replace. */
  const OWN = ['changed', 'right', 'out'];
  /** @param {any[]} list @param {(x: any) => Promise<any>} f */
  const all = (list, f) => Promise.all(list.map(f));
  /** @param {any} m */
  const _at = m => [m.cid, m.aid];

  /** Points for This Answer, for everyone in the row (any kind but Text), or the points a Text answer is given by
   * hand. A student with a Change Points, Count As Right or Doesn't Count of their own keeps it. null takes the
   * points away. @param {any} m @param {any} q @param {any[]} who @param {number | null} pts */
  function points(m, q, who, pts) {
    const [cid, aid] = _at(m);
    if (q.kind === 'text') return all(who, x => G.QuizTries.mark(cid, aid, x.attempt, q.id, pts, null));
    const mine = who.filter(x => !(x.v && OWN.indexOf(x.v.reason) >= 0));
    return all(mine, x => G.QuizOverrides.review(cid, aid, x.attempt, q.id, pts == null ? null : 'answer', pts));
  }

  /** Change Points for one student's answer (a number), Count As Right, Doesn't Count, or Back to the Key (null).
   * @param {any} m @param {any} q @param {any} x @param {string | null} reason @param {number | null} [pts] */
  function review(m, q, x, reason, pts) {
    return G.QuizOverrides.review(m.cid, m.aid, x.attempt, q.id, reason, reason === 'changed' ? pts : null);
  }

  /** Back to the Key for the points set on an answer: everyone in the row who has some. @param {any} m @param {any} q @param {any[]} who */
  function back(m, q, who) {
    const mine = who.filter(x => x.v && (x.v.reason === 'answer' || x.v.reason === 'changed'));
    if (q.kind === 'text') return all(who, x => G.QuizTries.mark(m.cid, m.aid, x.attempt, q.id, null, null));
    return all(mine, x => review(m, q, x, null));
  }

  /** One comment for everyone in the row: it goes into each student's own comment where that is empty or still the
   * row's last words, and keeps the For the Student / Only Me switch. @param {any} m @param {any} q @param {any[]} who
   * @param {string} was @param {string} text @param {boolean} onlyMe */
  function note(m, q, who, was, text, onlyMe) {
    const mine = who.filter(x => !(x.v && x.v.note) || x.v.note === was);
    return all(mine, x => G.QuizOverrides.note(m.cid, m.aid, x.attempt, q.id, text, onlyMe));
  }

  /** What the row's comments say when they are all the same, else nothing. @param {any[]} who */
  function common(who) {
    const first = who[0] && who[0].v ? who[0].v.note || '' : '';
    return who.every(x => ((x.v && x.v.note) || '') === first) ? first : '';
  }

  /** Give Everyone Full Points, Drop This Question, or null to put it back. @param {any} m @param {any} q @param {string | null} value */
  function everyone(m, q, value) {
    const held = (G.QuizData.get(m.cid, m.aid) || { questions: [] }).questions.find(
      (/** @type {any} */ x) => x.id === q.id,
    );
    const was = (held || q).for_everyone === 'dropped';
    const now = value === 'dropped';
    const pts = Number(q.points) || 0;
    return G.QuizOverrides.forEveryone(m.cid, m.aid, q.id, value).then((/** @type {any} */ r) => {
      // A dropped question lowers the quiz's total for everyone, as Schoology and Teams do; putting it back restores it.
      if (r && r.ok && was !== now && pts > 0 && m.points && !G.isCompletionScored(m.a)) {
        const list = G.getAssessments(m.cid);
        const a = list.find((/** @type {any} */ x) => x.id === m.aid);
        if (a && Number(a.maxPoints) > 0) {
          a.maxPoints = Math.max(0, Math.round((Number(a.maxPoints) + (now ? -pts : pts)) * 1000) / 1000);
          G.saveAssessments(m.cid, list);
        }
      }
      return r;
    });
  }

  /** Count As Right (true) or Stop Counting (false) for one answer to the question's key. @param {any} m @param {any} q @param {any} form @param {boolean} on */
  function accept(m, q, form, on) {
    return G.QuizOverrides.accept(m.cid, m.aid, q.id, form, on);
  }

  return { points: points, review: review, back: back, note: note, common: common, everyone: everyone, accept: accept };
})();
