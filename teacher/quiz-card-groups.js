// @ts-check
/* A quiz's answers to one question, folded into rows (Quiz Answers Board, slice G4; Overrides, Math10 and French9 of
   the board). The same answer is one row: a Choice by its set of choices, True or False, a Number by its value, a
   Text answer by its words with capitals and extra spaces ignored and accents never (French: Éte and été are one
   answer, ete is another), a Short Answer by its words as its key's Spelling reads them, Fill in the Blanks blank by
   blank the same way, a Matching answer by its pairs, and an Ordering by its order. Right answers fold into one
   row, a wrong answer only one student gave folds into Other Answers, and on a Text question the answers given once
   stand apart as Answers Given Once. It reads the model QuizResults.model builds and draws and writes nothing. */
import { quizAnswerText } from '../shared/quiz-try-rules.js';
import { quizBlankIds, quizBlanksForm } from '../shared/quiz-blanks.js';
import { quizMatchForm } from '../shared/quiz-match.js';
import { quizNumberRead, quizNumberUnit } from '../shared/quiz-number.js';
import { quizOrderForm } from '../shared/quiz-order.js';

export const QuizCardGroups = (function () {
  'use strict';

  const G = /** @type {any} */ (window);

  /** What two answers must share to be one row. @param {any} q @param {any} a */
  function keyOf(q, a) {
    const x = a ? a.answer : null;
    if (x == null || (typeof x === 'string' && !quizAnswerText(x)) || (Array.isArray(x) && !x.length)) return 'none';
    if (q.kind === 'choice') return 'c:' + JSON.stringify(Array.isArray(x) ? x.slice().sort() : x);
    if (q.kind === 'true_false') return 't:' + x;
    // A Number typed as text folds by what it reads as: its number, and its unit as calc.js compares units.
    const n = q.kind === 'number' && typeof x === 'string' ? quizNumberRead(x, q.body) : null;
    if (n) return 'n:' + n.value + ' ' + quizNumberUnit(n.unit);
    if (q.kind === 'number') return 'n:' + Number(x);
    if (q.kind === 'short') return 's:' + quizSpelled(x, (q.key || {}).rules || {});
    // Fill in the Blanks: each blank's words as its Spelling reads them.
    if (q.kind === 'blanks')
      return 'b:' + JSON.stringify(quizBlankIds(q.body).map(id => quizSpelled(x[id] || '', (q.key || {}).rules || {})));
    if (q.kind === 'match') return 'm:' + JSON.stringify(quizMatchForm(q, x));
    if (q.kind === 'order') return 'o:' + JSON.stringify(quizOrderForm(q, x));
    return 's:' + String(x).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  }

  /** The answer as set_quiz_accepted stores it, or null when a question has none to count (Text, or no answer).
   * @param {any} q @param {any} a */
  function formOf(q, a) {
    const x = a ? a.answer : null;
    if (q.kind === 'choice') return Array.isArray(x) && x.length ? x.slice().sort() : null;
    if (q.kind === 'true_false') return x === true || x === false ? x : null;
    if (q.kind === 'number') return typeof x === 'number' || quizAnswerText(x) ? x : null;
    if (q.kind === 'short') return quizAnswerText(x) ? x : null;
    if (q.kind === 'match') return quizMatchForm(q, x);
    if (q.kind === 'order') return quizOrderForm(q, x);
    return q.kind === 'blanks' ? quizBlanksForm(q.body, x) : null;
  }

  /** @param {any} q @param {any} a */
  const wordsOf = (q, a) => (a ? String(G.QuizResults.parts.answerText(q, a)).replace(/\s+/g, ' ').trim() : '');

  /** One question's answers from every student whose sent try counts and who is not Excused: each with the student, the
   * try, the answer, the teacher's review of it and how it was marked. @param {any} m @param {any} q */
  function entries(m, q) {
    /** @type {any[]} */
    const out = [];
    m.students.forEach((/** @type {any} */ s) => {
      if (!s.sug.tries.length || s.status === 'EXC') return;
      const { t, raw } = G.QuizCardKit.shownTry(s);
      if (!raw) return;
      out.push({
        s: s,
        attempt: raw.attempt_id,
        a: (raw.answers || []).find((/** @type {any} */ x) => x.question_id === q.id) || null,
        v: (raw.reviews || []).find((/** @type {any} */ x) => x.question_id === q.id) || null,
        r: t.questions[q.id],
      });
    });
    return out;
  }

  /** How the key and its accepted answers mark an answer, with no student's review or points given by hand, and as if
   * the question were not given Full Points or Dropped: right, wrong, or waiting (a Short Answer the key does not take).
   * Every answer in a row marks the same, so this is the row's. @param {any} q @param {any} a */
  const byKey = (q, a) =>
    G.QuizResults.markPlain(q, [
      {
        attempt_id: '',
        try: 1,
        sent_at: 'key',
        reviews: [],
        answers: a ? [{ question_id: q.id, answer: a.answer }] : [],
      },
    ]).result;

  /** What a row's answers say, the most common wording first. @param {Record<string, number>} texts */
  const _said = texts =>
    Object.keys(texts)
      .sort((x, y) => texts[y] - texts[x])
      .join(' · ');

  /** One row from the answers it holds: the points they share (null when they differ or one waits), and what changed.
   * @param {string} id @param {any} q @param {any[]} who @param {Record<string, number>} texts @param {any} [extra] */
  function _answerRow(id, q, who, texts, extra) {
    const live = who.filter(x => x.r.result !== 'out');
    const got = live.map(x => (x.r.result === 'waiting' ? null : Number(x.r.earned)));
    const same = got.length > 0 && got.every(e => e === got[0]);
    const why = who.map(x => (x.v && x.v.reason) || '');
    const given = (/** @type {string} */ r) => why.every(w => w === r);
    const chg = !live.length
      ? ''
      : !same && got.some(e => e !== null)
        ? 'Changed for Some'
        : given('answer') || given('changed')
          ? 'Changed for This Answer'
          : given('right')
            ? 'Counted As Right'
            : '';
    return Object.assign(
      { id: id, who: who, text: _said(texts), texts: texts, e: same ? got[0] : null, chg: chg, out: !live.length },
      extra || {},
    );
  }

  /** What the question's key counts as right besides its answer, as the stored forms. @param {any} q */
  const _accepted = q => /** @type {any[]} */ ((q.key && q.key.accepted) || []);

  /** The one row the right answers fold into, and the answers the teacher counted as right among them. @param {any} q @param {any[]} rights @param {(f: any) => boolean} has */
  function _rightRow(q, rights, has) {
    const texts = /** @type {Record<string, number>} */ ({});
    rights.forEach(b => Object.assign(texts, b.texts));
    const added = rights.filter(b => b.form !== null && has(b.form));
    const who = rights.reduce((all, b) => all.concat(b.who), /** @type {any[]} */ ([]));
    return _answerRow('right', q, who, texts, {
      chg: added.length ? (added.length === 1 ? 'Counted As Right' : added.length + ' Counted As Right') : '',
      take: added.map(b => ({ raw: _said(b.texts), form: b.form })),
      right: true,
    });
  }

  /** The folding of a Choice, True or False or Number question's answers, into out.rows. @param {any} q @param {any[]} buckets @param {any} out @param {(b: any, extra?: any) => any} row */
  function _fold(q, buckets, out, row) {
    const plain = (/** @type {any} */ b) => !b.who.some((/** @type {any} */ x) => x.v && x.v.reason);
    const has = (/** @type {any} */ f) => _accepted(q).some(x => JSON.stringify(x) === JSON.stringify(f));
    const count = (/** @type {any} */ b) =>
      b.form === null || has(b.form) ? null : { raw: _said(b.texts), form: b.form };
    // The key's row: answers the key takes, marked right for everyone. A Short Answer given full points by hand is not
    // the key's, so it stays with the answers given once.
    const key = (/** @type {any} */ b) =>
      plain(b) && byKey(q, b.who[0].a) === 'right' && b.who.every((/** @type {any} */ x) => x.r.result === 'right');
    const rights = buckets.filter(key);
    // A Short Answer given once stands apart, as a Text one does, so each one To Assess has its own points box in view
    // and stays there once assessed. Any other kind folds its wrong answers given once into Other Answers.
    const apart = q.kind === 'short';
    const single = buckets.filter(b => !key(b) && (apart || plain(b)) && b.who.length === 1);
    const once = apart || single.length > 1 ? single : [];
    const rest = buckets.filter(b => !key(b) && once.indexOf(b) < 0);
    if (rights.length) out.rows.push(_rightRow(q, rights, has));
    if (apart) out.once = once.map(b => row(b, { accept: count(b) }));
    rest
      .sort((x, y) => (y.who[0].r.earned || 0) - (x.who[0].r.earned || 0) || y.who.length - x.who.length)
      .forEach(b =>
        out.rows.push(
          row(b, {
            accept: count(b),
            take: b.form !== null && has(b.form) ? [{ raw: _said(b.texts), form: b.form }] : [],
          }),
        ),
      );
    if (!apart && once.length) {
      const who = once.reduce((all, b) => all.concat(b.who), /** @type {any[]} */ ([]));
      out.rows.push(
        _answerRow(
          'other',
          q,
          who,
          { [once.length + ' Other Answers']: 1 },
          {
            other: true,
            others: once.map(b => {
              b.who[0].text = _said(b.texts);
              return row(b, { accept: count(b) });
            }),
          },
        ),
      );
    }
  }

  /**
   * One question's rows. rows: a Text question's answers given more than once, or every other kind's answers folded
   * (the right ones in one row, the wrong ones each in their own, those only one student gave in Other Answers);
   * once: a Text or Short Answer question's answers given once. done and right count the answers that are assessed, for the
   * question's meter.
   * @param {any} m @param {any} q
   */
  function layout(m, q) {
    const es = entries(m, q);
    const done = es.filter(x => x.r.result !== 'waiting' && x.r.result !== 'out');
    const out = {
      es: es,
      done: done.length,
      right: done.filter(x => x.r.result === 'right').length,
      rows: /** @type {any[]} */ ([]),
      once: /** @type {any[]} */ ([]),
    };
    /** @type {Record<string, any>} */
    const by = {};
    /** @type {any[]} */
    const buckets = [];
    es.forEach(x => {
      const k = keyOf(q, x.a);
      const b =
        by[k] ||
        (by[k] = (buckets.push({ k: k, who: [], texts: {}, form: formOf(q, x.a) }), buckets[buckets.length - 1]));
      const w = wordsOf(q, x.a) || 'No Answer';
      b.texts[w] = (b.texts[w] || 0) + 1;
      b.who.push(x);
    });
    const row = (/** @type {any} */ b, /** @type {any} */ extra) =>
      _answerRow(b.k, q, b.who, b.texts, Object.assign({ form: b.form }, extra || {}));
    // Assessed by level (T8): each student's answer is its own row, as each is given its own level.
    if (quizByLevel(q)) {
      out.once = es.map(x => _answerRow('l:' + x.attempt, q, [x], { [wordsOf(q, x.a) || 'No Answer']: 1 }));
      return out;
    }
    if (q.kind === 'text') {
      buckets.sort((x, y) => y.who.length - x.who.length);
      out.rows = buckets.filter(b => b.who.length > 1).map(b => row(b, null));
      out.once = buckets.filter(b => b.who.length === 1).map(b => row(b, null));
      return out;
    }
    if (q.for_everyone) {
      // Full Points for everyone: each row still reads as the key marks it, never as one student's review does, the
      // right answer first.
      const plain = (/** @type {any} */ b) => (b.plain = b.plain || byKey(q, b.who[0].a));
      out.rows = buckets
        .slice()
        .sort((x, y) => Number(plain(y) === 'right') - Number(plain(x) === 'right') || y.who.length - x.who.length)
        .map(b => row(b, { fixed: true, plain: plain(b) }));
      return out;
    }
    _fold(q, buckets, out, row);
    return out;
  }

  return { keyOf: keyOf, formOf: formOf, byKey: byKey, entries: entries, layout: layout };
})();

window.QuizCardGroups = QuizCardGroups; // bridge until the classic files that read it import it
