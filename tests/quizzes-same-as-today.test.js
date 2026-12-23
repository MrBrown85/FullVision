/**
 * The rebuild's read of a quiz (data-api/quizzes.ts) against today's card (teacher/quiz-card-grade.ts), student by
 * student: every total, score, level, points figure, mark, answer and right answer must be what today's card draws, on
 * Demo Mode's sample quizzes and on quizzes fast-check makes up. Then loading one: a failure says so, an earlier quiz's
 * answers never pass for this one's, and nothing is written. FC_RUNS sets how many are made up.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import * as fc from 'fast-check';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appScript } from './helpers/app-source.js';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { clearClass, seedClass, serverSaysStudentPageOn, settle, signIn, U } from './helpers/pin-save-paths.js';
import { noteChoice, onChange } from '../data-api/changes.ts';
import { loadQuizAnswers, readQuiz } from '../data-api/quizzes.ts';

const RUNS = Number(process.env.FC_RUNS) || 300;
const page = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
const real = { document: globalThis.document, isDemoMode: window.isDemoMode, CSS: globalThis.CSS };
let session;

beforeEach(() => {
  globalThis.document = page;
  page.body.innerHTML = '';
  globalThis.CSS = { escape: String };
  if (!window.QuizCardGrade) runInThisContext(appScript('teacher/quiz-card-grade.ts'), { filename: 'quiz-card-grade' });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
});
afterEach(() => {
  session?.signOut();
  session = undefined;
  vi.useRealTimers();
  Object.assign(globalThis, { document: real.document, CSS: real.CSS });
  window.isDemoMode = real.isDemoMode;
  serverSaysStudentPageOn(CID, false);
  clearClass(CID);
  localStorage.clear();
});

/* ── What today's card draws ──────────────────────────────────── */

const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const all = (within, selector) => [...within.querySelectorAll(selector)];

/* Which of a row of buttons is on: "Proficient + saved", "Proficient suggested". '' for none. */
const onOf = row => {
  const on = all(row, 'button').find(b => b.classList.contains('active') || b.classList.contains('is-suggested'));
  return on ? `${text(on)} ${on.classList.contains('active') ? 'saved' : 'suggested'}` : '';
};

function drawnAnswer(li) {
  const said = li.querySelector('.quiz-yours');
  const right = text(said?.querySelector('.quiz-right')).replace(/^Right Answer ?/, '');
  said?.querySelector('.quiz-right')?.remove();
  const figures = ['tag', 'grade-chip', 'grade-fixchip', 'lv', 'grade-qfig'].map(
    is => `.quiz-grade-qscore .quiz-${is}`,
  );
  const fix = li.querySelector('.quiz-grade-fix');
  return {
    prompt: text(li.querySelector('.quiz-grade-qtext')),
    mark: li.querySelector('.quiz-mk')?.getAttribute('aria-label') ?? '',
    figure: all(li, figures.join()).map(text).join(' '),
    said: said ? text(said) : 'Left Blank',
    right,
    fix: fix && {
      said: text(fix.querySelector('.quiz-grade-fixans')),
      why: text(fix.lastElementChild).match(/^What Went Wrong (.*)/)?.[1] ?? '',
      result:
        { 'is-ok': 'right', 'is-no': 'wrong' }[fix.querySelector('.quiz-grade-fixans').className.split(' ')[1]] ??
        'ignored',
    },
  };
}

function drawn(cid, aid, sid) {
  QuizCardGrade.read(cid, aid);
  Object.assign(QuizCardGrade.state(aid), { sid, view: 'student' });
  page.body.innerHTML = QuizCardGrade.bodyHtml(
    cid,
    getAssessments(cid).find(a => a.id === aid),
  );
  const row = page.querySelector(`.quiz-grade-row[data-sid="${sid}"]`);
  const score = page.querySelector('.quiz-grade-scorebox');
  const panel = page.querySelector('.quiz-grade-panel');
  return {
    name: text(row.querySelector('.quiz-grade-name')),
    figure: text(row.querySelector('.quiz-grade-fig, .quiz-grade-chip')),
    total: text(panel.querySelector('.quiz-grade-total')),
    tries: text(panel.querySelector('.quiz-grade-head')).match(/(Best|Latest) of \d+ Tries/)?.[0] ?? '',
    levels: all(panel, '.quiz-grade-crit').map(c =>
      [
        text(c.querySelector('.quiz-grade-crit-name')),
        text(c.querySelector('.quiz-grade-jump')) || onOf(c),
        text(c.querySelector('.quiz-grade-of')),
      ].join('|'),
    ),
    score: score
      ? `${text(score.parentNode).match(/^Score(.*%)/)[1]} ${score.classList.contains('is-suggested') ? 'suggested' : 'saved'}`
      : text(panel.querySelector('.quiz-grade-score .quiz-grade-jump')),
    complete: panel.querySelector('.ldg-seg') ? onOf(panel.querySelector('.ldg-seg')) : '',
    answers: all(panel, '.quiz-grade-answers > li').map(drawnAnswer),
  };
}

