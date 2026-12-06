/**
 * A quiz in To Grade, the review's cases (Quiz Answers Board, G6b): two tries under Best and Latest, a
 * reopened try, a returned student with and without a new try, a Text answer waiting on an earlier try, the
 * stack's counts agreeing with To Grade, and GraderQuiz.load's call count (offline, probe failed, Demo Mode,
 * the limits).
 *
 * Decided by call 2 ("until every sent answer is assessed and its levels confirmed"): a Text answer waiting
 * on ANY sent try keeps the student in To Grade, even when a later try counts. That is also what the results
 * screen's own toAssess adds up.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedClass, clearClass } from './helpers/pin-save-paths.js';

const CID = 'quiz-review';
const T1 = 'qr-t1';
const QZ = 'qr-quiz';
const sid = n => 'qr-' + n.toLowerCase();

let n = 0;
const uuid = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
const choice = () => {
  const choices = [0, 1, 2].map(() => ({ id: uuid(), text: 'Choice ' + n }));
  return {
    kind: 'choice',
    prompt: 'Pick one ' + n,
    multiple: false,
    points: 1,
    tag_id: T1,
    choices,
    key: { answer: [choices[0].id], tolerance: null, why: null },
  };
};
const textQ = () => ({
  kind: 'text',
  prompt: 'Why?',
  multiple: false,
  points: 2,
  tag_id: T1,
  key: { answer: null, tolerance: null, why: null },
});

let qs;
function seed(settings) {
  localStorage.clear();
  clearClass(CID);
  seedClass(CID, {
    students: ['Ava', 'Ben'].map((name, i) => ({ id: sid(name), firstName: name, lastName: 'L' + i })),
    learningMaps: {
      subjects: [],
      sections: [{ id: 'qr-s1', name: 'Q', tags: [{ id: T1, label: 'Q', code: 'QP1', text: 'Ask' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: QZ, title: 'Check', tagIds: [T1], date: '2026-11-10', type: 'summative' }],
    scores: {},
    statuses: {},
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  localStorage.setItem('fv-build-quizCard', '1');
  const saved = _quizDemoSave(
    CID,
    QZ,
    Object.assign(quizDefaults(), settings, {
      updated_at: null,
      questions: [choice(), choice(), choice(), textQ()],
    }),
    [T1],
  );
  expect(saved.ok).toBe(true);
  qs = saved.quiz.questions;
}

const tryOf = (k, given) => ({
  attempt_id: uuid(),
  try: k,
  started_at: '2026-11-1' + k + 'T18:00:00.000Z',
  sent_at: '2026-11-1' + k + 'T18:20:00.000Z',
  reopened_at: null,
  question_order: { questions: qs.map(x => x.id), choices: {} },
  marked: null,
  marked_at: null,
  answers: qs.map(q =>
    Object.assign(
      { question_id: q.id, saved_at: '2026-11-1' + k + 'T18:10:00.000Z', given_points: null, note: null },
      q.kind === 'text' ? { answer: 'Because.', given_points: given } : { answer: q.key.answer.slice() },
    ),
  ),
});
const seedTries = byName => {
  const out = {};
  Object.keys(byName).forEach(name => (out[sid(name)] = { tries: byName[name] }));
  expect(saveDemoQuizTriesSeed(CID, QZ, out)).toBe(true);
};
// A try sent later, as a student's reopened or next try arrives.
function addTry(name, t) {
  const all = JSON.parse(localStorage.getItem('gb-quiz-tries-' + CID));
  all[QZ][sid(name)].tries.push(t);
  localStorage.setItem('gb-quiz-tries-' + CID, JSON.stringify(all));
}
const textId = () => QuizData.get(CID, QZ).questions.find(q => q.kind === 'text').id;
const confirm = () => {
  const m = QuizResults.model(CID, QZ);
  return Grader.confirmQuiz(CID, QZ, GraderWork.quizConfirmPlan(CID, QZ, QuizResults.confirmRows(m)));
};
const idle = () => Promise.resolve();
const waitingIds = () => GraderWork.workCounts(CID, QZ).ids.tograde;

let wasDemo;
beforeEach(() => {
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
});
afterEach(() => {
  window.isDemoMode = wasDemo;
  clearClass(CID);
  localStorage.clear();
  vi.useRealTimers();
});

describe('two tries', () => {
  it('Latest: a newer try with the same marking is still unconfirmed, and reads Changed until its own Confirm', async () => {
    seed({ tries: 0, counts: 'latest' });
    seedTries({ Ava: [tryOf(1, 2)] });
    confirm();
    await idle();
    expect(waitingIds()).toEqual([]);
    addTry('Ava', tryOf(2, 2));
    await idle();
    // Confirmed means the try that counts was confirmed: both markings are the same, but try 1 is not the try that counts.
    expect(QuizResults.model(CID, QZ).students[0].changedSince).toBe(true);
    // Confirm marks only the counted try, so try 2 waits for its own Confirm.
    expect(waitingIds()).toEqual([sid('Ava')]);
    confirm();
    await idle();
    expect(waitingIds()).toEqual([]);
    expect(QuizTries.get(CID, QZ).students[0].tries.map(t => !!t.marked)).toEqual([false, true]);
    expect(QuizResults.model(CID, QZ).students[0].changedSince).toBe(false);
  });

  it('Best: a Text answer waiting on either try holds the student', async () => {
    seed({ tries: 2, counts: 'best' });
    seedTries({ Ava: [tryOf(1, null), tryOf(2, 2)] });
    expect(waitingIds()).toEqual([sid('Ava')]);
    QuizTries.mark(CID, QZ, QuizTries.get(CID, QZ).students[0].tries[0].attempt_id, textId(), 1, null);
    await idle();
    // Assessed, not confirmed.
    expect(waitingIds()).toEqual([sid('Ava')]);
    confirm();
    await idle();
    expect(waitingIds()).toEqual([]);
  });

  it('Latest: a Text answer waiting on an earlier try counts, and toAssess is the results screen’s own', async () => {
    seed({ tries: 0, counts: 'latest' });
    seedTries({ Ava: [tryOf(1, null), tryOf(2, 2)] });
    confirm();
    await idle();
    expect(waitingIds()).toEqual([sid('Ava')]);
    expect(GraderQuiz.work(CID, QZ).toAssess).toBe(QuizResults.model(CID, QZ).toAssess);
    expect(GraderQuiz.work(CID, QZ).toAssess).toBe(1);
  });
});

describe('a reopened try', () => {
  it('sent again with a Text answer waiting counts, even when the earlier try was confirmed', async () => {
    seed({ tries: 1, counts: 'best' });
    seedTries({ Ava: [tryOf(1, 2)] });
    confirm();
    await idle();
    expect(waitingIds()).toEqual([]);
    addTry('Ava', Object.assign(tryOf(2, null), { reopened_at: '2026-11-12T08:00:00.000Z' }));
    await idle();
    expect(waitingIds()).toEqual([sid('Ava')]);
    expect(GraderQuiz.work(CID, QZ)).toMatchObject({ sent: 1, toAssess: 1, sids: [sid('Ava')] });
  });
});

describe('a returned student', () => {
  async function returned() {
    seed({ tries: 0, counts: 'latest' });
    seedTries({ Ava: [tryOf(1, 2)], Ben: [tryOf(1, 2)] });
    confirm();
    Grader.returnGrades(CID, QZ, [sid('Ava'), sid('Ben')]);
    await idle();
    expect(GradeState.stateOf(CID, sid('Ava'), QZ)).toBe(GradeState.RETURNED);
  }

  it('with nothing new is not counted anywhere: not To Grade, not the stack, not the Inbox', async () => {
    await returned();
    expect(waitingIds()).toEqual([]);
    const w = GraderQuiz.work(CID, QZ);
    expect(w).toMatchObject({ sent: 0, toAssess: 0, sids: [] });
    expect(GraderQuiz.waitingInClass(CID)).toBe(false);
    expect(DashInboxQueue.build(CID, {}).stacks).toEqual([]);
  });

  it('with a new try counts, and the stack agrees with the corner number', async () => {
    await returned();
    addTry('Ava', tryOf(2, null));
    await idle();
    expect(waitingIds()).toEqual([sid('Ava')]);
    const stack = DashInboxQueue.build(CID, {}).stacks[0];
    expect(stack.tograde).toBe(1);
    expect(stack.quiz).toMatchObject({ sent: 1, toAssess: 1, waiting: 1 });
  });
});

/* ── GraderQuiz.load ─────────────────────────────────────────────── */

