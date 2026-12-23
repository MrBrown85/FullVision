import { expect, it } from 'vitest';
import { emptyPage } from '../model/emptyPage.ts';

const ALL = { problem: '', students: 2, assessments: 3, shownStudents: 2, shownAssessments: 3 };

it('shows the grid when there is something in it', () => {
  expect(emptyPage(ALL, 'mia')).toBeNull();
});

it('never calls a class that could not be opened empty', () => {
  const none = { students: 0, assessments: 0, shownStudents: 0, shownAssessments: 0 };
  const problem = 'This class could not be loaded.';
  expect(emptyPage({ ...none, problem }, '')).toEqual({ text: problem, wayOut: null });
});

it('says what the class is missing', () => {
  const none = { ...ALL, students: 0, shownStudents: 0 };
  expect(emptyPage({ ...none, assessments: 0, shownAssessments: 0 }, '')).toEqual({
    text: 'This class has no students or assessments yet.',
    wayOut: 'addStudents',
  });
  expect(emptyPage(none, '')).toEqual({ text: 'No students in this class yet.', wayOut: 'addStudents' });
  expect(emptyPage({ ...ALL, assessments: 0, shownAssessments: 0 }, '')?.wayOut).toBeNull();
});

it('offers the way back from filters, a search, and a link to students who left', () => {
  expect(emptyPage({ ...ALL, shownAssessments: 0 }, '')?.wayOut).toBe('clearFilters');
  const nobody = { ...ALL, shownStudents: 0 };
  expect(emptyPage(nobody, ' Zed ')).toEqual({ text: 'No students match “Zed”.', wayOut: 'clearSearch' });
  expect(emptyPage(nobody, ' ')?.wayOut).toBe('showAllStudents');
});