/* ── The same words, from the door ────────────────────────────── */

const STATUS = { NS: 'Missing', EXC: 'Excused' };
const MARKS = {
  right: 'Right',
  partly: 'Partly Right',
  wrong: 'Not Right',
  waiting: 'Not Assessed Yet',
  out: 'Doesn’t count',
};
const BACK = { none: 'Fixed', half: 'Half Back', all: 'All Back' };
const FIXED = { right: back => `${BACK[back]} `, wrong: () => 'Fix Not Right ', ignored: () => '' };
/* What is saved, else what is suggested, as today's card shows them. */
const shownOf = given => given && (given.saved ?? given.suggested);
const kindOf = ({ saved }) => (saved === null ? 'suggested' : 'saved');

function figureOf({ result, points, levelName, isFullPoints }, fix, back) {
  if (result === 'waiting') return 'To Assess';
  if (result === 'out') return 'Doesn’t Count';
  return result === 'level'
    ? levelName
    : (fix ? FIXED[fix.result](back) : '') + (isFullPoints ? 'Full Points for Everyone ' : '') + points;
}

function answerWords({ scoring, pointsBack }) {
  const isComplete = scoring === 'complete';
  return ({ number, prompt, said, mark, fix }) => ({
    prompt: `Question ${number} ${prompt}`,
    mark: isComplete ? '' : mark.result === 'level' ? mark.levelName : MARKS[mark.result],
    figure: isComplete ? '' : figureOf(mark, fix, pointsBack),
    said: said.replace(/\s+/g, ' ') || (isComplete ? 'Left Blank' : 'No answer'),
    right: isComplete ? '' : mark.rightAnswer,
    fix: fix && { ...fix, said: fix.said || 'No answer' },
  });
}

function listFigure(s) {
  if (STATUS[s.status]) return STATUS[s.status];
  if (s.writesLater) return s.writesLater;
  if (!s.tries.length) return s.isReopened ? 'Reopened' : s.isAnswering ? 'Answering Now' : 'Not Sent';
  const { complete, score } = s;
  if (complete?.blanks && complete.saved === null) return `${complete.blanks} Blank${complete.blanks > 1 ? 's' : ''}`;
  if (complete) return shownOf(complete) ? 'Complete' : 'Incomplete';
  return hasTotal(s) && shownOf(score) ? `${shownOf(score).score} / ${shownOf(score).outOf}` : 'To Assess';
}

const hasTotal = ({ state }) => state === 'marked' || state === 'nothingCounts';

function doorSays(quiz, s) {
  const { scoring, counts } = quiz;
  const isOpen = s.tries.length > 0 && !s.isSetAside;
  // With no question left that counts, today's card still says to assess one, often "Question 0". The door says why.
  const toAssess = s.toAssess ? `Assess Question ${s.toAssess.number}` : 'Assess Question 0';
  const { complete } = s;
  const score = hasTotal(s) ? shownOf(s.score) : null;
  const level = l => {
    const shown = shownOf(l);
    return [
      l.name,
      l.state === 'waiting' ? toAssess : shown ? `${shown.words} ${kindOf(l)}` : '',
      l.state === 'tooFew' ? 'Too Few Questions' : l.evidence,
    ].join('|');
  };
  const total = scoring === 'points' ? score && `${score.score} / ${score.outOf} · ${score.percent}` : s.total;
  const isFigure = scoring === 'levels' && isOpen;
  return {
    name: s.name,
    figure: isFigure ? s.total || 'To Assess' : listFigure(s),
    total: s.tries.length && s.status !== 'EXC' && scoring !== 'complete' ? total || '' : '',
    tries: s.tries.length > 1 ? `${counts === 'best' ? 'Best' : 'Latest'} of ${s.tries.length} Tries` : '',
    levels: isOpen ? s.levels.map(level) : [],
    score:
      !isOpen || scoring !== 'points'
        ? ''
        : score
          ? `${score.score}/ ${score.outOf}${score.percent} ${kindOf(s.score)}`
          : toAssess,
    complete: isOpen && complete ? `${shownOf(complete) ? 'Complete' : 'Incomplete'} ${kindOf(complete)}` : '',
    answers: isOpen ? s.tries.find(t => t.number === s.firstTry).answers.map(answerWords(quiz)) : [],
  };
}

