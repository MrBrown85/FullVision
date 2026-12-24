/**
 * Asking for a quiz's answers (data-api/quizLoads.ts): what each answer says, that a screen never has one quiz's
 * questions with another reading's answers, that no older answer lands on a newer one, how many are asked for at once,
 * and exactly what is written.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { clearClass, seedClass, serverSaysStudentPageOn, settle, signIn, U } from './helpers/pin-save-paths.js';
import { noteChoice, onChange } from '../data-api/changes.ts';
import { loadEveryQuiz, loadQuizAnswers } from '../data-api/quizLoads.ts';
import { readQuiz } from '../data-api/quizzes.ts';
import { lookForQuizzes } from '../data-api/waiting.ts';

const [CID, OTHER_CLASS] = [U(1), U(9)];
const [QUIZ, SECOND, DRAFT, NONE] = [2, 3, 4, 5].map(U);
const [AVA, TAG, Q1, PROBE] = [U(11), U(41), U(61), U(0)];
const NOT_FOUND = { data: null, error: { code: 'P0002', message: 'not found' } };
const OFFLINE = { data: null, error: { code: '504', message: 'offline' } };
const isDemoMode = window.isDemoMode;

let session;
let hours = 0;
/* What the server says of each quiz: a reply, or a promise of one. */
let quizzes;
let tries;
let news;
let stop;

const quizOf = (prompt, more = {}) => ({
  data: {
    quiz: { ...QuizData.defaults(), updated_at: '2026-11-01T18:00:00Z' },
    questions: [{ id: Q1, position: 1, kind: 'text', prompt, points: 2, tag_id: TAG, key: { answer: null }, ...more }],
    archived: [],
  },
  error: null,
});
const noQuiz = { data: { quiz: null, questions: [] }, error: null };
const triesOf = answer => ({
  data: {
    students: [
      {
        enrollment_id: AVA,
        sent: 1,
        tries: [{ attempt_id: U(71), try: 1, sent_at: '2026-11-02T18:00:00Z', answers: [{ question_id: Q1, answer }] }],
      },
    ],
  },
  error: null,
});
const saidIn = (aid, cid = CID) => {
  const quiz = readQuiz(cid, aid);
  return quiz && quiz.students[0].tries[0].answers.map(({ prompt, said }) => `${prompt}: ${said}`)[0];
};
const later = () => {
  let arrive;
  const promise = new Promise(resolve => (arrive = resolve));
  return Object.assign(promise, { arrive });
};
const names = () => session.sent().map(([name, { p_assessment_id: id }]) => (id === PROBE ? 'probe' : name));
const askedOf = name =>
  session.sent().flatMap(([each, { p_assessment_id: id }]) => (each === name && id !== PROBE ? [id] : []));

function seedOne(cid, assessments) {
  seedClass(cid, {
    students: [{ id: AVA, firstName: 'Ava', lastName: 'Lee' }],
    learningMaps: { subjects: [], sections: [{ id: U(51), name: 'G', tags: [{ id: TAG, label: 'Ask', text: '' }] }] },
    assessments,
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  serverSaysStudentPageOn(cid, true);
  _classFresh[cid] = true; // its load has ended, and well
}
const piece = (id, more) => ({ id, title: id, tagIds: [TAG], date: '2026-11-01', isDraft: false, ...more });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  hours += 1; // what an earlier test read is long ago
  vi.setSystemTime(new Date(new Date(FROZEN_AT).getTime() + hours * 3_600_000));
  window.isDemoMode = () => false;
  session = signIn();
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
  seedOne(CID, [piece(QUIZ), piece(SECOND), piece(DRAFT, { isDraft: true }), piece(NONE)]);
  [_quizProbe, _qtHeld] = [{}, {}];
  for (const id of Object.keys(_quizHeld)) delete _quizHeld[id];
  quizzes = { [QUIZ]: quizOf('First'), [SECOND]: quizOf('Second'), [NONE]: noQuiz };
  tries = { [QUIZ]: triesOf('one'), [SECOND]: triesOf('two') };
  session.fake.on('list_quiz', p => quizzes[p.p_assessment_id] ?? NOT_FOUND);
  session.fake.on('list_quiz_tries', p => tries[p.p_assessment_id] ?? NOT_FOUND);
  session.fake.on('list_quiz_written', () => ({ data: {}, error: null }));
  noteChoice();
  news = [];
});
afterEach(() => {
  stop?.();
  stop = undefined;
  session.signOut();
  vi.useRealTimers();
  window.isDemoMode = isDemoMode;
  window.__FV_CLASS_BUNDLE = false; // as tests/setup.js has it
  for (const cid of [CID, OTHER_CLASS]) {
    serverSaysStudentPageOn(cid, false);
    clearClass(cid);
    delete _loadError[cid];
    delete _refreshState[cid];
    for (const aid of [QUIZ, SECOND]) QuizWritten.setRecord(cid, aid, {}, true);
    delete _workServer[cid];
    _workChanged(cid);
  }
  localStorage.clear();
});

