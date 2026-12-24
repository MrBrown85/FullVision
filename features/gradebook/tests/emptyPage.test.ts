import { expect, it } from 'vitest';
import { emptyPage } from '../model/emptyPage.ts';

const ALL = {
  problem: '',
  state: 'here',
  canTryAgain: true,
  students: 2,
  assessments: 3,
  shownStudents: 2,
  shownAssessments: 3,
} as const;
const NO_STUDENTS = { ...ALL, students: 0, shownStudents: 0 };
const NO_WORK = { ...ALL, assessments: 0, shownAssessments: 0 };
const NOTHING = { ...NO_STUDENTS, assessments: 0, shownAssessments: 0 };

it('shows the grid when there is something in it', () => {
  expect(emptyPage(ALL, 'mia')).toBeNull();
});

it('never calls a class that could not be opened empty', () => {
  const problem = 'This class could not be loaded.';
  expect(emptyPage({ ...NOTHING, state: 'failed', problem }, '')).toEqual({ text: problem, wayOut: 'tryAgain' });
});

it('says what the class is missing', () => {
  expect(emptyPage(NOTHING, '')).toEqual({
    text: 'This class has no students or assessments yet.',
    wayOut: 'addStudents',
  });
  expect(emptyPage(NO_STUDENTS, '')).toEqual({ text: 'No students in this class yet.', wayOut: 'addStudents' });
  expect(emptyPage(NO_WORK, '')?.wayOut).toBeNull();
});

it.each([
  ['coming', 'Loading this class…', null],
  ['unchecked', 'Checking for updates…', null],
  ['failed', 'This Class Didn’t Load', 'tryAgain'],
] as const)('never says a class has none while it is %s', (state, text, wayOut) => {
  for (const none of [NOTHING, NO_STUDENTS, NO_WORK]) {
    const empty = emptyPage({ ...none, state }, '');
    expect(empty?.text).not.toMatch(/yet/);
    expect(empty).toEqual({ text, wayOut });
  }
  // What is here shows, whatever is on its way.
  expect(emptyPage({ ...ALL, state }, '')).toBeNull();
});

it('offers Try Again only where asking may help: not with no internet, nor once the sign-in has ended', () => {
  const failed = { ...NOTHING, state: 'failed', canTryAgain: false } as const;
  for (const problem of ['', 'This class needs a connection.'])
    expect(emptyPage({ ...failed, problem }, '')?.wayOut).toBeNull();
});

it('says an empty class is empty with no internet too', () => {
  for (const none of [NOTHING, NO_STUDENTS, NO_WORK])
    expect(emptyPage({ ...none, state: 'offline' }, '')).toEqual(emptyPage(none, ''));
  expect(emptyPage({ ...NOTHING, state: 'offline' }, '')?.wayOut).toBe('addStudents');
});

it('offers the way back from filters, a search, and a link to students who left', () => {
  expect(emptyPage({ ...ALL, shownAssessments: 0 }, '')?.wayOut).toBe('clearFilters');
  const nobody = { ...ALL, shownStudents: 0 };
  expect(emptyPage(nobody, ' Zed ')).toEqual({ text: 'No students match “Zed”.', wayOut: 'clearSearch' });
  expect(emptyPage(nobody, ' ')?.wayOut).toBe('showAllStudents');
});