const CLASSES = ['la', 'lb', 'lc', 'ld', 'le'];
const PIECES = 30;
const pid = (c, i) => '1' + String(CLASSES.indexOf(c)) + String(i).padStart(6, '0') + '-0000-4000-8000-000000000000';

describe('GraderQuiz.load', () => {
  let loads;
  let tries;
  let quizzes; // aids that have a quiz
  let spies;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-20T09:00:00Z'));
    localStorage.clear();
    localStorage.setItem('fv-build-quizCard', '1');
    GraderQuiz.forget();
    loads = 0;
    tries = 0;
    quizzes = new Set([pid('la', 3), pid('lb', 4)]);
    CLASSES.forEach(c =>
      seedClass(c, {
        students: [],
        assessments: Array.from({ length: PIECES }, (_, i) => ({
          id: pid(c, i),
          title: 'P' + i,
          tagIds: [],
          date: '2026-10-' + String(i + 1).padStart(2, '0'),
          type: 'formative',
        })),
        courseConfigs: { student_page_enabled: true },
      }),
    );
    spies = [
      vi.spyOn(QuizData, 'onServer').mockReturnValue(true),
      vi.spyOn(QuizData, 'probe').mockResolvedValue(true),
      vi.spyOn(QuizData, 'load').mockImplementation(async (cid, aid) => {
        loads++;
        return { quiz: quizzes.has(aid) ? { tries: 1 } : null, questions: [], archived: [] };
      }),
      vi.spyOn(QuizTries, 'load').mockImplementation(async () => {
        tries++;
        return { students: [] };
      }),
    ];
  });
  afterEach(() => {
    spies.forEach(s => s.mockRestore());
    CLASSES.forEach(clearClass);
  });
  const settle = async () => {
    for (let i = 0; i < 400; i++) await Promise.resolve();
  };
  const sweep = async () => {
    CLASSES.forEach(c => GraderQuiz.load(c));
    await settle();
  };
  const minutes = m => vi.setSystemTime(new Date(Date.now() + m * 60000));

  it('first load asks the newest 20 pieces of each class, then the rest a minute later; nothing is asked twice', async () => {
    await sweep();
    expect(loads).toBe(5 * 20);
    await sweep();
    // Within the minute: nothing new, no pieces asked again.
    expect(loads).toBe(5 * 20);
    minutes(1.1);
    await sweep();
    expect(loads).toBe(5 * PIECES);
  });

  it('afterwards a sweep costs the 2 quizzes and a slow round of 5 pieces a class, never every piece', async () => {
    await sweep();
    minutes(1.1);
    await sweep();
    expect(loads).toBe(150);
    // Three minutes on: the two quizzes (and their tries), and a round of 5 pieces a class.
    minutes(3.1);
    loads = 0;
    tries = 0;
    await sweep();
    expect(loads).toBe(2 + 5 * 5);
    expect(tries).toBe(2);
    // A minute later nothing is due.
    minutes(1);
    loads = 0;
    await sweep();
    expect(loads).toBe(0);
    // Two minutes after that the quizzes again, and the round once three minutes have passed.
    minutes(2.1);
    loads = 0;
    await sweep();
    expect(loads).toBe(2 + 5 * 5);
  });

  it('is remembered across page loads: a new page asks the quizzes and one slow round, not every piece', async () => {
    await sweep();
    minutes(1.1);
    await sweep();
    GraderQuiz.forget();
    loads = 0;
    minutes(5);
    await sweep();
    expect(loads).toBe(2 + 5 * 5);
  });

  it('keeps nothing from an offline read, and asks again', async () => {
    QuizData.load.mockImplementation(async () => {
      loads++;
      return null;
    });
    await sweep();
    expect(JSON.parse(localStorage.getItem('fv-quiz-seen-la') || '{}')).toEqual({});
    minutes(1.1);
    loads = 0;
    await sweep();
    expect(loads).toBe(5 * 20);
  });

  it('asks nothing where the probe says the server keeps no quizzes, or the class is in Demo Mode', async () => {
    QuizData.probe.mockResolvedValue(false);
    await sweep();
    expect(loads).toBe(0);
    QuizData.probe.mockResolvedValue(true);
    QuizData.onServer.mockReturnValue(false);
    await sweep();
    expect(loads).toBe(0);
  });

  it('asks nothing when the probe fails', async () => {
    QuizData.probe.mockRejectedValue(new Error('down'));
    await sweep();
    expect(loads).toBe(0);
  });

  it('is not started by the app icon’s count', async () => {
    const count = AppBadgeTeacher.toGrade();
    await settle();
    expect(loads).toBe(0);
    expect(count === null || typeof count === 'number').toBe(true);
  });
});
