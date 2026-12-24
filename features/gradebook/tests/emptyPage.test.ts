import { expect, it } from 'vitest';
import { emptyPage } from '../model/emptyPage.ts';

const ALL = {
  problem: null,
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

const DIDNT_LOAD = {
  text: 'This Class Didn’t Load',
  hint: 'Check your internet connection, then try again. Nothing you saved is lost.',
};

it('shows the grid when there is something in it', () => {
  expect(emptyPage(ALL, 'mia')).toBeNull();
});

it('never calls a class that could not be opened empty', () => {
  const failed = { ...NOTHING, state: 'failed', problem: 'failed' } as const;
  expect(emptyPage(failed, '')).toEqual({ ...DIDNT_LOAD, wayOut: 'tryAgain' });
  // No copy on this device and no internet has its own words.
  expect(emptyPage({ ...failed, problem: 'offline', canTryAgain: false }, '')).toEqual({
    text: 'This class needs a connection to open the first time after the update.',
    hint: '',
    wayOut: null,
  });
});

it('says what the class is missing', () => {
  expect(emptyPage(NOTHING, '')).toEqual({
    text: 'This class has no students or assessments yet.',
    hint: '',
    wayOut: 'addStudents',
  });
  expect(emptyPage(NO_STUDENTS, '')).toEqual({
    text: 'No students in this class yet.',
    hint: '',
    wayOut: 'addStudents',
  });
  expect(emptyPage(NO_WORK, '')?.wayOut).toBeNull();
});

it.each([
  ['coming', { text: 'Loading this class…', hint: '', wayOut: null }],
  ['unchecked', { text: 'Checking for updates…', hint: '', wayOut: null }],
  ['failed', { ...DIDNT_LOAD, wayOut: 'tryAgain' }],
] as const)('never says a class has none while it is %s', (state, said) => {
  for (const none of [NOTHING, NO_STUDENTS, NO_WORK]) {
    const empty = emptyPage({ ...none, state }, '');
    expect(empty?.text).not.toMatch(/yet/);
    expect(empty).toEqual(said);
  }
  // What is here shows, whatever is on its way.
  expect(emptyPage({ ...ALL, state }, '')).toBeNull();
});

it('offers Try Again only where asking may help: not with no internet, nor once the sign-in has ended', () => {
  const failed = { ...NOTHING, state: 'failed', canTryAgain: false } as const;
  for (const problem of [null, 'failed', 'offline'] as const)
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
  expect(emptyPage(nobody, ' Zed ')).toEqual({ text: 'No students match “Zed”.', hint: '', wayOut: 'clearSearch' });
  expect(emptyPage(nobody, ' ')?.wayOut).toBe('showAllStudents');
});