/* ── What today's code holds ──────────────────────────────────── */

/* The words can be right while an id, a number, the order or a flag is not, and those are what a later save would use.
   So each is held to today's own model (shared/quiz-model.ts) and the card's own reading of it. */
const levelHeld = l => (l ? { level: l.level, words: scoreLevelText(l.level, l.mod) } : null);
const STATES = { not_sent: 'notSent', waiting: 'waiting', none: 'nothingCounts', level: 'marked' };

function tryHeld(m, s, t) {
  const raw = s.row.tries.find(each => each.attempt_id === t.attempt_id);
  return {
    number: raw.try,
    answers: QuizCardKit.keyOrder(m).map((q, i) => {
      const { result, level } = t.questions[q.id];
      const fix = raw.fixes?.find(each => each.question_id === q.id);
      const isFullPoints = q.for_everyone === 'full_points' && result !== 'out' && !quizByLevel(q);
      return {
        id: q.id,
        number: i + 1,
        mark: { result, level: level ?? 0, isFullPoints },
        fix: fix ? { why: fix.why ?? '' } : null,
      };
    }),
  };
}

function studentHeld(m, s) {
  const { sug, row } = s;
  const { t } = QuizCardKit.shownTry(s);
  const kind = m.points ? (isCompletionScored(m.a) ? 'complete' : 'points') : 'levels';
  const waits = kind !== 'complete' && !s.locked && t?.waiting > 0;
  const first = waits && tryHeld(m, s, t).answers.find(({ mark }) => mark.result === 'waiting');
  const held = s.heldPoints?.value ?? null;
  return {
    id: s.sid,
    status: s.status,
    isSetAside: s.status === 'NS' || s.status === 'EXC',
    isReopened: row.reopened,
    isAnswering: row.in_progress,
    tries: sug.tries.map(each => tryHeld(m, s, each)),
    countedTry: sug.counted?.try ?? null,
    firstTry: t?.try ?? 0,
    state: STATES[sug.total.state],
    toAssess: first ? { id: first.id, number: first.number } : null,
    levels:
      kind === 'levels'
        ? s.cells.map((c, i) => ({
            id: c.tagId,
            name: m.tags[i].name,
            saved: levelHeld(c.held),
            suggested: levelHeld(c.suggested),
          }))
        : [],
    score: kind === 'points' ? { saved: scoreHeld(held), suggested: scoreHeld(sug.score) } : null,
    complete:
      kind === 'complete'
        ? { saved: held === null ? null : held > 0, suggested: sug.complete, blanks: sug.counted?.blank ?? 0 }
        : null,
  };
}

const scoreHeld = value => (value === null ? null : { score: formatPoints(value) });

function quizHeld(cid, aid) {
  const m = QuizResults.model(cid, aid);
  const { corrections, tries, counts } = m.quiz;
  return {
    scoring: m.points ? (isCompletionScored(m.a) ? 'complete' : 'points') : 'levels',
    counts: tries === 1 ? 'latest' : counts,
    pointsBack: corrections,
    students: m.students.map(s => studentHeld(m, s)),
  };
}

/* An answer kept as '' or null is blank. Today's card draws nothing for one and "null" for the other, or a dash for each
   part of it. */
const BLANK = /^(null|No answer|(Item \w → —(; )?)+|— \/ —)?$/;
const orBlank = (said, word = 'No answer') => (BLANK.test(said) ? word : said);
const blankSaid = (answers, { scoring }) =>
  answers.map(a => ({
    ...a,
    said: orBlank(a.said, scoring === 'complete' ? 'Left Blank' : 'No answer'),
    fix: a.fix && { ...a.fix, said: orBlank(a.fix.said) },
  }));

