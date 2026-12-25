import { expect, it } from 'vitest';
import type { Quiz, QuizStudent } from '../../../data-api/quizzes.ts';
import {
  afterMark,
  besides,
  changedOnly,
  figureOf,
  lineOf,
  openAt,
  shownOnly,
  tagsOf,
  totalOf,
  whyNone,
} from '../model/card.ts';
import { made, madePlan, madeQuiz, notSent, oneTry } from './made.ts';

const suggested = { score: '8', outOf: '10', percent: '80%' };

it('gives each student a figure in the list, or says why there is none (N2 N3)', () => {
  const says = (more: Partial<QuizStudent>, scoring: Quiz['scoring'] = 'levels') =>
    figureOf(made('Ava', more), scoring).words;
  const waiting = { state: 'waiting', total: '' } as const;
  expect(says({})).toBe('7 / 10');
  expect(says(waiting)).toBe('To Assess');
  expect(says({ score: { saved: null, suggested } }, 'points')).toBe('8 / 10');
  // A saved score is the student's, whatever waits.
  expect(says({ ...waiting, score: { saved: { ...suggested, score: '9' }, suggested: null } }, 'points')).toBe(
    '9 / 10',
  );
  expect(says({ ...notSent, isAnswering: true })).toBe('Answering Now');
  expect(says({ ...notSent, isAnswering: true, isReopened: true })).toBe('Reopened');
  expect(says({ ...notSent, writesLater: 'Writes Dec 9' })).toBe('Writes Dec 9');
  expect(says({ status: 'missing', isSetAside: true })).toBe('Missing');
  expect(says({ status: 'late' })).toBe('7 / 10');
  expect(says({ complete: { saved: null, suggested: false, blanks: 2 } }, 'complete')).toBe('2 Blanks');
  expect(says({ complete: { saved: false, suggested: true, blanks: 2 } }, 'complete')).toBe('Incomplete');
});

it('shows the grade given to one who never sent it, but not over a status (N17)', () => {
  const nine = { saved: { ...suggested, score: '9' }, suggested: null };
  const ava = made('Ava', { ...notSent, score: nine });
  expect([figureOf(ava, 'points').words, whyNone(ava)]).toEqual(['9 / 10', '']);
  const complete = { saved: true, suggested: null, blanks: 0 };
  expect(figureOf(made('Ava', { ...notSent, complete }), 'complete').words).toBe('Complete');
  // On levels the list has only a total, which one who never sent it has none of.
  expect(figureOf(made('Ava', notSent), 'levels').words).toBe('Not Sent');
  const missing = { ...ava, status: 'missing', isSetAside: true } as const;
  expect([figureOf(missing, 'points').words, whyNone(missing)]).toEqual(['Missing', 'Missing']);
});

it('heads a student with the total, which try counts, and that a confirmed grade has changed (N4 U13 X13)', () => {
  const ava = made('Ava', { tries: [oneTry, { ...oneTry, number: 2 }], score: { saved: null, suggested } });
  expect(totalOf(ava, 'points')).toBe('8 / 10 · 80%');
  expect(tagsOf(ava, 'best', madePlan())).toEqual(['Best of 2 Tries']);
  const changed = madePlan({ changed: [ava.id] });
  expect(tagsOf(ava, 'latest', changed)).toEqual(['Changed Since Confirmed', 'Latest of 2 Tries']);
  expect(tagsOf({ ...ava, isReturned: true }, 'latest', changed)[0]).toBe('Changed Since Returned');
});

it('opens the student asked for, else the first who sent it, and steps between those who did (N1 N5 N13)', () => {
  const [ava, ben, cal, dee] = [made('Ava', notSent), made('Ben'), made('Cal', notSent), made('Dee')];
  const all = [ava, ben, cal, dee];
  expect(openAt(all, cal.id)).toBe(cal);
  expect(openAt(all, null)).toBe(ben);
  expect(besides(all, cal)).toEqual({ previous: ben, next: dee });
  const marked = { complete: { saved: true, suggested: true, blanks: 0 } };
  const left = made('Eve', { complete: { ...marked.complete, saved: null } });
  expect(afterMark([ben, made('Dee', marked), left], ben)).toBe(left);
  expect(afterMark([ben], ben)).toBe(ben);
});

it('says on Assignments what is left to do, and lists the students it means (M1 M2 U14 V6)', () => {
  const [ava, ben] = [made('Ava', { hasSentFixes: true }), made('Ben')];
  const quiz = madeQuiz({ students: [ava, ben], sent: 2, toAssess: 3 });
  const confirm = { students: 2, title: '', message: '', yes: '' };
  expect(lineOf(quiz, madePlan({ confirm }))).toEqual({ words: '2 Answered · Confirm Levels', onlyChanged: false });
  const changed = madePlan({ changed: [ava.id, ben.id] });
  expect(lineOf(quiz, changed)).toEqual({
    words: '2 Answered · 1 Sent Fixes · 1 Changed · 3 to Assess',
    onlyChanged: true,
  });
  expect(lineOf(madeQuiz(), madePlan()).words).toBe('No Answers Yet');
  expect(changedOnly(quiz.students, changed)?.words).toBe('2 Changed Students');
  expect(changedOnly(quiz.students, madePlan())).toEqual({ students: [ava], words: '1 Student Sent Fixes' });
  expect(changedOnly([ben], madePlan())).toBeNull();
});

it('lists only the students Show means, and the class where that is no one (M7)', () => {
  const [ava, ben] = [made('Ava'), made('Ben')];
  expect(shownOnly([ava, ben], 'toGrade', [ben.id])).toEqual({ students: [ben], words: 'To Grade' });
  expect(shownOnly([ava, ben], 'toGrade', [])).toBeNull();
  expect(shownOnly([ava, ben], null, [ben.id])).toBeNull();
});
