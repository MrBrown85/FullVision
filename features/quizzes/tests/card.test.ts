import { expect, it } from 'vitest';
import { toQuestionId, toStudentId } from '../../../data-api/ids.ts';
import type { AnswerMark } from '../../../data-api/quizMarks.ts';
import type { Quiz, QuizStudent } from '../../../data-api/quizzes.ts';
import {
  besides,
  figureOf,
  isSetAside,
  noticeOf,
  openAt,
  signOf,
  tagsOf,
  totalOf,
  triesWords,
  tryName,
  whyNoAnswers,
} from '../model/card.ts';

const oneTry = { number: 1, points: '7 / 10', answers: [] };
const two = [oneTry, { ...oneTry, number: 2, points: '8 / 10' }];

const made = (id: string, more: Partial<QuizStudent> = {}): QuizStudent => ({
  id: toStudentId(id),
  name: id,
  status: null,
  writesLater: '',
  isReopened: false,
  isAnswering: false,
  tries: [oneTry],
  countedTry: 1,
  firstTry: 1,
  toAssess: null,
  total: '7 / 10',
  levels: [],
  score: null,
  complete: null,
  ...more,
});
const notSent = { tries: [], countedTry: null, firstTry: 0, total: '' };
const waiting = { total: '', toAssess: { id: toQuestionId('q2'), number: 2 } };
const score = { score: '8', outOf: '10', percent: '80%', isSaved: false };

it('gives each student a figure in the list, or says why there is none (N3)', () => {
  const says = (more: Partial<QuizStudent>, scoring: Quiz['scoring'] = 'levels') =>
    figureOf(made('ava', more), scoring);
  expect(says({})).toBe('7 / 10');
  expect(says(waiting)).toBe('To Assess');
  expect(says({ score }, 'points')).toBe('8 / 10');
  expect(says(waiting, 'points')).toBe('To Assess');
  expect(says(notSent)).toBe('Not Sent');
  expect(says({ ...notSent, isAnswering: true })).toBe('Answering Now');
  expect(says({ ...notSent, isAnswering: true, isReopened: true })).toBe('Reopened');
  expect(says({ ...notSent, writesLater: 'Writes Dec 9' })).toBe('Writes Dec 9');
  expect(says({ status: 'NS' })).toBe('Missing');
  expect(says({ status: 'EXC' })).toBe('Excused');
  expect(says({ status: 'LATE' })).toBe('7 / 10');
});

it('says Complete, Incomplete or how many are blank on a Complete/Incomplete quiz', () => {
  const says = (isComplete: boolean, blanks: number, isSaved: boolean) =>
    figureOf(made('ava', { complete: { isComplete, blanks, isSaved } }), 'complete');
  expect([says(true, 0, false), says(false, 1, false), says(false, 2, false)]).toEqual([
    'Complete',
    '1 Blank',
    '2 Blanks',
  ]);
  expect([says(false, 2, true), says(true, 2, true)]).toEqual(['Incomplete', 'Complete']);
});

it('heads a student with the total and tags, never a total still waiting (N1 N2)', () => {
  expect(totalOf(made('ava'), 'levels')).toBe('7 / 10');
  expect(totalOf(made('ava', waiting), 'levels')).toBe('');
  expect(totalOf(made('ava', { score }), 'points')).toBe('8 / 10 · 80%');
  expect(totalOf(made('ava'), 'points')).toBe('');
  expect(totalOf(made('ava', { status: 'EXC' }), 'levels')).toBe('');
  expect(tagsOf(made('ava', { tries: two, status: 'LATE' }), 'best')).toEqual(['Best of 2 Tries', 'Late']);
  expect(tagsOf(made('ava', { tries: two, isReopened: true }), 'latest')).toEqual(['Latest of 2 Tries', 'Reopened']);
  expect(tagsOf(made('ava', notSent), 'best')).toEqual(['Not Sent']);
});

it('says why a student’s answers don’t show', () => {
  expect(isSetAside(made('ava', { status: 'NS' }))).toBe(true);
  expect(isSetAside(made('ava', { status: 'LATE' }))).toBe(false);
  expect(whyNoAnswers(made('ava', { status: 'EXC' }))).toBe('Their answers are hidden while they are Excused.');
  expect(whyNoAnswers(made('ava', { ...notSent, status: 'NS' }))).toBe('');
  expect(whyNoAnswers(made('ava'))).toBe('');
  expect(whyNoAnswers(made('ava', notSent))).toBe('Not sent yet.');
  expect(whyNoAnswers(made('ava', { ...notSent, isReopened: true }))).toBe('One more try is waiting for them.');
  expect(whyNoAnswers(made('ava', { ...notSent, isAnswering: true }))).toMatch(/^Answering now/);
});

it('says which try counts, and gives each its points, but on Complete/Incomplete (N15)', () => {
  expect(triesWords(made('ava'))).toBe('');
  expect(triesWords(made('ava', { tries: two, countedTry: 2 }))).toBe('Try 2 counts.');
  expect(triesWords(made('ava', { tries: two, countedTry: null }))).toMatch(/^Waiting for a short answer/);
  expect([tryName(oneTry, 'levels'), tryName(oneTry, 'complete')]).toEqual(['Try 1 · 7 / 10', 'Try 1']);
});

it('opens the student asked for, else the first who sent it, and steps between those who did (N5)', () => {
  const [ava, ben, cal, dee] = [made('ava', notSent), made('ben'), made('cal', notSent), made('dee')];
  const all = [ava, ben, cal, dee];
  expect(openAt(all, cal.id)).toBe(cal);
  expect(openAt(all, toStudentId('gone'))).toBe(ben);
  expect(openAt([ava, cal], null)).toBe(ava);
  expect(openAt([], null)).toBeUndefined();
  expect(besides(all, ben)).toEqual({ previous: undefined, next: dee });
  expect(besides(all, cal)).toEqual({ previous: ben, next: dee });
});

it('says what went wrong, and never that old answers are new', () => {
  const quiz: Quiz = { scoring: 'levels', counts: 'best', hasCorrections: false, students: [] };
  expect(noticeOf('here', quiz)).toBeNull();
  expect(noticeOf('here', { ...quiz, hasCorrections: true })?.title).toBe('This Quiz Has Corrections');
  expect(noticeOf('failed', null)).toMatchObject({ title: 'The Answers Didn’t Load', canTryAgain: true });
  expect(noticeOf('failed', quiz)?.hint).toMatch(/as they were last read/);
  expect([noticeOf('draft', null), noticeOf('none', null), noticeOf('gone', null)].map(each => each?.title)).toEqual([
    'Not Assigned Yet',
    'No Quiz Here',
    'Quiz Not Found',
  ]);
});

it('marks an answer by a sign and a name, and a level by its name', () => {
  const mark: AnswerMark = {
    result: 'partly',
    points: '1 / 2',
    level: 0,
    levelName: '',
    rightAnswer: '',
    isFullPoints: false,
  };
  expect(signOf(mark)).toEqual({ sign: '½', name: 'Partly Right' });
  expect(signOf({ ...mark, result: 'level', level: 3, levelName: 'Proficient' }).name).toBe('Proficient');
});
