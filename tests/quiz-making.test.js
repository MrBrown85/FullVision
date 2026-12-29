/**
 * Making a quiz through the door (data-api/quizMade.ts, quizMadeSave.ts, quizMaking.ts): a saved quiz opened and saved
 * again is the same quiz, whatever kinds of question it has, and one changed somewhere else is never written over.
 */
import './setup.js';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FROZEN_AT, loadDemoClass } from './helpers/golden-grades.js';
import { clearClass, seedClass, serverSaysStudentPageOn, signIn, U } from './helpers/pin-save-paths.js';
import { noteChoice } from '../data-api/changes.ts';
import { classBackup } from '../data-api/backup.ts';
import { confirmQuiz, readLastConfirm, readQuizPlan, updateQuiz } from '../data-api/quizConfirm.ts';
import { observeRow, readQuizQuestions, setForEveryone } from '../data-api/quizQuestions.ts';
import { readQuiz } from '../data-api/quizzes.ts';
import { deleteForever, deleteWork, readDeleted, restoreDeleted } from '../data-api/recentlyDeleted.ts';
import { readNotInBackup } from '../data-api/restore.ts';
import { returnGrades, takeBackGrades } from '../data-api/returns.ts';
import { askedOf, bringIn } from '../features/assignments/model/bringIn.ts';
import { quizCopiedWords } from '../data-api/quizCopied.ts';
import { newQuestion, newQuiz } from '../data-api/quizMade.ts';
import { loadEveryQuiz } from '../data-api/quizLoads.ts';
import {
  newerQuiz,
  offersNewQuiz,
  openQuiz,
  quizSetsPoints,
  saveMadeQuiz,
  scoresMoved,
  studentsWhoAnswered,
} from '../data-api/quizMaking.ts';
import { mixedItems } from '../data-api/quizTyped.ts';

const CID = 'sci8';
const wasDemo = window.isDemoMode;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  loadDemoClass({ quizzes: true });
  applyDemoStudentPage();
  noteChoice();
});
afterAll(() => {
  vi.useRealTimers();
  window.isDemoMode = wasDemo;
  localStorage.clear();
});

const quizzes = () => getAssessments(CID).filter(({ id }) => QuizData.get(CID, id)?.quiz);
/* When it was saved apart, and a key the server keeps with nothing in it. */
const saved = id => {
  const { quiz, questions, passages } = JSON.parse(JSON.stringify(QuizData.get(CID, id)));
  delete quiz.updated_at;
  return { quiz, questions, passages };
};

it('saves every kind of question as it was opened', async () => {
  const kinds = new Set();
  for (const { id } of quizzes()) {
    const before = saved(id);
    const { quiz, savedAt } = await openQuiz(CID, id);
    const at = saveMadeQuiz(CID, id, quiz, savedAt);
    expect(at).not.toBe(savedAt);
    expect(saved(id)).toEqual(before);
    for (const { kind } of quiz.questions) kinds.add(kind);
  }
  expect(kinds.size).toBe(8);
});

it('never writes over a quiz changed somewhere else', async () => {
  const [{ id }] = quizzes();
  const opened = await openQuiz(CID, id);
  const [first, ...rest] = opened.quiz.questions;
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Theirs' }, ...rest] }, opened.savedAt);
  const newer = newerQuiz(CID, id, opened);
  expect([newer.isStale, newer.theirs.questions[0].prompt]).toEqual([true, 'Theirs']);
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Mine' }, ...rest] }, opened.savedAt);
  expect(QuizData.get(CID, id).questions[0].prompt).toBe('Theirs');
  // Keep Mine: made from theirs now.
  saveMadeQuiz(CID, id, { ...opened.quiz, questions: [{ ...first, prompt: 'Mine' }, ...rest] }, newer.theirsAt);
  expect(QuizData.get(CID, id).questions[0].prompt).toBe('Mine');
});

it('counts the students whose total a new key moves', async () => {
  const id = 'sci8-quiz-plant-growth';
  const { quiz } = await openQuiz(CID, id);
  const [first, ...rest] = quiz.questions;
  const wrong = first.choices.find(choice => !first.right.includes(choice.id));
  const answered = studentsWhoAnswered(CID, id, first.id);
  expect(answered).toBeGreaterThan(5);
  expect(scoresMoved(CID, id, quiz.questions, quiz.questions)).toBe(0);
  const moved = scoresMoved(CID, id, quiz.questions, [{ ...first, right: [wrong.id] }, ...rest]);
  expect(moved).toBeGreaterThan(5);
});

