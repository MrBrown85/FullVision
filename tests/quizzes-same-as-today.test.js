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
  const tags = all(
    li,
    '.quiz-grade-qscore .quiz-tag, .quiz-grade-qscore .quiz-grade-chip, .quiz-grade-qscore .quiz-lv',
  );
  return {
    prompt: text(li.querySelector('.quiz-grade-qtext')),
    mark: li.querySelector('.quiz-mk')?.getAttribute('aria-label') ?? '',
    figure: [...tags, ...all(li, '.quiz-grade-qfig')].map(text).join(' '),
    said: said ? text(said) : 'Left Blank',
    right,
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
const kindOf = isSaved => (isSaved ? 'saved' : 'suggested');

function figureOf({ result, points, levelName, isFullPoints }) {
  if (result === 'waiting') return 'To Assess';
  if (result === 'out') return 'Doesn’t Count';
  return result === 'level' ? levelName : (isFullPoints ? 'Full Points for Everyone ' : '') + points;
}

function answerWords(isComplete) {
  return ({ number, prompt, said, mark }) => ({
    prompt: `Question ${number} ${prompt}`,
    mark: isComplete ? '' : mark.result === 'level' ? mark.levelName : MARKS[mark.result],
    figure: isComplete ? '' : figureOf(mark),
    said: said.replace(/\s+/g, ' ') || (isComplete ? 'Left Blank' : 'No answer'),
    right: isComplete ? '' : mark.rightAnswer,
  });
}

function listFigure(s) {
  if (STATUS[s.status]) return STATUS[s.status];
  if (s.writesLater) return s.writesLater;
  if (!s.tries.length) return s.isReopened ? 'Reopened' : s.isAnswering ? 'Answering Now' : 'Not Sent';
  if (s.complete?.blanks && !s.complete.isSaved) return `${s.complete.blanks} Blank${s.complete.blanks > 1 ? 's' : ''}`;
  if (s.complete) return s.complete.isComplete ? 'Complete' : 'Incomplete';
  return s.score ? `${s.score.score} / ${s.score.outOf}` : 'To Assess';
}

function doorSays({ scoring, counts }, s) {
  const isOpen = s.tries.length > 0 && !STATUS[s.status];
  const toAssess = s.toAssess ? `Assess Question ${s.toAssess.number}` : 'Assess Question 0';
  const { score } = s;
  const level = l =>
    [
      l.name,
      l.state === 'waiting' ? toAssess + l.words : l.level ? `${l.words} ${kindOf(l.isSaved)}` : '',
      l.state === 'tooFew' ? 'Too Few Questions' : l.evidence,
    ].join('|');
  const total = scoring === 'points' ? score && `${score.score} / ${score.outOf} · ${score.percent}` : s.total;
  const isFigure = scoring === 'levels' && s.tries.length > 0 && !STATUS[s.status];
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
          ? `${score.score}/ ${score.outOf}${score.percent} ${kindOf(score.isSaved)}`
          : toAssess,
    complete:
      isOpen && s.complete ? `${s.complete.isComplete ? 'Complete' : 'Incomplete'} ${kindOf(s.complete.isSaved)}` : '',
    answers: isOpen ? s.tries.find(t => t.number === s.firstTry).answers.map(answerWords(scoring === 'complete')) : [],
  };
}

/* An answer kept as '' or null is blank. Today's card draws nothing for one, "null" for the other, or "No answer". */
const blankSaid = (answers, { scoring }) =>
  answers.map(a => ({
    ...a,
    said: ['', 'null', 'No answer'].includes(a.said) ? (scoring === 'complete' ? 'Left Blank' : 'No answer') : a.said,
  }));

function sameAsToday(cid, aid) {
  noteChoice(); // the test changed the data itself
  const quiz = readQuiz(cid, aid);
  for (const s of quiz.students) {
    const today = drawn(cid, aid, s.id);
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
            seen.saved += s.levels.filter(l => l.isSaved).length + Number(s.score?.isSaved ?? 0);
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
    said: [{ x: 'sun', y: 'water' }, { x: 'sun', y: '' }, { x: 'moon' }],
  },
  match: {
    more: { choices, body: { items } },
    key: [{ x: 'a', y: 'b' }],
    said: [{ x: 'a', y: 'b' }, { x: 'b', y: 'b' }, { x: 'a' }],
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
/* One answer, by its place in the quiz: which of the kind's answers, or none, and what the teacher did with it. */
const given = fc.record({
  which: fc.option(fc.nat(3), { freq: 6 }),
  points: fc.constantFrom(null, null, 0, 0.5, 1, 5),
  level: fc.constantFrom(null, 1, 2, 3, 4),
  reason: fc.constantFrom(null, null, null, null, 'out', 'right', 'changed', 'answer'),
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
      quiz: { ...QuizData.defaults(), tries: made.tries, counts: made.counts },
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
        count('saved', s.levels.some(l => l.isSaved) || s.score?.isSaved || s.complete?.isSaved);
        count(
          'suggested',
          s.levels.some(l => l.level && !l.isSaved),
        );
        count(
          'too few',
          s.levels.some(l => l.state === 'tooFew'),
        );
        count('writes later', s.writesLater);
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
  expect(Object.keys(often)).toHaveLength(13);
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
      return `${li.querySelector('.quiz-mk').getAttribute('aria-label')}, ${figure.replace(/ points?$/, '')}`;
    });
    return [tab, ...answers];
  });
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
    return [`Try ${number} · ${points}`, ...answers.map(({ mark }, i) => say(mark, i))];
  };

it('each of several tries has the points and marks today’s Results Screen gives it', async () => {
  let tries = 0;
  await fc.assert(
    fc.asyncProperty(madeUp, async made => {
      seed(made);
      noteChoice();
      const quiz = readQuiz(CID, QUIZ);
      const worth = made.questions.filter(q => !q.archived_at).map(q => q.points);
      QuizResults.open(CID, QUIZ);
      await settle();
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
