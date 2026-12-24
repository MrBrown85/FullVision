/**
 * The rebuild's read of a quiz (data-api/quizzes.ts) against today's card (teacher/quiz-card-grade.ts), student by
 * student: every total, score, level, points figure, mark, answer and right answer must be what today's card draws, on
 * Demo Mode's sample quizzes and on quizzes fast-check makes up. FC_RUNS sets how many are made up.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import * as fc from 'fast-check';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appScript } from './helpers/app-source.js';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { clearClass, seedClass, settle, U } from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { readQuiz } from '../data-api/quizzes.ts';

const RUNS = Number(process.env.FC_RUNS) || 300;
const page = parseHTML('<!DOCTYPE html><html><body></body></html>').document;
const real = { document: globalThis.document, isDemoMode: window.isDemoMode, CSS: globalThis.CSS };

beforeEach(() => {
  globalThis.document = page;
  page.body.innerHTML = '';
  globalThis.CSS = { escape: String };
  if (!window.QuizCardGrade) runInThisContext(appScript('teacher/quiz-card-grade.ts'), { filename: 'quiz-card-grade' });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
});
afterEach(() => {
  vi.useRealTimers();
  Object.assign(globalThis, { document: real.document, CSS: real.CSS });
  window.isDemoMode = real.isDemoMode;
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

const STATUS = { missing: 'Missing', excused: 'Excused' };
const MARKS = {
  right: 'Right',
  partly: 'Partly Right',
  wrong: 'Not Right',
  waiting: 'Not Assessed Yet',
  out: 'Doesn’t count',
};
const BACK = { nothing: 'Fixed', half: 'Half Back', all: 'All Back' };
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

/* What today's card says a sent try comes to. It has no word for the state: a grade is waiting where it shows none, or
   the way to an answer, and nothing counts where it says so of every answer. */
function stateDrawn({ total, score, answers }, scoring) {
  if (scoring === 'complete') return 'marked';
  if (scoring === 'levels' ? !total : /^Assess Question [1-9]/.test(score)) return 'waiting';
  return answers.every(({ mark }) => mark === MARKS.out) ? 'nothingCounts' : 'marked';
}

