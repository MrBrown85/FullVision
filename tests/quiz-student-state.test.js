/**
 * What one student's quiz comes to (data-api/quizzes.ts readQuiz): marked, still to assess, set aside, or with nothing
 * that counts, and what is suggested for each competency.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FROZEN_AT } from './helpers/golden-grades.js';
import { clearClass, seedClass, U } from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { readQuiz } from '../data-api/quizzes.ts';

const { isDemoMode } = window;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
});
afterEach(() => {
  vi.useRealTimers();
  window.isDemoMode = isDemoMode;
  clearClass(CID);
  localStorage.clear();
});

const CID = U(1);
const QUIZ = U(2);
const [T1, T2] = [U(41), U(42)];
const SIDS = [11, 12, 13].map(U);
const C = ['a', 'b', 'c'];
const choices = C.map(id => ({ id, text: `Choice ${id}` }));
const LEVELS = ['One', 'Two', 'Three', 'Four'];

/* Each kind: its key and what a student may answer. */
const KINDS = {
  choice: { more: { choices }, key: [['a']], said: [['a'], ['b'], []] },
  byLevel: { kind: 'text', more: { body: { levels: LEVELS } }, key: [null], said: ['Because.', ''] },
};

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
}

/* What that student's work comes to. */
function comesTo(made, expected) {
  oneStudent(made);
  noteChoice();
  expect(readQuiz(CID, QUIZ).students.find(({ id }) => id === SIDS[0])).toMatchObject(expected);
}
const THREE_CHOICES = [0, 0, 1].map(which => ['choice', 2, which]);

it('a by-level answer given a level is marked, with its level suggested, not a try where nothing counts', () => {
  comesTo(
    { questions: [['byLevel', 2, 0]], level: 3 },
    {
      state: 'marked',
      toAssess: null,
      levels: [{ state: 'level', suggested: { level: 3, words: 'Proficient' } }, {}],
    },
  );
});

it('nothing counts only where every question is out: not for questions worth no points', () => {
  comesTo({ questions: [['choice', 0, 0]] }, { state: 'marked' });
  comesTo({ questions: [['choice', 2, 0, { for_everyone: 'dropped' }]] }, { state: 'nothingCounts' });
});

it('on a points quiz of one by-level answer, it is the one to assess, until a score is saved', () => {
  const quiz = { questions: [['byLevel', 2, 0]], scoreMode: 'points' };
  comesTo(quiz, { state: 'waiting', toAssess: { id: U(100), number: 1 }, total: '' });
  const held = { level: 3, mod: 0, part: 0.5, outOf: null };
  comesTo({ ...quiz, held }, { state: 'marked', toAssess: null, score: { saved: { score: '1' } } });
});

it('one marked Missing who sent it is set aside, with the total still to show; one Excused has none', () => {
  const questions = THREE_CHOICES;
  comesTo({ questions, status: 'NS' }, { isSetAside: true, status: 'missing', total: '4 / 6' });
  comesTo({ questions, status: 'EXC' }, { isSetAside: true, status: 'excused', total: '' });
});

it('a level says nothing was sent, for a student who sent nothing', () => {
  comesTo({ questions: THREE_CHOICES }, { levels: [{ state: 'level' }, { state: 'tooFew' }] });
  const none = readQuiz(CID, QUIZ).students.find(({ tries }) => !tries.length);
  expect(none.levels.map(({ state }) => state)).toEqual(['notSent', 'notSent']);
});
