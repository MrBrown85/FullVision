import { expect, it } from 'vitest';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { ClassCompetencies } from '../../../data-api/competencies.ts';
import {
  toAssessmentId,
  toCategoryId,
  toCompetencyId,
  toFolderId,
  toModuleId,
  toStudentId,
} from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import {
  chips,
  folderTick,
  NO_FILTERS,
  shownAssessments,
  shownStudents,
  toggled,
  toggleFolder,
} from '../model/filters.ts';

const student = (id: string, name: string, firstName: string, lastName: string, number: string): Student => ({
  id: toStudentId(id),
  name,
  shortName: firstName,
  firstName,
  lastName,
  number,
  pronouns: '',
  flagged: false,
  initials: '',
  colour: '',
});
const CLASS = [
  student('s1', 'Teddy Okafor', 'Theodore', 'Okafor', '100234'),
  student('s2', 'Mia Chen', 'Mia', 'Chen', '100999'),
];
const found = (search: string, only: string[] = []) =>
  shownStudents(CLASS, search, only.map(toStudentId)).map(({ id }) => String(id));

const piece = (id: string, assigned: string, more: Partial<Assessment> = {}): Assessment => ({
  id: toAssessmentId(id),
  title: id,
  scoring: 'levels',
  outOf: null,
  rows: [],
  due: '',
  assigned,
  categoryId: null,
  moduleId: null,
  competencyIds: [],
  ...more,
});
const [reading, writing, speaking] = ['reading', 'writing', 'speaking'].map(toCompetencyId);
if (!reading || !writing || !speaking) throw new Error('no competencies');
const [tests, labs, unit] = [toCategoryId('tests'), toCategoryId('labs'), toModuleId('unit')];
const WORK = [
  piece('quiz', '2026-10-02', { categoryId: tests, competencyIds: [reading] }),
  piece('undated', ''),
  piece('lab', '2026-09-20', { categoryId: labs, moduleId: unit, competencyIds: [reading, writing] }),
];
const shown = (filters = {}, newestFirst = false) =>
  shownAssessments(WORK, { ...NO_FILTERS, ...filters }, newestFirst).map(({ title }) => title);

const folder = {
  id: toFolderId('literacy'),
  name: 'Literacy',
  competencies: [
    { id: reading, name: 'Reading' },
    { id: writing, name: 'Writing' },
  ],
};
const COMPETENCIES: ClassCompetencies = { folders: [folder], loose: [{ id: speaking, name: 'Speaking' }] };

it('finds a student by shown name, first name, last name or number, whatever the case', () => {
  for (const search of ['teddy', 'THEO', ' okaf ', '0234', 'teddy ok']) expect(found(search), search).toEqual(['s1']);
  expect(found('')).toEqual(['s1', 's2']);
  expect(found('nobody')).toEqual([]);
});

it('shows only the students a link names, and searches among them', () => {
  expect(found('', ['s2'])).toEqual(['s2']);
  expect(found('teddy', ['s2'])).toEqual([]);
});

it('puts the columns in date order, either way', () => {
  expect(shown()).toEqual(['undated', 'lab', 'quiz']);
  expect(shown({}, true)).toEqual(['quiz', 'lab', 'undated']);
});

it('needs one choice of each kind of filter that is on', () => {
  expect(shown({ categories: [tests, labs] })).toEqual(['lab', 'quiz']);
  expect(shown({ competencies: [writing] })).toEqual(['lab']);
  expect(shown({ categories: [tests], modules: [unit] })).toEqual([]);
});

it('ticks and clears a folder as one', () => {
  expect(folderTick(folder, [])).toBe('none');
  expect(folderTick(folder, [reading, speaking])).toBe('some');
  expect(toggleFolder(folder, [reading, speaking])).toEqual([speaking, reading, writing]);
  expect(toggleFolder(folder, [speaking, reading, writing])).toEqual([speaking]);
  expect(toggled(toggled<string>([], 'a'), 'a')).toEqual([]);
});

it('gives a whole folder one chip and part of one a chip each, and each × takes off only its own', () => {
  const has = {
    categories: [{ id: tests, name: 'Tests', weight: 60 }],
    modules: [{ id: unit, name: 'Unit 1' }],
    competencies: COMPETENCIES,
  };
  const all = {
    categories: [tests],
    modules: [unit],
    competencies: [writing, speaking, reading],
    students: [toStudentId('s1')],
  };
  const words = (filters: typeof all) => chips(filters, has).map(({ text }) => text);
  expect(words(all)).toEqual(['Tests', 'Unit 1', 'Literacy', 'Speaking', 'Showing 1 Student']);
  expect(words({ ...all, competencies: [writing], students: CLASS.map(({ id }) => id) })).toEqual([
    'Tests',
    'Unit 1',
    'Writing',
    'Showing 2 Students',
  ]);
  expect(chips(all, has).map(({ without }) => without)).toEqual([
    { ...all, categories: [] },
    { ...all, modules: [] },
    { ...all, competencies: [speaking] },
    { ...all, competencies: [writing, reading] },
    { ...all, students: [] },
  ]);
  expect(chips(NO_FILTERS, has)).toEqual([]);
});
