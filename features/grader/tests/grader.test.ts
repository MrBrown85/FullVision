import { expect, it, vi } from 'vitest';
import type { GraderReads } from '../model/grader.ts';
import { readGrader } from '../model/grader.ts';
import {
  ana,
  ben,
  cy,
  group,
  madeDoor,
  madeMark,
  madeMarking,
  madePlace,
  madeWork,
  ROW,
  SIX,
  UNKNOWN_ROWS,
} from './made.ts';

const shown = (more: Partial<GraderReads> = {}) => readGrader(madePlace(), madeDoor(more));
const work = (more: Parameters<typeof madeWork>[0]) => ({ readAssessment: () => madeWork(more) });

it('closes once its assessment or its student is gone (A17)', () => {
  expect(shown({ readAssessment: () => null })).toBe(null);
  expect(shown({ readStudents: () => [ana, cy] })).toBe(null);
});

it('names the student and the work, says what it counts as, and when it needs a category (B1, B2, B13, B14)', () => {
  const bar = shown({ ...work({ needsCategory: true }), readCountsAs: () => 'Counts as 12 points.' })?.bar;
  expect(bar).toMatchObject({ name: 'Ben Bo', count: '2 of 3', title: 'Essay', needsCategory: true });
  expect(bar?.countsAs).toBe('Counts as 12 points.');
  expect(shown(work({ title: '' }))?.bar.title).toBe('Assessment');
  expect(shown(work({ scoring: 'dibels', needsCategory: true }))?.bar.needsCategory).toBe(false);
});

it('heads the cards with the rubric’s name, or Rubric, or Competencies, and nothing on other work (L1)', () => {
  const heading = (more: Parameters<typeof madeMarking>[0]) => shown({ readMarking: () => madeMarking(more) })?.heading;
  expect(heading({})).toBe('Essay Rubric');
  expect(heading({ name: '' })).toBe('Rubric');
  expect(heading({ kind: 'competencies', name: '' })).toBe('Competencies');
  for (const scoring of ['points', 'complete', 'dibels'] as const) expect(shown(work({ scoring }))?.heading).toBe('');
});

it('has Missing, Excused and Late, no Late on a benchmark, and none for a group (L2, P3)', () => {
  const labels = (more: Partial<GraderReads>) => shown(more)?.statuses.map(({ label, isOn }) => [label, isOn]);
  expect(labels({ readMark: () => madeMark({ status: 'excused' }) })).toEqual([
    ['Missing', false],
    ['Excused', true],
    ['Late', false],
  ]);
  expect(labels(work({ scoring: 'dibels' }))?.map(([label]) => label)).toEqual(['Missing', 'Excused']);
  expect(labels({ readGradeUnits: () => [group('Group 1', ana, ben)] })).toEqual([]);
});

it('shows a group’s own mark, by its name, from the member it is kept with (P1)', () => {
  const readMark = vi.fn<GraderReads['readMark']>(() => madeMark());
  const page = shown({ readGradeUnits: () => [group('Pair 2', ana, ben)], readMark });
  expect(page).toMatchObject({ cell: { studentId: ana.id }, bar: { name: 'Pair 2' } });
  expect(page?.comment?.placeholder).toBe('Add an overall comment for Pair 2');
  expect(readMark).toHaveBeenCalledWith(expect.objectContaining({ studentId: ana.id }));
});

