import { expect, it } from 'vitest';
import type { StudentFigures } from '../../../data-api/studentPage.ts';
import { openTab, tabLinked, tabsOf } from '../model/tabs.ts';
import { FIGURES } from './made.ts';

const LINK = { tab: '', observation: '', last: '', hasWork: true, hadWork: true };
const figuresOf = (says: Partial<StudentFigures>, isWhole = true) =>
  Object.fromEntries(tabsOf({ ...FIGURES, ...says }, isWhole).map(({ id, figure, needs }) => [id, [figure, needs]]));

it('opens the tab the link names, then Observations for one observation, then the last one here (A2)', () => {
  expect(openTab({ ...LINK, tab: 'comps', observation: 'n1', last: 'grades' })).toBe('comps');
  expect(openTab({ ...LINK, observation: 'n1', last: 'grades' })).toBe('evidence');
  expect(openTab({ ...LINK, tab: 'nonsense', last: 'grades' })).toBe('grades');
  expect(openTab(LINK)).toBe('overview');
});

it('knows the tab a link asks for, for the next student in the list (A6)', () => {
  expect([tabLinked('grades', 'n1'), tabLinked('', 'n1'), tabLinked('', '')]).toEqual(['grades', 'evidence', null]);
});

it('opens the tab that took an old one in (A3)', () => {
  expect(['goals', 'assess', 'breakdown'].map(tab => openTab({ ...LINK, tab }))).toEqual([
    'profile',
    'grades',
    'grades',
  ]);
  expect(openTab({ ...LINK, last: 'goals' })).toBe('profile');
});

it('passes over Work while it isn’t shown, and goes to Overview when it leaves (D8 D9)', () => {
  const hidden = { ...LINK, tab: 'work', last: 'grades', hasWork: false, hadWork: false };
  expect(openTab({ ...LINK, tab: 'work', last: 'grades' })).toBe('work');
  expect(openTab(hidden)).toBe('grades');
  expect(openTab({ ...hidden, observation: 'n1' })).toBe('evidence');
  expect(openTab({ ...hidden, last: 'work' })).toBe('overview');
  expect(openTab({ ...hidden, hadWork: true })).toBe('overview');
  expect(figuresOf({})).not.toHaveProperty('work');
});

it('says one figure on each tab, as a badge when it needs the teacher (D4 D5 D6 D7 D10 D11 D12)', () => {
  expect(figuresOf({ work: { pieces: 3, toGrade: 0 } })).toEqual({
    overview: ['0 Missing', null],
    comps: ['Not Scored', null],
    grades: ['38 Pieces', null],
    work: ['3 Pieces', null],
    evidence: ['0 Notes', null],
    profile: ['0 Goals', null],
  });
  const busy = {
    missing: ['Lab Report', 'Quiz 2'],
    scored: 20,
    proficient: 19,
    work: { pieces: 3, toGrade: 1 },
    goals: 2,
  };
  expect(figuresOf({ ...busy, notes: 1, assessments: 1, reflections: { count: 0, waiting: 0 } })).toEqual({
    overview: ['2 Missing', 'missing'],
    comps: ['19 of 27 Proficient', null],
    grades: ['1 Piece', null],
    work: ['1 to Grade', 'todo'],
    evidence: ['1 Note', null],
    profile: ['2 Goals', null],
  });
  expect(figuresOf({ ...busy, level: null })['comps']).toEqual(['20 of 27 Scored', null]);
  expect(figuresOf({ ...busy, reflections: { count: 3, waiting: 0 } })['profile']).toEqual(['3 Reflections', null]);
  expect(figuresOf({ ...busy, reflections: { count: 3, waiting: 1 } })['profile']).toEqual(['1 to Answer', 'todo']);
});

it('says none only of a class known to be whole, and what there is of any (D4 D5 D6 D7 D10 D12)', () => {
  const blank = ['', null];
  expect(figuresOf({ assessments: 0, work: { pieces: 0, toGrade: 0 } }, false)).toEqual({
    overview: blank,
    comps: blank,
    grades: blank,
    work: blank,
    evidence: blank,
    profile: blank,
  });
  expect(
    figuresOf({ missing: ['Lab'], scored: 2, notes: 1, goals: 1, work: { pieces: 1, toGrade: 0 } }, false),
  ).toEqual({
    overview: ['1 Missing', 'missing'],
    comps: ['0 of 27 Proficient', null],
    grades: ['38 Pieces', null],
    work: ['1 Piece', null],
    evidence: ['1 Note', null],
    profile: ['1 Goal', null],
  });
});

it('says nothing of a part still to come, and that a refused one isn’t loaded (D7 D11 D12)', () => {
  const work = { pieces: 0, toGrade: 0 };
  const said = (load: 'reading' | 'failed', reflections: StudentFigures['reflections']) => {
    const { work: atWork, profile } = figuresOf({
      work,
      reflections,
      sent: { work: load, feedback: load, answers: load },
    });
    return [atWork, profile];
  };
  const [blank, failed] = [
    ['', null],
    ['Not Loaded', null],
  ];
  for (const reflections of [null, { count: 0, waiting: 0 }]) {
    expect(said('reading', reflections)).toEqual([blank, blank]);
    expect(said('failed', reflections)).toEqual([failed, failed]);
  }
  expect(figuresOf({ goals: null })['profile']).toEqual(blank);
  // Goals that are here wait too, while the reflections that would take their place may still come.
  const waits = (feedback: 'reading' | 'failed') =>
    figuresOf({ goals: 2, reflections: { count: 0, waiting: 0 }, sent: { work: 'here', feedback, answers: 'here' } });
  expect([waits('reading')['profile'], waits('failed')['profile']]).toEqual([blank, failed]);
});