/* What a student's grade is made of, as it is kept. */
const scoresOf = id =>
  Object.entries(getScores(CID)).flatMap(([student, rows]) =>
    rows.filter(row => row.assessmentId === id).map(({ tagId, score }) => [student, tagId, score].join()),
  );

it('moves no confirmed score when the key changes: only an update would (K9)', async () => {
  const id = 'sci8-quiz-plant-growth';
  confirmQuiz(CID, id, []);
  const before = scoresOf(id);
  expect(before.length).toBeGreaterThan(5);
  expect(readQuizPlan(CID, id, []).changed).toEqual([]);
  const { quiz, savedAt } = await openQuiz(CID, id);
  const [choice] = quiz.questions;
  const right = choice.choices.filter(each => !choice.right.includes(each.id)).map(each => each.id);
  const questions = quiz.questions.map(each => (each === choice ? { ...choice, right: right.slice(0, 1) } : each));
  saveMadeQuiz(CID, id, { ...quiz, questions }, savedAt);
  expect(readQuizPlan(CID, id, []).changed.length).toBeGreaterThan(5);
  expect(scoresOf(id)).toEqual(before);
});

it('offers no Undo of a Confirm once one of its drafts is returned, and a take back undoes the return (Q8 U15)', async () => {
  const id = 'sci8-quiz-points-check';
  confirmQuiz(CID, id, []);
  expect(readLastConfirm(CID, id)).not.toBeNull();
  const student = readQuiz(CID, id).students.find(({ tries }) => tries.length);
  const returned = () => readQuiz(CID, id).students.find(each => each.id === student.id).isReturned;
  expect(returned()).toBe(false);
  returnGrades(CID, id, [student.id]);
  expect([readLastConfirm(CID, id), returned()]).toEqual([null, true]);
  takeBackGrades(CID, id, [student.id]);
  expect(returned()).toBe(false);
});

it('puts one private note on each student who gave an answer, tied to the quiz and its competency (S14)', () => {
  const id = 'sci8-quiz-plant-growth';
  const [question] = readQuizQuestions(CID, id);
  const row = question.rows.find(({ who }) => who.length > 1 && who.length < 10);
  const at = { classId: CID, assessmentId: id, questionId: question.id, rowId: row.id };
  const notes = () =>
    Object.entries(getQuickObs(CID)).flatMap(([student, all]) =>
      all.filter(each => each.text === 'Mixes up the charts.').map(each => ({ student, ...each })),
    );
  expect(observeRow(at, 'Mixes up the charts.')).toBe(row.who.length);
  const made = notes();
  expect(made.map(({ student }) => student).sort()).toEqual(row.who.map(each => each.id).sort());
  const { tag_id: tag } = QuizData.get(CID, id).questions[0];
  for (const note of made) {
    expect(note).toMatchObject({ assignmentContext: { assessmentId: id } });
    expect(JSON.stringify(note)).toContain(tag);
  }
});