function doorSays(quiz, s) {
  const { scoring, counts } = quiz;
  const isOpen = s.tries.length > 0 && !s.isSetAside;
  // With no points to be out of, today's card says to assess "Question 0". The door says what the state is.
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
    total: s.tries.length && s.status !== 'excused' && scoring !== 'complete' ? total || '' : '',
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
const LEVEL_STATES = { not_sent: 'notSent', waiting: 'waiting', too_few: 'tooFew', level: 'level' };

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
  // The card's score box shows the way to one where it has no score to show, saved or suggested.
  const isScoreless = kind === 'points' && s.heldPoints === null && sug.score === null;
  const waits = kind !== 'complete' && !s.locked && t && (t.waiting > 0 || isScoreless);
  const first = waits && tryHeld(m, s, t).answers.find(({ mark }) => mark.result === 'waiting');
  const held = s.heldPoints?.value ?? null;
  return {
    id: s.sid,
    status: { NS: 'missing', EXC: 'excused', LATE: 'late' }[s.status] ?? null,
    isSetAside: s.status === 'NS' || s.status === 'EXC',
    isReopened: row.reopened,
    isAnswering: row.in_progress,
    tries: sug.tries.map(each => tryHeld(m, s, each)),
    countedTry: sug.counted?.try ?? null,
    firstTry: t?.try ?? 0,
    toAssess: first ? { id: first.id, number: first.number } : null,
    levels:
      kind === 'levels'
        ? s.cells.map((c, i) => ({
            id: c.tagId,
            name: m.tags[i].name,
            state: LEVEL_STATES[c.state],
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
    pointsBack: corrections === 'none' ? 'nothing' : corrections,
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
    if (!s.tries.length) expect(s.state).toBe('notSent');
    else if (!s.isSetAside) expect(s.state).toBe(stateDrawn(today, quiz.scoring));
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
/* A class's own Points to Proficiency table, or none. */
const OWN_TABLE = {
  ...DEFAULT_GRADING_SCALE,
  boundaries: [95, 60, 30, 0].map((min, i) => ({ min, proficiency: 4 - i })),
};
const madeUp = fc.record({
  gradingScale: fc.constantFrom(null, OWN_TABLE),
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
    courseConfigs: made.gradingScale ? { gradingScale: made.gradingScale } : {},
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
  await fc.assert(
    fc.property(madeUp, made => {
      seed(made);
      sameAsToday(CID, QUIZ);
    }),
    { numRuns: RUNS },
  );
}, 60000);

// Always the same three hundred, so it says what madeUp can make and never fails by chance.
it('what is made up has each case that matters, more than a few times', async () => {
  const seen = {};
  const count = (what, is) => (seen[what] = (seen[what] ?? 0) + Number(Boolean(is)));
  for (const made of await fc.sample(madeUp, { numRuns: 300, seed: 1 })) {
    seed(made);
    noteChoice();
    const quiz = readQuiz(CID, QUIZ);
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
  }
  expect(Object.entries(seen).filter(([, times]) => times < 6)).toEqual([]);
  expect(Object.keys(seen)).toHaveLength(18);
});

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

/* The same quizzes every time, then `more` new ones: so what was compared can be counted, and never falls short by chance. */
const sameThenNew = async (same, more) => {
  const examples = (await fc.sample(madeUp, { numRuns: same, seed: 1 })).map(made => [made]);
  return { examples, numRuns: same + more };
};

/* The card draws one try, and a saved grade before a suggested one. So each is drawn alone: every try as if it were the
   only one sent, what is suggested with nothing saved, and what is saved with nothing sent that waits. */
it('each try, each suggested score and each saved one reads as today’s card draws it alone', async () => {
  const seen = { otherTries: 0, suggested: 0, savedAndWaiting: 0 };
  await fc.assert(
    fc.property(madeUp, made => {
      seed(made);
      noteChoice();
      const quiz = readQuiz(CID, QUIZ);
      const [sentAsWas, scoresAsWere] = structuredClone([_qtHeld[QUIZ].students, _cache.scores[CID]]);
      const drawnWith = (s, tries, scores) => {
        _qtHeld = { [QUIZ]: { students: [{ ...sentAsWas.find(x => x.enrollment_id === s.id), tries }] } };
        _cache.scores[CID] = scores;
        clearProfCache();
        const today = drawn(CID, QUIZ, s.id);
        return { ...today, answers: blankSaid(today.answers, quiz) };
      };
      const boxOf = ({ score, outOf, percent }, kind) => `${score}/ ${outOf}${percent} ${kind}`;
      for (const s of quiz.students.filter(each => each.tries.length && !each.isSetAside)) {
        const sent = sentAsWas.find(x => x.enrollment_id === s.id).tries;
        for (const t of s.tries) {
          const alone = drawnWith(s, [sent.find(each => each.try === t.number)], scoresAsWere);
          expect(t.answers.map(answerWords(quiz))).toEqual(alone.answers);
          seen.otherTries += Number(t.number !== s.firstTry);
        }
        if (s.score?.suggested && s.score.saved) {
          expect(boxOf(s.score.suggested, 'suggested')).toBe(drawnWith(s, sent, {}).score);
          seen.suggested += 1;
        }
        if (s.score?.saved) {
          const blank = { ...sent[0], answers: [], reviews: [], fixes: [] };
          expect(boxOf(s.score.saved, 'saved')).toBe(drawnWith(s, [blank], scoresAsWere).score);
          seen.savedAndWaiting += Number(s.state === 'waiting');
        }
      }
    }),
    await sameThenNew(600, RUNS),
  );
  expect(Object.entries(seen).filter(([, times]) => times <= 5)).toEqual([]);
}, 60000);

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
    await sameThenNew(200, Math.ceil(RUNS / 5)),
  );
  expect(tries).toBeGreaterThan(50);
  expect(savedAndWaiting).toBeGreaterThan(5);
}, 60000);

/* ── What a student's work comes to, by hand ──────────────────── */

const NOTHING = { points: null, level: null, reason: null, fix: null };
/* One student who sent one try: `questions` are [kind, points, which of its answers, more]. */
function oneStudent({ questions, scoreMode = 'proficiency', level = null, status = null, held = null }) {
  const nobody = { tries: [], status: null, isReopened: false, isAnswering: false, day: null, held: null };
  const answers = questions.map(([, , which]) => ({ ...NOTHING, which, level }));
  seed({
    ...{ style: 'proficiency', scoreMode, tries: 1, counts: 'latest', corrections: null, gradingScale: null },
    questions: questions.map(([of, points, , more]) => ({
      ...{ of, points, tag_id: T1, for_everyone: null, archived_at: null, answer: KINDS[of].key[0] },
      ...more,
    })),
    students: [{ ...nobody, tries: [answers], status, held }, nobody, nobody],
  });
  return sameAsToday(CID, QUIZ).students.find(({ id }) => id === SIDS[0]);
}

it('a by-level answer given a level is marked, with its level suggested, not a try where nothing counts', () => {
  const s = oneStudent({ questions: [['byLevel', 2, 0]], level: 3 });
  expect(s).toMatchObject({ state: 'marked', toAssess: null });
  expect(s.levels[0]).toMatchObject({ state: 'level', suggested: { level: 3, words: 'Proficient' } });
});

it('nothing counts only where every question is out: not for questions worth no points', () => {
  expect(oneStudent({ questions: [['choice', 0, 0]] }).state).toBe('marked');
  expect(oneStudent({ questions: [['choice', 2, 0, { for_everyone: 'dropped' }]] }).state).toBe('nothingCounts');
});

it('on a points quiz of one by-level answer, it is the one to assess, until a score is saved', () => {
  const quiz = { questions: [['byLevel', 2, 0]], scoreMode: 'points' };
  expect(oneStudent(quiz)).toMatchObject({ state: 'waiting', toAssess: { id: U(100), number: 1 }, total: '' });
  const held = { level: 3, mod: 0, part: 0.5, outOf: null };
  expect(oneStudent({ ...quiz, held })).toMatchObject({
    state: 'marked',
    toAssess: null,
    score: { saved: { score: '1' } },
  });
});

it('one marked Missing who sent it is set aside, with the total still to show; one Excused has none', () => {
  const questions = [0, 0, 1].map(which => ['choice', 2, which]);
  expect(oneStudent({ questions, status: 'NS' })).toMatchObject({
    isSetAside: true,
    status: 'missing',
    total: '4 / 6',
  });
  expect(oneStudent({ questions, status: 'EXC' })).toMatchObject({ isSetAside: true, status: 'excused', total: '' });
});

it('a level says nothing was sent, for a student who sent nothing', () => {
  oneStudent({ questions: [0, 0, 1].map(which => ['choice', 2, which]) });
  const [sent, none] = readQuiz(CID, QUIZ).students.toSorted((a, b) => b.tries.length - a.tries.length);
  expect(sent.levels.map(({ state }) => state)).toEqual(['level', 'tooFew']);
  expect(none.levels.map(({ state }) => state)).toEqual(['notSent', 'notSent']);
});