function sameAsToday(cid, aid) {
  noteChoice(); // the test changed the data itself
  const quiz = readQuiz(cid, aid);
  expect(quiz).toMatchObject(quizHeld(cid, aid));
  for (const s of quiz.students) {
    const today = drawn(cid, aid, s.id);
    if (s.state === 'nothingCounts') today.score = today.score.replace(/^(Assess Question) \d+$/, '$1 0');
    expect(doorSays(quiz, s)).toEqual({ ...today, answers: blankSaid(today.answers, quiz) });
  }
  return quiz;
}

describe('Demo Mode’s sample quizzes', () => {
  it('read as today’s card draws them, confirmed or not, in each grading style', () => {
    const cid = loadDemoClass({ quizzes: true });
    const seen = { kinds: new Set(), saved: 0, students: 0 };
    for (const isConfirmed of [false, true]) {
      if (isConfirmed) _applyDemoStudentPageAndDrafts();
      else applyDemoStudentPage();
      const quizzes = getAssessments(cid).filter(a => /^sci8-quiz-/.test(a.id) && !a.isDraft);
      expect(quizzes.length).toBeGreaterThan(8);
      for (const style of ['proficiency', 'letter', 'both'])
        for (const { id } of quizzes) {
          COURSES[cid].gradingSystem = style;
          const quiz = sameAsToday(cid, id);
          for (const q of QuizData.get(cid, id).questions) seen.kinds.add(q.kind);
          seen.students += quiz.students.length;
          for (const s of quiz.students)
            seen.saved += [...s.levels, s.score, s.complete].filter(each => each && each.saved !== null).length;
        }
    }
    expect([...seen.kinds].sort()).toEqual([
      'blanks',
      'choice',
      'match',
      'number',
      'order',
      'short',
      'text',
      'true_false',
    ]);
    expect(seen.saved).toBeGreaterThan(50);
    expect(seen.students).toBeGreaterThan(500);
    COURSES[cid].gradingSystem = 'proficiency';
  }, 60000);
});

/* ── Quizzes made up ──────────────────────────────────────────── */

const CID = U(1);
const QUIZ = U(2);
const [T1, T2] = [U(41), U(42)];
const SIDS = [11, 12, 13].map(U);
const C = ['a', 'b', 'c'];
const choices = C.map(id => ({ id, text: `Choice ${id}` }));
const items = ['x', 'y'].map(id => ({ id, text: `Item ${id}` }));
const LEVELS = ['One', 'Two', 'Three', 'Four'];

/* Each kind: its key and what a student may answer. */
const KINDS = {
  choice: { more: { choices }, key: [['a']], said: [['a'], ['b'], []] },
  many: {
    kind: 'choice',
    more: { choices, multiple: true },
    key: [['a', 'b']],
    said: [['a', 'b'], ['a'], ['a', 'c'], []],
  },
  true_false: { key: [true, false], said: [true, false, null] },
  number: { key: [12.5, 0], tolerance: 0.5, said: [12.5, 12, 3, 0, null] },
  unit: { kind: 'number', more: { body: { unit: 'cm' } }, key: [12], said: ['12 cm', '12', '3 cm', 'twelve'] },
  short: { key: [['cell', 'a cell']], said: ['cell', 'Cell', 'atom', ''] },
  text: { key: [null], said: ['Because.', 'More light', ''] },
  byLevel: { kind: 'text', more: { body: { levels: LEVELS } }, key: [null], said: ['Because.', ''] },
  blanks: {
    more: { body: { parts: ['The ', { id: 'x' }, ' and ', { id: 'y' }] } },
    key: [{ x: ['sun'], y: ['rain', 'water'] }],
    said: [{ x: 'sun', y: 'water' }, { x: 'sun', y: '' }, { x: 'moon' }, null],
  },
  match: {
    more: { choices, body: { items } },
    key: [{ x: 'a', y: 'b' }],
    said: [{ x: 'a', y: 'b' }, { x: 'b', y: 'b' }, { x: 'a' }, null],
  },
  order: {
    more: { choices },
    key: [['a', 'b', 'c']],
    said: [
      ['a', 'b', 'c'],
      ['b', 'a', 'c'],
      ['c', 'b', 'a'],
    ],
  },
};
const question = fc.constantFrom(...Object.keys(KINDS)).chain(of =>
  fc.record({
    of: fc.constant(of),
    points: fc.constantFrom(0, 0.5, 1, 1, 2, 3),
    tag_id: fc.constantFrom(T1, T1, T1, T1, T1, T2, null),
    for_everyone: fc.constantFrom(null, null, null, null, 'dropped', 'full_points'),
    answer: fc.constantFrom(...KINDS[of].key),
    archived_at: fc.constantFrom(null, null, null, null, null, '2026-11-01T18:00:00Z'),
  }),
);
/* One answer, by its place in the quiz: which of the kind's answers, or none, what the teacher did with it, and what
   the student sent to fix it. */