/* What a screen that hears of every change would have shown, one after another. */
async function watch(aid) {
  await settle();
  stop = onChange(({ data }) => data && news.push(saidIn(aid)));
}

describe('what an ask answers', () => {
  it('here: each thing asked for once, and the screen told; the read stays the same object until something changes', async () => {
    expect(readQuiz(CID, QUIZ)).toBeNull();
    await watch(QUIZ);
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('here');
    await settle();
    expect(news).toEqual(['First: one']);
    expect(names().sort()).toEqual(['list_quiz', 'list_quiz_tries', 'list_quiz_written', 'probe']);
    expect(readQuiz(CID, QUIZ)).toBe(readQuiz(CID, QUIZ));
  });

  it('here, in Demo Mode, with nothing sent', async () => {
    session.signOut();
    window.isDemoMode = () => true;
    const cid = loadDemoClass({ quizzes: true });
    applyDemoStudentPage();
    await expect(loadQuizAnswers(cid, 'sci8-quiz-plant-growth')).resolves.toBe('here');
    expect(readQuiz(cid, 'sci8-quiz-plant-growth').students.length).toBeGreaterThan(5);
    expect(session.sent()).toEqual([]);
    await expect(loadQuizAnswers(cid, 'sci8a1')).resolves.toBe('no quiz');
    COURSES[cid].gradingSystem = 'proficiency';
  });

  it('why there is nothing, and only what is known: a draft, another class’s, not sent up, no quiz', async () => {
    seedOne(OTHER_CLASS, [piece(U(8))]);
    _cache.assessments[CID].push(piece('a1local'));
    noteChoice();
    // This device has the draft's quiz, from writing it.
    _quizHeld[DRAFT] = quizOf('Draft').data;
    _qtHeld[DRAFT] = { students: [] };
    await expect(loadQuizAnswers(CID, DRAFT)).resolves.toBe('draft');
    await expect(loadQuizAnswers(CID, U(8))).resolves.toBe('not in class');
    await expect(loadQuizAnswers(OTHER_CLASS, QUIZ)).resolves.toBe('not in class');
    await expect(loadQuizAnswers(U(99), QUIZ)).resolves.toBe('not loaded');
    await expect(loadQuizAnswers(CID, 'a1local')).resolves.toBe('unsent');
    expect(session.sent()).toEqual([]);
    await expect(loadQuizAnswers(CID, NONE)).resolves.toBe('no quiz');
    for (const aid of [DRAFT, U(8), NONE]) expect(readQuiz(CID, aid)).toBeNull();
  });

  it('off, not failed, for a class that has no quizzes', async () => {
    serverSaysStudentPageOn(CID, false);
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('off');
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    expect(session.sent()).toEqual([]);
    serverSaysStudentPageOn(CID, true);
    quizzes[PROBE] = { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('off');
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    expect(names()).toEqual(['probe']);
  });

  it('failed when the server can’t be reached at all, and here once it can', async () => {
    quizzes[PROBE] = OFFLINE;
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('failed');
    await expect(loadEveryQuiz(CID)).resolves.toBe('failed');
    delete quizzes[PROBE];
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('here');
  });

  it('never here with nothing to show: it was made a draft again on the way', async () => {
    tries[QUIZ] = later();
    const coming = loadQuizAnswers(CID, QUIZ);
    await settle();
    _cache.assessments[CID].find(({ id }) => id === QUIZ).isDraft = true;
    noteChoice();
    tries[QUIZ].arrive(triesOf('one'));
    await expect(coming).resolves.toBe('draft');
    expect(readQuiz(CID, QUIZ)).toBeNull();
  });
});

describe('what the screen has meanwhile', () => {
  beforeEach(() => loadQuizAnswers(CID, QUIZ));

  it('a failure tells nothing and changes nothing', async () => {
    const before = readQuiz(CID, QUIZ);
    await watch(QUIZ);
    quizzes[QUIZ] = OFFLINE;
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('failed');
    quizzes[QUIZ] = quizOf('Edited');
    tries[QUIZ] = OFFLINE;
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('failed');
    await settle();
    expect(news).toEqual([]);
    noteChoice();
    expect(readQuiz(CID, QUIZ)).toEqual(before);
    // Nor does its assessment's total, which saved scores are out of.
    quizzes[QUIZ] = quizOf('Edited', { for_everyone: 'dropped' });
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('failed');
    expect(saidIn(QUIZ)).toBe('First: one');
    expect(_cache.assessments[CID].find(({ id }) => id === QUIZ).quizDroppedPoints).toBeFalsy();
  });

  it('a failure leaves nothing behind: answers read later by today’s code don’t bring its questions with them', async () => {
    quizzes[QUIZ] = quizOf('Edited');
    tries[QUIZ] = OFFLINE;
    await loadQuizAnswers(CID, QUIZ);
    tries[QUIZ] = triesOf('two');
    await QuizTries.load(CID, QUIZ);
    noteChoice();
    expect(saidIn(QUIZ)).toBe('First: two');
  });

  it('a quiz edited elsewhere changes with its answers, never before or after them', async () => {
    const written = later();
    await watch(QUIZ);
    // It is dropped too, which the data layer tells of by itself while the answers are still to come.
    quizzes[QUIZ] = quizOf('Edited', { for_everyone: 'dropped' });
    tries[QUIZ] = later();
    session.fake.on('list_quiz_written', () => written);
    const coming = loadQuizAnswers(CID, QUIZ);
    await settle();
    noteChoice();
    expect(saidIn(QUIZ)).toBe('First: one');
    tries[QUIZ].arrive(triesOf('two'));
    await settle();
    noteChoice();
    expect(saidIn(QUIZ)).toBe('First: one');
    written.arrive({ data: {}, error: null });
    await expect(coming).resolves.toBe('here');
    await settle();
    expect(news.at(-1)).toBe('Edited: two');
    noteChoice();
    expect(saidIn(QUIZ)).toBe('Edited: two');
  });

  it('a question dropped elsewhere never has what is suggested out of another total', async () => {
    const ask = (id, more) => ({
      id,
      position: 1,
      kind: 'true_false',
      prompt: 'So?',
      points: 5,
      tag_id: TAG,
      key: { answer: true },
      ...more,
    });
    const quizWith = more => {
      const quiz = quizOf('');
      quiz.data.questions = [ask(Q1), ask(U(62), more)];
      return quiz;
    };
    const both = triesOf(true);
    both.data.students[0].tries[0].answers.push({ question_id: U(62), answer: true });
    Object.assign(
      _cache.assessments[CID].find(({ id }) => id === QUIZ),
      { scoreMode: 'points', maxPoints: 10 },
    );
    [quizzes[QUIZ], tries[QUIZ]] = [quizWith({}), both];
    await loadQuizAnswers(CID, QUIZ);
    const suggested = () => {
      noteChoice();
      const { score, outOf, percent } = readQuiz(CID, QUIZ).students[0].score.suggested;
      return `${score}/${outOf} ${percent}`;
    };
    expect(suggested()).toBe('10/10 100%');
    quizzes[QUIZ] = quizWith({ for_everyone: 'dropped' });
    tries[QUIZ] = later();
    const coming = loadQuizAnswers(CID, QUIZ);
    await settle();
    expect(suggested()).toBe('10/10 100%');
    tries[QUIZ].arrive(OFFLINE);
    await expect(coming).resolves.toBe('failed');
    expect(suggested()).toBe('10/10 100%');
    tries[QUIZ] = both;
    await loadQuizAnswers(CID, QUIZ);
    expect(suggested()).toBe('5/5 100%');
  });

  it('a quiz saved here on the way stays, over an older one the server sends again', async () => {
    tries[QUIZ] = later();
    const coming = loadQuizAnswers(CID, QUIZ);
    await settle();
    const saved = quizOf('Saved here').data;
    saved.quiz.updated_at = '2026-11-01T18:00:09Z';
    _quizHeld[QUIZ] = saved;
    tries[QUIZ].arrive(triesOf('two'));
    tries[QUIZ] = triesOf('two');
    await expect(coming).resolves.toBe('here');
    expect(saidIn(QUIZ)).toBe('Saved here: two');
  });

  it('a mark given here on the way is asked about again, not put back', async () => {
    tries[QUIZ] = later();
    const coming = loadQuizAnswers(CID, QUIZ);
    await settle();
    _qtHeld[QUIZ].students[0].tries[0].answers[0].given_points = 2;
    const marked = triesOf('one');
    marked.data.students[0].tries[0].answers[0].given_points = 2;
    tries[QUIZ].arrive(triesOf('one'));
    tries[QUIZ] = marked;
    await coming;
    expect(readQuiz(CID, QUIZ).students[0].tries[0].answers[0].mark.points).toBe('2 / 2');
  });

  it('answers read by today’s code on the way don’t keep newer ones from the screen', async () => {
    await watch(QUIZ);
    tries[QUIZ] = later();
    const coming = loadQuizAnswers(CID, QUIZ);
    await settle();
    const first = tries[QUIZ];
    tries[QUIZ] = triesOf('two');
    await QuizTries.load(CID, QUIZ);
    tries[QUIZ] = triesOf('three');
    first.arrive(triesOf('three'));
    await coming;
    await settle();
    expect(news.at(-1)).toBe('First: three');
  });

  it('what comes is held as today’s own loaders hold it', async () => {
    quizzes[QUIZ].data.passages = [{ id: U(81), text: 'Read this' }];
    quizzes[QUIZ].data.pictures = [{ id: U(82) }]; // one this page doesn’t read: the form's next save deletes what isn’t held
    await loadQuizAnswers(CID, QUIZ);
    const held = structuredClone([_quizHeld[QUIZ], _qtHeld[QUIZ]]);
    await QuizData.load(CID, QUIZ);
    await QuizTries.load(CID, QUIZ);
    expect([_quizHeld[QUIZ], _qtHeld[QUIZ]]).toEqual(held);
  });

  it('a quiz removed elsewhere goes from the screen at once', async () => {
    await watch(QUIZ);
    quizzes[QUIZ] = noQuiz;
    await expect(loadQuizAnswers(CID, QUIZ)).resolves.toBe('no quiz');
    await settle();
    expect(news.at(-1)).toBeNull();
  });
});

describe('several asks', () => {
  it('for one quiz are one ask while it is on its way, and neither answers before it comes', async () => {
    tries[QUIZ] = later();
    const answered = [];
    const both = [1, 2].map(n => loadQuizAnswers(CID, QUIZ).then(came => answered.push(`${n} ${came}`)));
    await settle();
    expect(answered).toEqual([]);
    tries[QUIZ].arrive(triesOf('one'));
    await Promise.all(both);
    expect(answered).toEqual(['1 here', '2 here']);
    expect([askedOf('list_quiz'), askedOf('list_quiz_tries')]).toEqual([[QUIZ], [QUIZ]]);
    tries[QUIZ] = triesOf('newer');
    await loadQuizAnswers(CID, QUIZ);
    expect(saidIn(QUIZ)).toBe('First: newer');
  });

  it('for two quizzes land on their own, whichever comes first, and never in another class', async () => {
    seedOne(OTHER_CLASS, [piece(U(8))]);
    tries[QUIZ] = later();
    const first = loadQuizAnswers(CID, QUIZ);
    await settle();
    await expect(loadQuizAnswers(CID, SECOND)).resolves.toBe('here');
    expect([saidIn(QUIZ), saidIn(SECOND)]).toEqual([null, 'Second: two']);
    tries[QUIZ].arrive(triesOf('one'));
    await first;
    expect([saidIn(QUIZ), saidIn(SECOND)]).toEqual(['First: one', 'Second: two']);
    for (const aid of [QUIZ, SECOND, U(8)]) expect(readQuiz(OTHER_CLASS, aid)).toBeNull();
  });

  it('never have more than three on their way, and the one on screen goes before those only counted', async () => {
    const ids = [21, 22, 23, 24, 25].map(U);
    seedOne(
      CID,
      ids.map((id, i) => piece(id, { date: `2026-11-0${9 - i}` })),
    );
    quizzes = Object.fromEntries(ids.map(id => [id, later()]));
    const all = loadEveryQuiz(CID);
    await settle();
    expect(askedOf('list_quiz')).toEqual(ids.slice(0, 3));
    const shown = loadQuizAnswers(CID, ids[4]);
    quizzes[ids[1]].arrive(noQuiz);
    await settle();
    expect(askedOf('list_quiz')).toEqual([...ids.slice(0, 3), ids[4]]);
    for (const id of ids) quizzes[id].arrive(noQuiz);
    await expect(shown).resolves.toBe('no quiz');
    await expect(all).resolves.toBe('here');
    expect(askedOf('list_quiz').sort()).toEqual(ids);
  });
});

it('three asks that are never answered fail in the end, and let the next through', async () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  const ids = [21, 22, 23].map(U);
  seedOne(CID, [piece(QUIZ), ...ids.map(id => piece(id))]);
  for (const id of ids) quizzes[id] = later();
  const stuck = ids.map(id => loadQuizAnswers(CID, id));
  const next = loadQuizAnswers(CID, QUIZ);
  await vi.advanceTimersByTimeAsync(29_000);
  expect(askedOf('list_quiz')).toEqual(ids);
  await vi.advanceTimersByTimeAsync(2_000);
  await expect(Promise.all(stuck)).resolves.toEqual(['failed', 'failed', 'failed']);
  await expect(next).resolves.toBe('here');
  // One that comes after all is too late: a newer ask may have been answered since.
  tries[ids[0]] = triesOf('late');
  quizzes[ids[0]].arrive(quizOf('Late'));
  await vi.advanceTimersByTimeAsync(100);
  expect(readQuiz(CID, ids[0])).toBeNull();
});

