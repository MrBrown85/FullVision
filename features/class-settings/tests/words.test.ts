import { expect, it } from 'vitest';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { toClassId } from '../../../data-api/ids.ts';
import { classBadge, classHeader, classLine } from '../model/words.ts';

const made = (more: Partial<ClassDetails> = {}): ClassDetails => ({
  id: toClassId('c1'),
  firstId: 'c1',
  name: 'Science 8',
  block: 'A',
  blockLabel: 'Block A',
  grade: '8',
  description: '',
  lateWork: '',
  archived: false,
  colour: '',
  problem: null,
  students: 27,
  ...more,
});

it('puts a short block on the classBadge, or the name’s first letters (B4)', () => {
  const lunch = { block: 'Lunch club', blockLabel: 'Lunch club' };
  expect([made(), made(lunch), made({ block: '', name: 'art' })].map(classBadge)).toEqual(['A', 'S8', 'A']);
  expect(classBadge(made({ block: '', name: '' }))).toBe('?');
});

it('says a class’s block and students, and that it is loading, didn’t load or is archived (B3, B5)', () => {
  expect(classLine(made(), 'here')).toBe('Block A · 27 Students');
  expect(classLine(made({ blockLabel: '', students: 1 }), 'here')).toBe('1 Student');
  expect(classLine(made({ students: null }), 'here')).toBe('Block A · Loading…');
  expect(classLine(made({ students: null, problem: 'failed' }), 'here')).toBe('Block A · Not Loaded');
  expect(classLine(made({ archived: true }), 'here')).toBe('27 Students · Archived');
  // Today's says "0 Students" of one not read yet.
  expect(classLine(made({ archived: true, students: null }), 'here')).toBe('Archived');
});

it('says the class’s block, grade and counts in the header (P1)', () => {
  expect(classHeader(made(), 'here', 1, 12)).toBe('Block A · Grade 8 · 27 Students · 1 Assessment · 12 Competencies');
  expect(classHeader(made({ blockLabel: '', grade: '', students: 0 }), 'here', 0, 1)).toBe(
    '0 Students · 0 Assessments · 1 Competency',
  );
});

it('gives no counts of a class that didn’t load, unless this device holds its students', () => {
  const none = made({ students: 0 });
  expect(classHeader(none, 'failed', 0, 0)).toBe('Block A · Grade 8');
  expect(classLine(none, 'failed')).toBe('Block A · Not Loaded');
  expect(classLine(none, 'offline')).toBe('Block A · 0 Students');
  expect(classHeader(made(), 'failed', 1, 12)).toContain('27 Students');
});