const given = fc.record({
  which: fc.option(fc.nat(3), { freq: 6 }),
  points: fc.constantFrom(null, null, 0, 0.5, 1, 5),
  level: fc.constantFrom(null, 1, 2, 3, 4),
  reason: fc.constantFrom(null, null, null, null, 'out', 'right', 'changed', 'answer'),
  fix: fc.option(fc.record({ which: fc.constantFrom(0, 0, 1, 2, 3), why: fc.constantFrom(null, 'Slip') }), { freq: 2 }),
});
const MOST = 8;
const student = fc.record({
  tries: fc.array(fc.array(given, { minLength: MOST, maxLength: MOST }), { maxLength: 3 }),
  status: fc.constantFrom(null, null, null, null, 'NS', 'EXC', 'LATE'),
  isReopened: fc.boolean(),
  isAnswering: fc.boolean(),
  day: fc.constantFrom(null, '2026-11-20'),
  held: fc.option(
    fc.record({
      level: fc.integer({ min: 1, max: 4 }),
      mod: fc.constantFrom(-1, 0, 1),
      part: fc.double({ min: 0, max: 1.2, noNaN: true }),
      outOf: fc.constantFrom(null, 8),
    }),
    { freq: 2 },
  ),
});
const madeUp = fc.record({
  style: fc.constantFrom('proficiency', 'letter', 'both'),
  scoreMode: fc.constantFrom('proficiency', 'proficiency', 'points', 'complete'),
  tries: fc.constantFrom(0, 1, 3),
  counts: fc.constantFrom('best', 'latest'),
  corrections: fc.constantFrom(null, 'none', 'half', 'all'),
  questions: fc.array(question, { minLength: 1, maxLength: MOST, size: 'max' }),
  students: fc.tuple(student, student, student),
});

function scoresOf({ scoreMode }, max, held) {
  if (!held) return [];
  const row = { assessmentId: QUIZ, date: '2026-11-02', note: '', mod: 0 };
  if (scoreMode === 'proficiency') return [T1, T2].map(tagId => ({ ...row, tagId, score: held.level, mod: held.mod }));
  const score = scoreMode === 'complete' ? Number(held.part > 0.5) : Math.round(held.part * max * 4) / 4;
  return [T1, T2].map(tagId => ({
    ...row,
    tagId,
    score,
    ...(scoreMode === 'points' && held.outOf && { outOf: held.outOf }),
  }));
}