describe('every quiz of a class', () => {
  it('says why some may be left out: the class isn’t open, or was closed on the way', async () => {
    await expect(loadEveryQuiz(U(99))).resolves.toBe('not loaded');
    tries[QUIZ] = later();
    const coming = loadEveryQuiz(CID);
    await settle();
    delete _classLoads[CID];
    tries[QUIZ].arrive(triesOf('one'));
    await expect(coming).resolves.toBe('not loaded');
  });

  it('a class still being checked, or whose load failed, may have quizzes that aren’t here', async () => {
    seedOne(CID, []);
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    delete _classFresh[CID];
    window.__FV_CLASS_BUNDLE = true; // as in the app: only then is a class checked
    _refreshState[CID] = { running: later() }; // this device's copy, with the server still to be asked
    await expect(loadEveryQuiz(CID)).resolves.toBe('not loaded');
    delete _refreshState[CID];
    _courseLoadFailed(CID, { message: 'offline' });
    await expect(loadEveryQuiz(CID)).resolves.toBe('not loaded');
    serverSaysStudentPageOn(CID, false); // nor does it say that the class has its Student Page off
    await expect(loadEveryQuiz(CID)).resolves.toBe('not loaded');
  });

  it('says why some may be left out: cloud sync is paused, before or on the way', async () => {
    const paused = is => ([_useSupabase, _supabaseDegraded] = [!is, is]);
    const ids = [21, 22, 23, 24].map(U);
    seedOne(
      CID,
      ids.map(id => piece(id)),
    );
    for (const id of ids) quizzes[id] = later();
    const coming = loadEveryQuiz(CID);
    await settle();
    paused(true);
    for (const id of ids) quizzes[id].arrive(noQuiz);
    await expect(coming).resolves.toBe('paused');
    await expect(loadEveryQuiz(CID)).resolves.toBe('paused');
    await expect(loadQuizAnswers(CID, ids[3])).resolves.toBe('paused');
    paused(false);
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
  });

  it('asks about one that fails once a minute, however often the page draws, and says failed until it is read', async () => {
    const ids = Array.from({ length: 20 }, (_, i) => U(200 + i));
    seedOne(
      CID,
      ids.map(id => piece(id)),
    );
    for (const id of ids) quizzes[id] = OFFLINE;
    for (let draw = 0; draw < 10; draw++) await expect(loadEveryQuiz(CID)).resolves.toBe('failed');
    expect(askedOf('list_quiz')).toHaveLength(20);
    vi.setSystemTime(Date.now() + 60_000);
    for (const id of ids) quizzes[id] = noQuiz;
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    // Known to have none, and then asked again in vain.
    vi.setSystemTime(Date.now() + 3 * 60_000);
    for (const id of ids) quizzes[id] = OFFLINE;
    await expect(loadEveryQuiz(CID)).resolves.toBe('failed');
    await expect(loadEveryQuiz(CID)).resolves.toBe('failed');
    // Try Again asks for those at once, and for no other.
    for (const id of ids) quizzes[id] = noQuiz;
    session.since();
    await expect(loadEveryQuiz(CID, true)).resolves.toBe('here');
    expect(session.since()).toHaveLength(5);
  });

  /* As many pieces, the newest first, each with no quiz. No other test's ids: the page knows those. */
  const manyOf = (cid, from, howMany) => {
    const ids = Array.from({ length: howMany }, (_, i) => U(from + i));
    seedOne(cid, ids.map((id, i) => piece(id, { date: `2026-${i < 20 ? 11 : 10}-01` })).reverse());
    for (const id of ids) quizzes[id] = noQuiz;
    return ids;
  };

  it('asks about twenty new pieces a minute, the newest first, and says the rest are not asked yet', async () => {
    const ids = manyOf(CID, 400, 21);
    const [first, again] = [loadEveryQuiz(CID), loadEveryQuiz(CID)];
    await expect(first).resolves.toBe('not asked yet');
    await expect(again).resolves.toBe('not asked yet');
    expect(askedOf('list_quiz').sort()).toEqual(ids.slice(0, 20));
    vi.setSystemTime(Date.now() + 59_000);
    await expect(loadEveryQuiz(CID, true)).resolves.toBe('not asked yet');
    expect(askedOf('list_quiz')).toHaveLength(20);
    vi.setSystemTime(Date.now() + 1_000);
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    expect(askedOf('list_quiz').slice(20)).toEqual([ids[20]]);
  });

  it('asks about twenty new pieces of each class, not twenty between them', async () => {
    const [ids, others] = [manyOf(CID, 500, 21), manyOf(OTHER_CLASS, 600, 21)];
    await expect(Promise.all([loadEveryQuiz(CID), loadEveryQuiz(OTHER_CLASS)])).resolves.toEqual([
      'not asked yet',
      'not asked yet',
    ]);
    expect(askedOf('list_quiz').sort()).toEqual([...ids.slice(0, 20), ...others.slice(0, 20)]);
  });

  it('new pieces that fail don’t keep the older ones from their turn', async () => {
    const ids = manyOf(CID, 700, 40);
    for (const id of ids.slice(0, 20)) quizzes[id] = OFFLINE;
    await expect(loadEveryQuiz(CID)).resolves.toBe('failed');
    vi.setSystemTime(Date.now() + 60_000);
    await expect(loadEveryQuiz(CID)).resolves.toBe('failed');
    expect(askedOf('list_quiz').sort()).toEqual(ids);
  });

  it('a full device is no save problem: which pieces have a quiz is not the teacher’s work', async () => {
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(key => {
      if (/^fv-quiz-seen-/.test(key)) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    });
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    setItem.mockRestore();
    expect(getSaveProblem()).toBeFalsy();
  });

  it('leaves out drafts and what students send work to, and asks again only after a while', async () => {
    _cache.assessments[CID].push(piece(U(6)), piece(U(7), { scoreMode: 'dibels' }));
    _workServer[CID] = {
      course: { send_work: true },
      assessments: [{ id: U(6), students_send: 'photos' }],
      submissions: [],
    };
    _workChanged(CID);
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    expect(new Set(askedOf('list_quiz'))).toEqual(new Set([QUIZ, SECOND, NONE]));
    expect(askedOf('list_quiz_tries').sort()).toEqual([QUIZ, SECOND]);
    expect([saidIn(QUIZ), saidIn(SECOND)]).toEqual(['First: one', 'Second: two']);
    session.since();
    await loadEveryQuiz(CID);
    expect(session.since()).toEqual([]);
    vi.setSystemTime(Date.now() + 2 * 60_000);
    await loadEveryQuiz(CID);
    expect(new Set(session.since().map(([, { p_assessment_id: id }]) => id))).toEqual(new Set([QUIZ, SECOND]));
    vi.setSystemTime(Date.now() + 60_000);
    await loadEveryQuiz(CID); // one with no quiz may have been given one since
    expect(session.since().map(([, { p_assessment_id: id }]) => id)).toEqual([NONE]);
  });

  it('is what the Gradebook asks for to count what waits', async () => {
    lookForQuizzes(CID);
    await settle();
    await settle();
    expect([saidIn(QUIZ), saidIn(SECOND)]).toEqual(['First: one', 'Second: two']);
  });

  it('asks about five with no quiz in a round, and has the icon count follow what came', async () => {
    const ids = [31, 32, 33, 34, 35, 36, 37].map(U);
    seedOne(CID, [piece(QUIZ), ...ids.map(id => piece(id))]);
    for (const id of ids) quizzes[id] = noQuiz;
    const soon = vi.spyOn(AppBadgeTeacher, 'soon');
    await loadEveryQuiz(CID);
    expect(soon).toHaveBeenCalledTimes(1);
    soon.mockRestore();
    expect(askedOf('list_quiz')).toHaveLength(8);
    session.since();
    vi.setSystemTime(Date.now() + 3 * 60_000);
    await loadEveryQuiz(CID);
    await loadEveryQuiz(CID);
    expect(
      session.since().filter(([name, { p_assessment_id: id }]) => name === 'list_quiz' && id !== QUIZ),
    ).toHaveLength(5);
  });

  it('says when some could not be read, and reads the rest', async () => {
    tries[QUIZ] = OFFLINE;
    await expect(loadEveryQuiz(CID)).resolves.toBe('failed');
    expect([saidIn(QUIZ), saidIn(SECOND)]).toEqual([null, 'Second: two']);
    tries[QUIZ] = triesOf('one');
    vi.setSystemTime(Date.now() + 60_000);
    await expect(loadEveryQuiz(CID)).resolves.toBe('here');
    expect(saidIn(QUIZ)).toBe('First: one');
  });
});

