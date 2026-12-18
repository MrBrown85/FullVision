// @ts-check
/* What the teacher's overrides write, for the card's By Student and By Question (Quiz Answers Board, slice G4;
   Overrides of the board; docs/decisions/2026-12-05-quiz-grading-math.md, point 6). Each is a call to the data
   wrappers (QuizOverrides, QuizTries), every one idempotent, and returns a Promise. A group is the answers
   teacher/quiz-card-groups.js folds into one row: a list of { attempt, v (the review), ... }. Nothing here works
   out a grade: calc.js reads what these keep, and only Confirm writes a score. */
export const QuizCardOverride = (function () {
  'use strict';

  const G = window;
  /** The reasons that belong to one student alone, which a row's points never replace. */
  const OWN = ['changed', 'right', 'out'];
  const all = <T>(list: T[], f: (x: T) => Promise<unknown>) => Promise.all(list.map(f));
  const _at = (m: QzResultsModel) => [m.cid, m.aid];

  /** The last group points change on a card: what it was and what to put back. */
  interface Last {
    cid: string;
    qid: string;
    isText: boolean;
    max: number;
    to: number | null;
    n: number;
    text: string;
    prior: { attempt: string; reason: string | null; points: number | null }[];
  }
  /** An answer to change: its attempt and the review it has. */
  interface Target {
    attempt: string;
    v?: QzReview | null;
  }
  const _last: Record<string, Last> = {}; // aid → the last group points change on that card, so Undo can put it back

  /** A Text or Short Answer question's answers are given points by hand (mark_quiz_answer), as By Student gives
   * them and as calc.js reads them first; so are a Number With a Unit's To Assess (a row that waits, or was given
   * points so).*/
  const byHand = (q: QuizQuestion, who: QzEntry[]) =>
    q.kind === 'text' ||
    q.kind === 'short' ||
    (q.kind === 'number' && who.some(x => x.a && (x.r.result === 'waiting' || x.a.given_points != null)));

  /** Points for This Answer, for everyone in the row (a Choice, True or False or Number question), or the points a
   * Text or Short Answer is given by hand. A student with a Change Points, Count As Right or Doesn't Count of their
   * own keeps it. null takes the points away. What it replaces is kept for the Undo under the answers (undoBar).
   **/
  function points(m: QzResultsModel, q: QuizQuestion, who: QzEntry[], pts: number | null) {
    const [cid, aid] = _at(m);
    const text = byHand(q, who);
    const mine = text ? who : who.filter(x => !(x.v && OWN.indexOf(x.v.reason as string) >= 0));
    const first = who[0] && who[0].a ? G.QuizResults.parts.answerText(q, who[0].a) : '';
    _last[aid] = {
      cid: cid,
      qid: q.id,
      isText: text,
      max: Number(q.points) || 0,
      to: pts,
      n: who.length,
      text: String(first).replace(/\s+/g, ' ').trim().slice(0, 40),
      prior: mine.map(x => ({
        attempt: x.attempt,
        reason: text ? null : (x.v && x.v.reason) || null,
        points: text
          ? x.a && x.a.given_points != null
            ? x.a.given_points
            : null
          : x.v
            ? (x.v.points as number | null)
            : null,
      })),
    };
    if (text) return all(who, x => G.QuizTries.mark(cid, aid, x.attempt, q.id, pts, null));
    return all(mine, x => G.QuizOverrides.review(cid, aid, x.attempt, q.id, pts == null ? null : 'answer', pts));
  }

  /** Put back what the last group points change replaced. A Promise, or null when there is nothing to put back.
   **/
  function undo(aid: string) {
    const l = _last[aid];
    delete _last[aid];
    if (!l) return null;
    return all(l.prior, p =>
      l.isText
        ? G.QuizTries.mark(l.cid, aid, p.attempt, l.qid, p.points, null)
        : G.QuizOverrides.review(l.cid, aid, p.attempt, l.qid, p.reason, p.points),
    );
  }

  const clearLast = (aid: string) => void delete _last[aid];

  /**
   * The bar under a question's buttons after a group points change, with its Undo.
   **/
  function undoBar(aid: string, qid: string) {
    const l = _last[aid];
    if (!l || l.qid !== qid) return '';
    const who = l.n === 1 ? '1 student who' : 'all ' + l.n + ' who';
    const said =
      l.to == null
        ? 'Points taken away for ' + who + ' gave this answer.'
        : G.formatPoints(l.to) + ' of ' + G.formatPoints(l.max) + ' for ' + who + ' wrote “' + l.text + '”.';
    return G.QuizCardKit.undoBar(' qq-gundo', said, 'data-qu="gundo"');
  }

  /** Change Points for one student's answer (a number), Count As Right, Doesn't Count, or Back to the Key (null).
   * */
  function review(m: QzResultsModel, q: QuizQuestion, x: Target, reason: string | null, pts?: number | null) {
    return G.QuizOverrides.review(
      m.cid,
      m.aid,
      x.attempt,
      q.id,
      reason,
      reason === 'changed' ? (pts as number | null) : null,
    );
  }

  /** Back to the Key for the points set on an answer: everyone in the row who has some, given by hand or changed.
   **/
  function back(m: QzResultsModel, q: QuizQuestion, who: QzEntry[]) {
    const mine = who.filter(x => x.v && (x.v.reason === 'answer' || x.v.reason === 'changed'));
    const given = byHand(q, who) ? who.filter(x => x.a && x.a.given_points != null) : [];
    return Promise.all([
      all(given, x => G.QuizTries.mark(m.cid, m.aid, x.attempt, q.id, null, null)),
      all(mine, x => review(m, q, x, null)),
    ]);
  }

  /** One comment for everyone in the row: it goes into each student's own comment where that is empty or still the
   * row's last words, and keeps the For the Student / Only Me switch.*/
  function note(m: QzResultsModel, q: QuizQuestion, who: QzEntry[], was: string, text: string, onlyMe: boolean) {
    const mine = who.filter(x => !(x.v && x.v.note) || x.v.note === was);
    return all(mine, x => G.QuizOverrides.note(m.cid, m.aid, x.attempt, q.id, text, onlyMe));
  }

  /** What the row's comments say when they are all the same, else nothing.*/
  function common(who: QzEntry[]) {
    const first = who[0] && who[0].v ? who[0].v.note || '' : '';
    return who.every(x => ((x.v && x.v.note) || '') === first) ? first : '';
  }

  /** Give Everyone Full Points, Drop This Question, or null to put it back. A dropped question lowers the piece's
   * total for everyone (calc.js pieceTotal), on this page at once.*/
  function everyone(m: QzResultsModel, q: QuizQuestion, value: string | null) {
    return G.QuizOverrides.forEveryone(m.cid, m.aid, q.id, value).then(r => {
      G.QuizPiece.keepDropped(m.cid, m.aid, G.QuizData.get(m.cid, m.aid));
      return r;
    });
  }

  /**
   * Count As Right (true) or Stop Counting (false) for one answer to the question's key.
   **/
  function accept(m: QzResultsModel, q: QuizQuestion, form: QzAcceptedForm | null, on: boolean) {
    return G.QuizOverrides.accept(m.cid, m.aid, q.id, form, on);
  }

  let _typing = 0;
  /* A comment on the card, By Student or By Question, saves a moment after the last key as well as when it is left. */
  document.addEventListener('input', e => {
    const el = e.target as HTMLElement;
    if (el.tagName !== 'TEXTAREA' || !el.closest('.quiz-grade')) return;
    clearTimeout(_typing);
    _typing = window.setTimeout(() => el.dispatchEvent(new Event('change', { bubbles: true })), 500);
  });

  return {
    undo: undo,
    clearLast: clearLast,
    undoBar: undoBar,
    points: points,
    review: review,
    back: back,
    note: note,
    common: common,
    everyone: everyone,
    accept: accept,
  };
})();

window.QuizCardOverride = QuizCardOverride; // bridge until the classic files that read it import it
