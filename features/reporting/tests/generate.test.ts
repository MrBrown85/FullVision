import { beforeAll, expect, it } from 'vitest';
import { loadCommentEngine } from '../../../data-api/commentEngine.ts';
import { hasNoMarks, keepingTheirs, meetingRow } from '../model/generate.ts';
import { typedRow } from '../model/rows.ts';
import { madeFacts } from './made.ts';

beforeAll(loadCommentEngine);
const drafted = (step: string, text = step) => ({ ...typedRow(text, { step }), isEdited: false, drafted: text });

it('puts the teacher’s sentences back after the one they followed (K14)', () => {
  const old = [drafted('grade', 'Old grade.'), typedRow('Mine.'), drafted('nextStep', 'Old step.'), typedRow('Last.')];
  const fresh = [drafted('grade', 'New grade.'), drafted('overall', 'New.'), drafted('nextStep', 'New step.')];
  expect(keepingTheirs(old, fresh).map(({ text }) => text)).toEqual([
    'New grade.',
    'Mine.',
    'New.',
    'New step.',
    'Last.',
  ]);
});

it('drafts for an IE student with no marks, and for nobody else (K18)', () => {
  const { grade } = madeFacts();
  const marked = { mine: 0, all: 4 };
  expect(hasNoMarks(madeFacts({ grade: { ...grade, marked } }))).toBe(true);
  expect(hasNoMarks(madeFacts({ grade: { ...grade, marked, basis: 'ie' } }))).toBe(false);
});

it('drafts nothing for an IE student when nothing is marked or missing: there is no problem or plan to name', () => {
  const { grade } = madeFacts();
  const none = { ...grade, basis: 'ie', letter: null, pct: null, marked: { mine: 0, all: 0 } };
  expect(hasNoMarks(madeFacts({ grade: none, work: [] }))).toBe(true);
  const missing = { count: 1, titles: ['Lab'], groups: [] };
  expect(hasNoMarks(madeFacts({ grade: none, work: [], notHandedIn: missing }))).toBe(false);
});

it('takes the teacher’s own invitation for an IE comment’s Meeting (N12)', () => {
  const mine = typedRow('Please contact me this week.');
  expect(meetingRow([mine], 'ie')).toBe(mine);
  expect(meetingRow([mine], null)).toBeNull();
});