it('has the grade in words at the foot, with the status before it (L6, M3)', () => {
  const grade = (status: 'missing' | 'excused' | 'late' | null, given: ReturnType<GraderReads['readGiven']>) =>
    shown({ readMark: () => madeMark({ status }), readGiven: () => given })?.grade;
  const level = { kind: 'level', words: 'Developing (1.7)', level: 2 } as const;
  const points = { kind: 'points', words: '7 of 10', level: 0 } as const;
  expect(grade(null, level)).toEqual({ words: 'Developing (1.7)', tone: 'level', level: 2 });
  expect(grade(null, points)).toEqual({ words: '7 of 10', tone: 'ink', level: 0 });
  expect(grade(null, null)).toEqual({ words: 'Not Graded', tone: 'muted', level: 0 });
  expect(grade('missing', points)).toEqual({ words: 'Missing · 7 of 10', tone: 'level', level: 1 });
  expect(grade('excused', level)).toEqual({ words: 'Excused · Developing (1.7)', tone: 'muted', level: 0 });
  expect(grade('excused', null)?.words).toBe('Excused');
  expect(grade('late', level)?.words).toBe('Developing (1.7)');
});

it('keeps the Overall Comment on every kind of work but a benchmark, open under Missing (M5, N8, L49)', () => {
  const page = shown({ readMark: () => madeMark({ locked: true, comment: 'Not in.' }) });
  expect(page).toMatchObject({ isLocked: true, comment: { text: 'Not in.', savesAfter: 800 } });
  expect(page?.comment?.placeholder).toBe('Add an overall comment for Ben');
  expect(shown(work({ scoring: 'points' }))?.comment).not.toBe(null);
  expect(shown(work({ scoring: 'dibels' }))).toMatchObject({ comment: null, grade: null });
});

it('has the Score box on points, one of two buttons on Complete, and the windows on a benchmark (L25, L35, L44)', () => {
  const box = { text: '5', outOf: '6', percent: '83%', factored: '= 20 / 24' };
  expect(shown({ ...work({ scoring: 'points' }), readScoreBox: () => box })).toMatchObject({
    kind: 'points',
    score: { ...box, spoken: 'Score, out of 6' },
    cards: [],
  });
  const complete = (mark: boolean | null) =>
    shown({ ...work({ scoring: 'complete' }), readMark: () => madeMark({ complete: mark }) })?.complete;
  expect([complete(true), complete(false), complete(null)]).toEqual(['complete', 'incomplete', 'neither']);
  const lookForReadings = vi.fn<GraderReads['lookForReadings']>();
  expect(shown({ ...work({ scoring: 'dibels' }), lookForReadings })?.benchmark?.windows).toHaveLength(2);
  expect(lookForReadings).toHaveBeenCalledOnce();
});

it('shows the level words by room until the teacher picks, and the checklists unless they were hidden (L9, L33, L34)', () => {
  expect(shown()?.levelWords).toBe('whenWide');
  expect(shown({ readLevelWords: () => 'show' })?.levelWords).toBe('always');
  expect(shown({ readLevelWords: () => 'hide' })).toMatchObject({ levelWords: 'never', offersLevelWords: true });
  expect(shown({ readMarking: () => SIX })).toMatchObject({ levelWords: 'never', offersLevelWords: false });
  expect(shown({ readLevelWords: () => 'show', readMarking: () => ({ ...SIX, kind: 'advanced' }) })?.levelWords).toBe(
    'never',
  );
  expect(shown({ hidesChecklists: () => true })?.checklistsOpen).toBe(false);
});

it('starts on the Score box, unless it is Missing or there is none (C14)', () => {
  expect(shown(work({ scoring: 'points' }))?.startsOnScore).toBe(true);
  expect(shown({ ...work({ scoring: 'points' }), readMark: () => madeMark({ locked: true }) })?.startsOnScore).toBe(
    false,
  );
  expect(shown()?.startsOnScore).toBe(false);
});

it('takes no marks until it is known whose each row is (P21), and says a quiz’s answers are elsewhere', () => {
  const page = shown({ ...UNKNOWN_ROWS });
  expect(page).toMatchObject({ cards: [], comment: null, grade: null });
  expect(page?.notHere).toMatch(/Grading is paused here/);
  expect(shown({ hasQuiz: () => true })).toMatchObject({ notHere: '', cards: [{ rowId: ROW }] });
  expect(shown({ hasQuiz: () => true })?.note).toMatch(/quiz answers/);
});
