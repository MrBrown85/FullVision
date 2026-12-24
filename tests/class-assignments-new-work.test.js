/**
 * New work on the rebuilt Assignments page (data-api/classAssignments.ts, askForSentWork), signed in, on a stand-in
 * server: what students send after the class is read is counted without a reload. A hand-in doesn't reload the class.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { askForSentWork } from '../data-api/classAssignments.ts';
import { NOTHING_ASKED } from '../features/assignments/model/asked.ts';
import { readWorkList } from '../features/assignments/model/list.ts';
import { U, clearClass, seedClass, serverSaysStudentPageOn, settle, signIn } from './helpers/pin-save-paths.js';

const [Q, Q1] = [U(41), U(61)];
const STUDENTS = [U(11), U(12), U(13)];
const AT = '2026-10-16T18:00:00Z';
const NO_SUCH_QUIZ = { data: null, error: { code: 'P0002', message: 'not found' } };

let made = 400;
let CID; // each test's own: a page asks a class about its quizzes once in a while
let LAB;
let QUIZ;
let session;
let submissions;
let answered; // how many students have sent the quiz
let was;

const sent = (sid, n) => ({
  ...{ id: U(700 + n), assessment_id: LAB, enrollment_id: sid, version: 1, state: 'sent', sent_by: 'student' },
  ...{ on_paper: false, note: null, sent_at: AT, created_at: AT, files: [] },
});
const answer = () => ({
  course: { send_work: true },
  assessments: [
    { id: LAB, students_send: 'photos', group_work: 'each' },
    { id: QUIZ, students_send: 'nothing', group_work: 'each' },
  ],
  submissions,
  uploads: [],
});

const quiz = () => ({
  quiz: { ...QuizData.defaults(), updated_at: AT },
  questions: [
    {
      ...{ id: Q1, position: 1, kind: 'text', prompt: 'Why is the sky blue?', multiple: false, points: 1, tag_id: Q },
      ...{ choices: [], answered: true, archived_at: null },
      key: { answer: null, tolerance: null, why: null },
    },
  ],
  archived: [],
});
const tries = () => ({
  students: STUDENTS.map((sid, i) => ({
    ...{ enrollment_id: sid, sent: i < answered ? 1 : 0, in_progress: false, reopened: false },
    tries:
      i >= answered
        ? []
        : [
            {
              ...{
                attempt_id: U(71 + i),
                try: 1,
                started_at: AT,
                sent_at: AT,
                reopened_at: null,
                marked: null,
                marked_at: null,
              },
              question_order: { questions: [Q1], choices: {} },
              answers: [{ question_id: Q1, answer: 'Light scatters.', saved_at: AT, given_points: null, note: null }],
            },
          ],
  })),
});

/** What the page says of each piece in one count: { Lab: '3 To Grade' }. */
const said = count =>
  Object.fromEntries(
    readWorkList(CID, NOTHING_ASKED).loose.map(({ title, counts }) => [
      title,
      counts.find(({ look }) => look === count)?.name ?? '',
    ]),
  );
const toGrade = () => said('toGrade');
const toReturn = () => said('toReturn');
const reads = () => session.fake.count('list_course_submissions_since');
const wait = ms => vi.setSystemTime(Date.now() + ms);

beforeEach(async () => {
  made += 10;
  [CID, LAB, QUIZ] = [U(made), U(made + 1), U(made + 2)];
  submissions = [];
  answered = 1;
  was = { isDemoMode: window.isDemoMode, teacher: _teacherId };
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-16T19:00:00Z') });
  window.isDemoMode = () => false;
  _teacherId = 'teacher-a';
  session = signIn();
  session.fake.on('list_course_submissions_since', () => ({ data: structuredClone(answer()), error: null }));
  session.fake.on('list_quiz', ({ p_assessment_id: id }) =>
    id === QUIZ ? { data: quiz(), error: null } : NO_SUCH_QUIZ,
  );
  session.fake.on('list_quiz_tries', () => ({ data: tries(), error: null }));
  seedClass(CID, {
    students: STUDENTS.map((id, i) => ({ id, firstName: 'S' + i, lastName: 'L' + i })),
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask questions' }] }],
      ...{ _customized: true, _version: 1, _flatVersion: 2 },
    },
    assessments: [
      { id: LAB, title: 'Lab', tagIds: [Q], date: '2026-10-10' },
      { id: QUIZ, title: 'Quiz', tagIds: [Q], date: '2026-10-09' },
    ],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  serverSaysStudentPageOn(CID, true);
  // The first two students' quiz grades are drafts.
  const drafts = STUDENTS.slice(0, 2);
  const scoreOf = () => [{ assessmentId: QUIZ, tagId: Q, score: 3, mod: 0, date: '2026-10-09', type: 'summative' }];
  _cache.scores[CID] = Object.fromEntries(drafts.map(sid => [sid, scoreOf()]));
  _loadGradeReturns(CID, { [QUIZ]: Object.fromEntries(drafts.map(sid => [sid, { is_draft: true }])) });
  localStorage.setItem('fv-build-quizzes', '1');
  localStorage.setItem('fv-build-quizCard', '1');
  _quizProbe = {};
  _quizHeld = {};
  await refreshStudentWork(CID); // as the class's own load does, before anyone has sent anything
});
afterEach(() => {
  _pageLocks.checking = 0;
  serverSaysStudentPageOn(CID, false);
  session.signOut();
  _teacherId = was.teacher;
  window.isDemoMode = was.isDemoMode;
  clearClass(CID);
  localStorage.clear();
  vi.useRealTimers();
});

it('counts what three students sent after the class was read, with no reload (D14)', async () => {
  expect(toGrade().Lab).toBe('');
  submissions = STUDENTS.map(sent);
  wait(31_000);
  askForSentWork(CID);
  await settle();
  expect(toGrade().Lab).toBe('3 To Grade');
  // Asked again at once, the data layer's own wait holds.
  const before = reads();
  askForSentWork(CID);
  await settle();
  expect(reads()).toBe(before);
});

it('holds back a quiz grade with an answer still to assess, though no other page has asked for the answers (D14)', async () => {
  expect(toReturn().Quiz).toBe('2 To Return');
  askForSentWork(CID);
  await settle();
  expect(toReturn().Quiz).toBe('1 To Return');
  // Another student sends theirs, and the page asks again two minutes on.
  answered = 2;
  wait(121_000);
  askForSentWork(CID);
  await settle();
  expect(toReturn().Quiz).toBe('');
});

it('keeps the last counts, and says nothing new, when the server refuses', async () => {
  submissions = STUDENTS.slice(0, 2).map(sent);
  wait(31_000);
  askForSentWork(CID);
  await settle();
  const before = readWorkList(CID, NOTHING_ASKED);
  expect(toGrade().Lab).toBe('2 To Grade');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  session.fake.on('list_course_submissions_since', () => ({ data: null, error: { message: 'refused' } }));
  wait(31_000);
  const asked = reads();
  askForSentWork(CID);
  await settle();
  expect(reads()).toBe(asked + 1);
  expect(readWorkList(CID, NOTHING_ASKED)).toEqual(before);
  warn.mockRestore();
});

it('asks nothing while the page is locked', async () => {
  wait(31_000);
  _pageLocks.checking = 1;
  const before = session.fake.calls.length;
  askForSentWork(CID);
  await settle();
  expect(session.fake.calls.length).toBe(before);
});