describe('what asking writes', () => {
  /* What this device keeps, but for which pieces have a quiz. */
  const kept = () =>
    Object.fromEntries(Object.entries(localStorage._store).filter(([key]) => !/^fv-quiz-seen-/.test(key)));
  const SENT_UP = `fv-sent-up:${CID}:quiz-written:${QUIZ}`;
  const LIST = 'gb-assessments-' + CID;

  it('nothing but the note that this device has looked for a record to send', async () => {
    const before = kept();
    await loadQuizAnswers(CID, QUIZ);
    await settle();
    expect(kept()).toEqual({ ...before, [SENT_UP]: '1' });
    expect(names().filter(name => !/^(list_|probe)/.test(name))).toEqual([]);
  });

  it('a Confirm record only this device has goes up once, its missing rows alone, and no score with it', async () => {
    const [mine, theirs] = [
      { score: 3, mod: 0 },
      { score: 2, mod: 0 },
    ];
    QuizWritten.setRecord(CID, QUIZ, { [`${AVA}|${TAG}`]: mine, [`${AVA}|${U(42)}`]: mine }, true);
    session.fake.on('list_quiz_written', () => ({ data: { [`${AVA}|${U(42)}`]: theirs }, error: null }));
    session.fake.on('note_quiz_written', () => ({ data: {}, error: null }));
    const scores = structuredClone([getScores(CID), getAssignmentStatuses(CID)]);
    await loadQuizAnswers(CID, QUIZ);
    await settle();
    await loadQuizAnswers(CID, QUIZ);
    await settle();
    const writes = session.sent().filter(([name]) => !name.startsWith('list_'));
    expect(writes.map(([name]) => name)).toEqual(['note_quiz_written']);
    expect(writes[0][1].p_cells).toEqual([{ enrollment_id: AVA, target: TAG, mark: mine }]);
    expect(QuizWritten.record(CID, QUIZ)[`${AVA}|${U(42)}`]).toEqual(theirs);
    expect([getScores(CID), getAssignmentStatuses(CID)]).toEqual(scores);
  });

  it('a question dropped elsewhere puts its points on the assessment kept here, takes the list as sent, and sends nothing', async () => {
    const titleHeld = () => _serverStateOr('assessments', CID, []).find(({ id }) => id === SECOND).title;
    _rememberServerState('assessments', CID, _cache.assessments[CID]);
    _cache.assessments[CID].find(({ id }) => id === SECOND).title = 'Edited, and refused';
    localStorage.setItem(LIST, JSON.stringify(_cache.assessments[CID]));
    expect(titleHeld()).toBe(SECOND);
    quizzes[QUIZ] = quizOf('First', { for_everyone: 'dropped' });
    const before = kept();
    await loadQuizAnswers(CID, QUIZ);
    await settle();
    const now = kept();
    const list = JSON.parse(now[LIST]);
    expect(list.find(({ id }) => id === QUIZ).quizDroppedPoints).toBe(2);
    delete list.find(({ id }) => id === QUIZ).quizDroppedPoints;
    expect(list).toEqual(JSON.parse(before[LIST]));
    expect(titleHeld()).toBe('Edited, and refused');
    expect({ ...now, [LIST]: before[LIST] }).toEqual({ ...before, [SENT_UP]: '1' });
    expect(names().filter(name => !/^(list_|probe)/.test(name))).toEqual([]);
  });
});