function seed(made) {
  window.isDemoMode = () => false;
  const questions = made.questions.map(({ of, answer, ...q }, i) => {
    const { kind = of, more, tolerance = null } = KINDS[of];
    return {
      id: U(100 + i),
      position: i + 1,
      kind,
      prompt: `Ask ${i}`,
      ...more,
      ...q,
      key: { answer, tolerance, why: null },
    };
  });
  const max = questions.reduce((n, q) => n + (q.archived_at ? 0 : q.points), 0) || 10;
  const each = (s, make) => Object.fromEntries(made.students.flatMap((x, i) => (s(x) ? [[SIDS[i], make(x)]] : [])));
  seedClass(CID, {
    students: SIDS.map((id, i) => ({ id, firstName: 'Student', lastName: `Number ${i}` })),
    learningMaps: {
      subjects: [],
      sections: [T1, T2].map((id, i) => ({
        id: U(51 + i),
        name: `Group ${i}`,
        tags: [{ id, label: `Tag ${i}`, text: '' }],
      })),
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [
      {
        id: QUIZ,
        title: 'Check',
        tagIds: [T1, T2],
        date: '2026-11-01',
        scoreMode: made.scoreMode,
        maxPoints: max,
        isDraft: false,
        quizLater: each(
          x => x.day,
          x => x.day,
        ),
      },
    ],
    scores: each(
      () => true,
      x => scoresOf(made, max, x.held),
    ),
    statuses: Object.fromEntries(
      made.students.flatMap(({ status }, i) => (status ? [[`${SIDS[i]}:${QUIZ}`, status]] : [])),
    ),
  });
  COURSES[CID].gradingSystem = made.style;
  _quizHeld = {
    [QUIZ]: QuizPiece.keepDropped(CID, QUIZ, {
      quiz: { ...QuizData.defaults(), tries: made.tries, counts: made.counts, corrections: made.corrections },
      questions,
      archived: [],
    }),
  };
  _qtHeld = { [QUIZ]: { students: made.students.map((x, i) => sentBy(x, i, questions, made)) } };
}

function sentBy({ tries, isReopened, isAnswering }, i, questions, made) {
  const sent = tries.map((answers, n) => {
    const of = place => ({ ...answers[place], question_id: questions[place].id });
    const rows = questions.map((q, place) => of(place));
    return {
      attempt_id: U(1000 + i * 10 + n),
      try: n + 1,
      sent_at: `2026-11-0${n + 2}T18:00:00Z`,
      answers: rows.flatMap(({ question_id, which, points, level }, place) => {
        const { said } = KINDS[made.questions[place].of];
        if (which === null) return [];
        return [
          { question_id, answer: said[which % said.length], given_points: points, given_level: level, note: null },
        ];
      }),
      reviews: rows.flatMap(({ question_id, reason, points }) =>
        reason ? [{ question_id, reason, points, note: null }] : [],
      ),
      fixes: rows.flatMap(({ question_id, fix }, place) => {
        const { said } = KINDS[made.questions[place].of];
        return fix ? [{ question_id, answer: said[fix.which % said.length], why: fix.why }] : [];
      }),
    };
  });
  // The server gives them in no promised order.
  return {
    enrollment_id: SIDS[i],
    sent: sent.length,
    in_progress: isAnswering,
    reopened: isReopened,
    tries: sent.reverse(),
  };
}

it('quizzes made up of every kind of question, with tries, drops, overrides and saved grades, read the same', async () => {
  const seen = {};
  const count = (what, is) => (seen[what] = (seen[what] ?? 0) + Number(Boolean(is)));
  await fc.assert(
    fc.property(madeUp, made => {
      seed(made);
      const quiz = sameAsToday(CID, QUIZ);
      for (const s of quiz.students) {
        count('best waits', s.tries.length > 1 && !s.countedTry);
        count('a middle try counts', s.countedTry && s.countedTry < s.tries.length);
        const grades = [...s.levels, s.score, s.complete].filter(Boolean);
        count(
          'saved',
          grades.some(({ saved }) => saved !== null),
        );
        count('saved while an answer waits', s.state === 'waiting' && grades.some(({ saved }) => saved !== null));
        count(
          'suggested',
          s.levels.some(({ saved, suggested }) => suggested && !saved),
        );
        count(
          'too few',
          s.levels.some(({ state }) => state === 'tooFew'),
        );
        count('nothing counts', s.state === 'nothingCounts');
        count('writes later', s.writesLater);
        for (const { fix } of s.tries.flatMap(t => t.answers)) if (fix) count(`fix ${fix.result}`, true);
        for (const result of new Set(s.tries.flatMap(t => t.answers).map(a => a.mark.result))) count(result, true);
        count(
          'full points',
          s.tries.some(t => t.answers.some(a => a.mark.isFullPoints)),
        );
      }
    }),
    { numRuns: RUNS },
  );
  const often = Object.fromEntries(Object.entries(seen).map(([what, n]) => [what, n > 5]));
  expect(Object.values(often).every(Boolean), JSON.stringify(seen)).toBe(true);
  expect(Object.keys(often)).toHaveLength(18);
}, 60000);

/* The card draws one try. The Results Screen's By Student has a button for each, so the others are read against it. */
async function eachTryOnTheResultsScreen(sid) {
  page.querySelector('[data-quiz-view="student"]').click();
  page.querySelector(`.quiz-who-list [data-sid="${sid}"]`).click();
  const tabs = all(page, '[data-quiz-act="try"]').map(text);
  return tabs.map((tab, i) => {
    all(page, '[data-quiz-act="try"]')[i].click();
    const answers = all(page, '.quiz-ans-list > li').map(li => {
      const figure = text(li.querySelector('.quiz-hint')).split(' · ').at(-1);
      const said = li.querySelector('.quiz-yours');
      said.querySelector('.quiz-right')?.remove();
      const mark = li.querySelector('.quiz-mk').getAttribute('aria-label');
      return `${mark}, ${figure.replace(/ points?$/, '')}: ${orBlank(text(said))}`;
    });
    return [tab, ...answers];
  });
}

/* What it says is saved: each competency's level, or the score. It says so while a newer try waits, and the card does
   not. A score's total is the card's to hold: this screen has another where the score was saved with none. */
function savedOnTheResultsScreen(sid, isPoints) {
  const row = page.querySelector(`.quiz-rt [data-quiz-act="student"][data-sid="${sid}"]`).closest('tr');
  if (isPoints) return all(row, '.quiz-fig b').map(text);
  return all(row, 'td').flatMap((cell, i) =>
    all(cell, '.quiz-lv:not(.is-suggested)').map(level => `${i} ${text(level)}`),
  );
}

/* The same in that screen's own words. It has none for an answer that doesn't count, and says Not Right; and it says
   "0 of 2" for a blank answer assessed by level, where the card says nothing. */
const tryWords =
  worth =>
  ({ number, points, answers }) => {
    const say = ({ result, points: earned }, i) => {
      if (result === 'level') return 'Given a Level, By Level';
      if (result === 'waiting') return 'Not Assessed Yet, To assess';
      return `${MARKS[result === 'out' ? 'wrong' : result]}, ${(earned || `0 / ${worth[i]}`).replace('/', 'of')}`;
    };
    return [
      `Try ${number} · ${points}`,
      ...answers.map(({ mark, said }, i) => `${say(mark, i)}: ${said.replace(/\s+/g, ' ') || 'No answer'}`),
    ];
  };

it('each of several tries, and what is saved while one waits, reads as on today’s Results Screen', async () => {
  let tries = 0;
  let savedAndWaiting = 0;
  await fc.assert(
    fc.asyncProperty(madeUp, async made => {
      seed(made);
      noteChoice();
      const quiz = readQuiz(CID, QUIZ);
      const worth = made.questions.filter(q => !q.archived_at).map(q => q.points);
      QuizResults.open(CID, QUIZ);
      await settle();
      for (const s of quiz.students.filter(each => each.tries.length && !each.isSetAside)) {
        const levels = s.levels.flatMap(({ saved: level }, i) => (level ? [`${i} ${level.words}`] : []));
        const score = s.score?.saved ? [s.score.saved.score] : [];
        if (quiz.scoring !== 'complete')
          expect([...levels, ...score]).toEqual(savedOnTheResultsScreen(s.id, quiz.scoring === 'points'));
        if (s.state === 'waiting') savedAndWaiting += levels.length + score.length;
      }
      for (const s of quiz.students.filter(each => each.tries.length > 1)) {
        const today = await eachTryOnTheResultsScreen(s.id);
        expect(s.tries.map(tryWords(worth))).toEqual(today);
        tries += s.tries.length;
      }
      QuizResults.close(true);
    }),
    { numRuns: Math.ceil(RUNS / 5) },
  );
  expect(tries).toBeGreaterThan(50);
  expect(savedAndWaiting).toBeGreaterThan(5);
}, 60000);

/* ── Loading ──────────────────────────────────────────────────── */

describe('loading a quiz’s answers, signed in', () => {
  const OTHER = U(3);
  const DRAFT = U(4);
  const NONE = U(5);
  const NOT_FOUND = { data: null, error: { code: 'P0002', message: 'not found' } };
  const OFFLINE = { data: null, error: { code: '504', message: 'offline' } };
  const asked = [];
  /* What the server says of each quiz: a reply, or a promise of one. */
  let quizzes;
  let tries;

  const quizOf = prompt => ({
    data: {
      quiz: { ...QuizData.defaults(), updated_at: '2026-11-01T18:00:00Z' },
      questions: [{ id: U(61), position: 1, kind: 'text', prompt, points: 2, tag_id: T1, key: { answer: null } }],
      archived: [],
    },
    error: null,
  });
  const triesOf = answer => ({
    data: {
      students: [
        {
          enrollment_id: SIDS[0],
          sent: 1,
          tries: [
            { attempt_id: U(71), try: 1, sent_at: '2026-11-02T18:00:00Z', answers: [{ question_id: U(61), answer }] },
          ],
        },
      ],
    },
    error: null,
  });
  const saidIn = aid => readQuiz(CID, aid)?.students[0].tries[0].answers.map(a => `${a.prompt}: ${a.said}`)[0] ?? null;

  beforeEach(() => {
    window.isDemoMode = () => false;
    session = signIn();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    const piece = (id, more) => ({ id, title: id, tagIds: [T1], date: '2026-11-01', isDraft: false, ...more });
    seedClass(CID, {
      students: [{ id: SIDS[0], firstName: 'Ava', lastName: 'Lee' }],
      learningMaps: { subjects: [], sections: [{ id: U(51), name: 'G', tags: [{ id: T1, label: 'Ask', text: '' }] }] },
      assessments: [piece(QUIZ), piece(OTHER), piece(DRAFT, { isDraft: true }), piece(NONE)],
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
    serverSaysStudentPageOn(CID, true);
    [_quizProbe, _quizHeld, _qtHeld] = [{}, {}, {}];
    quizzes = {
      [QUIZ]: quizOf('First'),
      [OTHER]: quizOf('Second'),
      [NONE]: { data: { quiz: null, questions: [] }, error: null },
    };
    tries = { [QUIZ]: triesOf('one'), [OTHER]: triesOf('two') };
    session.fake.on('list_quiz', p => quizzes[p.p_assessment_id] ?? NOT_FOUND);
    session.fake.on('list_quiz_tries', p => tries[p.p_assessment_id] ?? NOT_FOUND);
    session.fake.on('list_quiz_written', () => ({ data: {}, error: null }));
    noteChoice();
  });

  it('has nothing until they come, tells the screen once they have, and writes nothing', async () => {
    expect(readQuiz(CID, QUIZ)).toBeNull();
    const news = [];
    const stop = onChange(({ data }) => news.push(data));
    // All but the note that this device has nothing older to send of who confirmed (quiz-written, today's own).
    const kept = () => Object.entries(localStorage._store).filter(([key]) => !key.startsWith('fv-sent-up:'));
    const before = kept();
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('here');
    await settle();
    stop();
    expect(news).toContain(true);
    expect(saidIn(QUIZ)).toBe('First: one');
    expect(new Set(session.sent().map(([name]) => name))).toEqual(
      new Set(['list_quiz', 'list_quiz_tries', 'list_quiz_written']),
    );
    expect(kept()).toEqual(before);
    expect(getScores(CID)).toEqual({});
  });

  it('says why there is nothing: a draft, no quiz, another class’s', async () => {
    // This device has the draft's quiz, from writing it.
    _quizHeld[DRAFT] = quizOf('Draft').data;
    _qtHeld[DRAFT] = { students: [] };
    await expect(loadQuizAnswers(CID, DRAFT)).resolves.toBe('draft');
    await expect(loadQuizAnswers(CID, U(99))).resolves.toBe('gone');
    expect(session.sent()).toEqual([]);
    await expect(loadQuizAnswers(CID, NONE)).resolves.toBe('none');
    for (const aid of [DRAFT, U(99), NONE]) expect(readQuiz(CID, aid)).toBeNull();
  });

  it('says so when the quiz or its answers can’t be read, and keeps what was read before', async () => {
    quizzes[QUIZ] = OFFLINE;
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('failed');
    quizzes[QUIZ] = quizOf('First');
    tries[QUIZ] = OFFLINE;
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('failed');
    expect(readQuiz(CID, QUIZ)).toBeNull();
    tries[QUIZ] = triesOf('one');
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('here');
    tries[QUIZ] = OFFLINE;
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('failed');
    expect(saidIn(QUIZ)).toBe('First: one');
  });

  it('answers that come late are their own quiz’s, never the one asked for since, nor another class’s', async () => {
    let arrive;
    tries[QUIZ] = new Promise(resolve => (arrive = resolve));
    const first = loadQuizAnswers(CID, QUIZ);
    await settle();
    await expect(loadQuizAnswers(CID, OTHER)).resolves.toBe('here');
    expect([saidIn(QUIZ), saidIn(OTHER)]).toEqual([null, 'Second: two']);
    arrive(triesOf('one'));
    await expect(first).resolves.toBe('here');
    expect([saidIn(QUIZ), saidIn(OTHER)]).toEqual(['First: one', 'Second: two']);
    expect(readQuiz(U(9), QUIZ)).toBeNull();
    await expect(loadQuizAnswers(U(9), QUIZ)).resolves.toBe('gone');
  });
});