it('takes a quiz to another class whole, but no answers and none of what was done to it here (L10 L11 L12 L13 L14)', async () => {
  const [OTHER, SHUT] = [U(2), U(3)];
  const id = 'sci8-quiz-bean-trial';
  const from = getAssessments(CID).find(each => each.id === id);
  const names = from.tagIds.map(tag => getTagById(CID, tag));
  // The other class has the first of its competencies, and not the rest.
  const seed = (cid, isOn) =>
    seedClass(cid, {
      students: [{ id: U(11), firstName: 'Ada', lastName: 'Lee' }],
      courseConfigs: { student_page_enabled: isOn, return_grades: 'on_return' },
      learningMaps: {
        subjects: [],
        sections: [{ id: 's1', name: names[0].label, tags: [{ ...names[0], id: 'other-tag' }] }],
        _customized: true,
        _version: 1,
        _flatVersion: 2,
      },
    });
  seed(OTHER, true);
  seed(SHUT, false);
  noteChoice();
  const [dropped] = readQuizQuestions(CID, id);
  await setForEveryone({ classId: CID, assessmentId: id, questionId: dropped.id }, 'dropped');
  const bring = to =>
    new Promise(resolve => {
      bringIn(to, { ...askedOf(CID), ticked: [id] }, plans => Promise.resolve(plans), resolve);
    });

  const words = quizCopiedWords(await bring(OTHER));
  const copy = getAssessments(OTHER).at(-1);
  const [was, is] = [QuizData.get(CID, id), QuizData.get(OTHER, copy.id)];
  const plain = ({ questions, passages, quiz }) => ({
    questions: questions.map(({ kind, prompt, points, choices }) => ({ kind, prompt, points, choices })),
    keys: questions.map(({ key }) => [key.answer, key.why]),
    passages: passages.map(({ title, text }) => ({ title, text })),
    settings: [quiz.tries, quiz.counts, quiz.shows, quiz.after_due, quiz.corrections],
  });
  expect(plain(is)).toEqual(plain(was));
  expect(is.questions.map(({ for_everyone: put }) => put ?? null)).toEqual(is.questions.map(() => null));
  expect(getQuizTries(OTHER, copy.id).students.flatMap(({ tries }) => tries)).toEqual([]);
  const loose = was.questions.filter(({ tag_id: tag }) => tag && tag !== names[0].id).length;
  expect(is.questions.filter(({ tag_id: tag }) => !tag)).toHaveLength(
    loose + was.questions.filter(({ tag_id: tag }) => !tag).length,
  );
  expect(words).toBe(
    loose
      ? `${loose} quiz question${loose === 1 ? ' is' : 's are'} set to Counts Toward No Competency in Science 8, because ${loose === 1 ? 'its competency isn’t' : 'their competencies aren’t'} there.`
      : '',
  );

  const opened = await openQuiz(OTHER, copy.id);
  saveMadeQuiz(OTHER, copy.id, { ...opened.quiz, questions: opened.quiz.questions.slice(1) }, opened.savedAt);
  expect(QuizData.get(OTHER, copy.id).questions).toHaveLength(was.questions.length - 1);
  expect(QuizData.get(CID, id).questions).toEqual(was.questions);

  expect(quizCopiedWords(await bring(SHUT))).toBe(
    'The quiz did not come along because Science 8 can’t take quizzes right now.',
  );
  clearClass(OTHER);
  clearClass(SHUT);
});

it('keeps a deleted quiz and its answers for a restore, until Delete Forever (L15)', async () => {
  const id = 'sci8-quiz-cell-parts';
  const kept = () => [QuizData.get(CID, id).questions, getQuizTries(CID, id)?.students.length ?? 0];
  const before = kept();
  expect(before[1]).toBeGreaterThan(5);
  deleteWork(CID, id);
  expect(getAssessments(CID).some(each => each.id === id)).toBe(false);
  expect(await restoreDeleted(CID, id)).toBe(true);
  expect(getAssessments(CID).some(each => each.id === id)).toBe(true);
  expect(kept()).toEqual(before);
  deleteWork(CID, id);
  const gone = (await readDeleted(CID)).find(each => each.id === id);
  await deleteForever(CID, gone);
  expect(QuizData.get(CID, id).quiz).toBeNull();
});

/* Changes what Demo Mode keeps of one student's tries, as the student's own page would. */
const changeTries = (id, student, change) => {
  const all = JSON.parse(localStorage.getItem('gb-quiz-tries-' + CID));
  change(all[id][student]);
  localStorage.setItem('gb-quiz-tries-' + CID, JSON.stringify(all));
  noteChoice();
};
const setQuiz = async (id, settings) => {
  const { quiz, savedAt } = await openQuiz(CID, id);
  saveMadeQuiz(CID, id, { ...quiz, settings: { ...quiz.settings, ...settings } }, savedAt);
};
const inQuiz = (id, student) => readQuiz(CID, id).students.find(each => each.id === student);

it('lets a student’s fix move their score only through Update (V7)', async () => {
  const id = 'sci8-quiz-points-check';
  await setQuiz(id, { corrections: 'half' });
  const [question] = QuizData.get(CID, id).questions;
  const wrong = readQuiz(CID, id).students.find(({ tries }) => tries[0]?.answers[0].mark.result === 'wrong');
  returnGrades(CID, id, [wrong.id]);
  const score = () => getScores(CID)[wrong.id].find(({ assessmentId }) => assessmentId === id).score;
  const before = score();
  changeTries(id, wrong.id, ({ tries }) => {
    tries[0].fixes = [
      { question_id: question.id, answer: question.key.answer, why: 'Misread.', sent_at: new Date().toISOString() },
    ];
  });
  expect(readQuizPlan(CID, id, []).changed).toEqual([wrong.id]);
  expect(score()).toBe(before);
  updateQuiz(CID, id);
  expect(score()).toBe(before + question.points / 2);
});

it('suggests Complete by any whole try with Best, and by the last one with Latest (W7)', async () => {
  const id = 'sci8-quiz-journal-check';
  const whole = readQuiz(CID, id).students.find(({ complete, tries }) => tries.length && complete?.suggested);
  changeTries(id, whole.id, one => {
    const [first] = one.tries;
    const blank = first.answers.map((each, at) => (at ? each : { ...each, answer: '' }));
    one.tries.push({ ...first, attempt_id: U(77), try: 2, answers: blank });
  });
  await setQuiz(id, { tries: 2, counts: 'best' });
  expect(inQuiz(id, whole.id)).toMatchObject({ complete: { suggested: true }, countedTry: 1 });
  await setQuiz(id, { counts: 'latest' });
  expect(inQuiz(id, whole.id)).toMatchObject({ complete: { suggested: false }, countedTry: 2 });
});

it('gives each try its own levels, as if it were the only one (X6)', () => {
  const id = 'sci8-quiz-plant-growth';
  const twice = readQuiz(CID, id).students.find(({ tries }) => tries.length === 2);
  const levels = twice.tries.map(each => each.levels.map(({ suggested, state }) => [suggested?.words, state]));
  expect(levels[0]).not.toEqual(levels[1]);
  for (const [at, own] of levels.entries()) {
    let had;
    changeTries(id, twice.id, one => {
      had = one.tries;
      one.tries = [had[at]];
    });
    expect(inQuiz(id, twice.id).levels.map(({ suggested, state }) => [suggested?.words, state])).toEqual(own);
    changeTries(id, twice.id, one => (one.tries = had));
  }
});

it('never gives an Ordering already in its right order (F6)', () => {
  const items = ['Seed', 'Sprout', 'Flower'].map(text => ({ id: text, text }));
  for (let count = 2; count <= 3; count += 1) {
    const right = items.slice(0, count);
    for (let at = 0; at < 40; at += 1) {
      const mixed = mixedItems(U(at), right);
      expect(mixed.map(({ text }) => text)).not.toEqual(right.map(({ text }) => text));
      expect(mixed).toHaveLength(count);
    }
  }
});

it('saves a question whose competency left the assessment on No Competency, and no other (C5)', async () => {
  const id = 'sci8-quiz-data-patterns';
  const tagsOf = () => QuizData.get(CID, id).questions.map(({ tag_id: tag }) => tag);
  const before = tagsOf();
  const [gone] = before;
  expect(new Set(before).size).toBeGreaterThan(1);
  saveAssessments(
    CID,
    getAssessments(CID).map(each =>
      each.id === id ? { ...each, tagIds: each.tagIds.filter(tag => tag !== gone) } : each,
    ),
  );
  const { quiz, savedAt } = await openQuiz(CID, id);
  saveMadeQuiz(CID, id, quiz, savedAt);
  expect(tagsOf()).toEqual(before.map(tag => (tag === gone ? null : tag)));
});

it('leaves quizzes out of a class backup, and says so (L16)', async () => {
  const { text } = await classBackup(CID);
  const { questions } = QuizData.get(CID, 'sci8-quiz-plant-growth');
  expect(text).toContain('Plant Growth Quick Check');
  expect(text).not.toContain(questions[0].prompt);
  expect(await readNotInBackup()).toContain('Quizzes are not in a backup.');
});

describe('signed in', () => {
  const [CLASS, PIECE] = [U(1), U(34)];
  const student = { id: U(11), firstName: 'Ada', lastName: 'Lee' };
  const mine = {
    updated_at: '2026-11-18T17:00:00+00:00',
    ...QuizData.defaults(),
    questions: [{ kind: 'text', prompt: 'Mine', multiple: false, points: 1, tag_id: null, key: { answer: null } }],
  };
  const keep = message =>
    localStorage.setItem(
      'gb-quiz-unsent-' + CLASS,
      JSON.stringify({ k: { aid: PIECE, payload: mine, message, at: mine.updated_at, held: true } }),
    );
  const answer = (piece, probe = 'P0002') =>
    session.fake.on('list_quiz', ({ p_assessment_id: id }) =>
      id === PIECE ? piece : { data: null, error: { code: probe, message: 'none' } },
    );
  let session;
  const teacher = _teacherId;
  let isOnline;
  beforeEach(() => {
    window.isDemoMode = () => false;
    _teacherId = 'teacher-a';
    window.v2Queue.clear();
    isOnline = true;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => isOnline });
    localStorage.removeItem('gb-quiz-unsent-' + CLASS);
    session = signIn();
    seedClass(CLASS, {
      students: [student],
      assessments: [{ id: PIECE, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [], date: '2026-11-01' }],
      courseConfigs: { student_page_enabled: true },
    });
    serverSaysStudentPageOn(CLASS, true);
    _classFresh[CLASS] = true;
    delete _quizProbe[CLASS];
    noteChoice();
  });
  afterEach(() => {
    serverSaysStudentPageOn(CLASS, false);
    delete _classFresh[CLASS];
    clearClass(CLASS);
    session.signOut();
    delete navigator.onLine;
    _teacherId = teacher;
  });

  it('opens with the questions kept here when the server can’t be read, and goes on from the quiz they were made on (L6)', async () => {
    answer({ data: null, error: { code: '08000', message: 'network' } });
    await QuizData.probe(CLASS);
    expect(await openQuiz(CLASS, PIECE)).toBeNull();
    keep('');
    const opened = await openQuiz(CLASS, PIECE);
    expect(opened.quiz.questions.map(({ prompt }) => prompt)).toEqual(['Mine']);
    expect(opened).toMatchObject({ isSaved: true, savedAt: mine.updated_at, isStale: false });
    expect(opened.said).toBe('These questions are kept on this computer and are not saved yet.');
  });

  it('says a refused save was not saved, then why, with the teacher’s questions (L5)', async () => {
    const { questions, ...quiz } = mine;
    answer({ data: { quiz, questions: [{ ...questions[0], id: U(9), prompt: 'Theirs' }], archived: [] }, error: null });
    await QuizData.probe(CLASS);
    keep('A quiz can have up to 100 questions.');
    const { quiz: shown, said, isStale } = await openQuiz(CLASS, PIECE);
    expect([shown.questions[0].prompt, isStale]).toEqual(['Mine', false]);
    expect(said).toBe('Your last change to this quiz was not saved. A quiz can have up to 100 questions.');
  });

  it('offers New Quiz while the server can keep one, and asks one that couldn’t be reached again (A15)', async () => {
    const offered = async probe => {
      answer(null, probe);
      await loadEveryQuiz(CLASS);
      return offersNewQuiz(CLASS);
    };
    expect(offersNewQuiz(CLASS)).toBe(true);
    expect([await offered('08000'), await offered('P0002')]).toEqual([false, true]);
    delete _quizProbe[CLASS];
    expect(await offered('PGRST202')).toBe(false);
  });

  it('sets Max Points only while the piece is known to have no scores (B7)', () => {
    expect([quizSetsPoints(CLASS, null), quizSetsPoints(CLASS, PIECE)]).toEqual([true, true]);
    saveScores(CLASS, { [student.id]: [{ id: U(5), assessmentId: PIECE, score: 8, date: '2026-11-01' }] });
    expect(quizSetsPoints(CLASS, PIECE)).toBe(false);
    delete _classFresh[CLASS];
    expect(quizSetsPoints(CLASS, null)).toBe(false);
  });

  const settleSends = async () => {
    for (let i = 0; i < 8; i++) {
      await window.v2Queue.flush();
      await new Promise(resolve => setTimeout(resolve, 5));
    }
  };
  const sent = () => session.fake.calls.filter(({ name }) => name === 'save_quiz').map(({ params }) => params);
  const quizOf = prompt => {
    const question = { ...newQuestion('text', null), prompt };
    return newQuiz(question);
  };

  it('sends two quick saves one after the other, the second made from the first (L18)', async () => {
    answer({ data: { quiz: null, questions: [], archived: [] }, error: null });
    await QuizData.probe(CLASS);
    const stamps = ['2026-11-18T18:00:01+00:00', '2026-11-18T18:00:02+00:00'];
    session.fake.on('save_quiz', ({ p_quiz: quiz }) => ({
      data: { quiz: { ...quiz, updated_at: stamps[sent().length - 1] }, questions: [], archived: [] },
      error: null,
    }));
    saveMadeQuiz(CLASS, PIECE, quizOf('One'), null);
    saveMadeQuiz(CLASS, PIECE, quizOf('Two'), null);
    await settleSends();
    expect(sent().map(({ p_quiz: quiz }) => [quiz.questions[0].prompt, quiz.updated_at])).toEqual([
      ['One', null],
      ['Two', stamps[0]],
    ]);
  });

  it('keeps a quiz made offline, and sends it once the connection is back (L2)', async () => {
    answer({ data: { quiz: null, questions: [], archived: [] }, error: null });
    await QuizData.probe(CLASS);
    isOnline = false;
    saveMadeQuiz(CLASS, PIECE, quizOf('Offline'), null);
    await settleSends();
    expect(sent()).toEqual([]);
    expect(QuizData.unsent(CLASS, PIECE, null).payload.questions[0].prompt).toBe('Offline');
    isOnline = true;
    await settleSends();
    expect(sent().map(({ p_quiz: quiz }) => quiz.questions[0].prompt)).toEqual(['Offline']);
  });

  it('sends a quiz after its new assessment, and waits for a new competency’s own id (L2)', async () => {
    answer({ data: { quiz: null, questions: [], archived: [] }, error: null });
    await QuizData.probe(CLASS);
    const [LOCAL, SKILL] = ['t-local-1', U(42)];
    seedClass(CLASS, {
      students: [student],
      assessments: [{ id: PIECE, title: 'Quiz', tagIds: [LOCAL], date: '2026-11-01' }],
      courseConfigs: { student_page_enabled: true },
    });
    isOnline = false;
    saveAssessments(CLASS, [{ ...getAssessments(CLASS)[0], title: 'New Title' }]);
    const quiz = newQuiz({ ...newQuestion('text', LOCAL), prompt: 'New' });
    saveMadeQuiz(CLASS, PIECE, quiz, null);
    isOnline = true;
    await settleSends();
    expect(sent()).toEqual([]);
    _learningMapIdRemap[CLASS] = { tag: { [LOCAL]: SKILL } };
    window.v2Queue.push('note_course_opened', { p_course_id: CLASS }, {});
    await settleSends();
    expect(sent().map(({ p_quiz: made }) => made.questions[0].tag_id)).toEqual([SKILL]);
    const names = session.fake.calls.map(({ name }) => name).filter(name => /assessment|save_quiz/.test(name));
    expect(names.length).toBeGreaterThan(1);
    expect(names.at(-1)).toBe('save_quiz');
    delete _learningMapIdRemap[CLASS];
  });

  it('leaves a started quiz on when taking it off is refused, and says why each save was (B16 B18)', async () => {
    const { questions, ...quiz } = mine;
    const theirs = { quiz, questions: [{ ...questions[0], id: U(9), prompt: 'Theirs' }], archived: [] };
    answer({ data: theirs, error: null });
    await QuizData.probe(CLASS);
    const refusals = [
      ['22023', 'has_tries', 'A student has started this quiz, so it cannot be turned off.'],
      ['P0002', 'not found', 'This assessment is no longer there, so its quiz could not be saved.'],
      ['22023', 'too_many_questions', 'A quiz can have up to 100 questions.'],
      ['22023', 'not_offered', 'A quiz cannot go on a pair or group assessment, or on a DIBELS one.'],
      ['42501', 'no', 'This quiz was not saved. Your questions are kept here; save again to send them.'],
    ];
    for (const [code, message, why] of refusals) {
      session.fake.on('save_quiz', () => ({ data: null, error: { code, message } }));
      const isOff = message === 'has_tries';
      saveMadeQuiz(CLASS, PIECE, isOff ? null : quizOf('Mine'), mine.updated_at);
      await settleSends();
      const opened = await openQuiz(CLASS, PIECE);
      expect(opened.said).toBe(`Your last change to this quiz was not saved. ${why}`);
      expect(opened.quiz.questions[0].prompt).toBe(isOff ? 'Theirs' : 'Mine');
      QuizData.dropUnsent(CLASS, PIECE);
    }
  });
});
