/**
 * A filter keeps the id it was given, and something just made gets the server's id when its save returns. The filter
 * follows it, on the Gradebook's rows and columns and on its chips (features/gradebook/model/filters.ts).
 */
import './setup.js';
import { beforeEach, expect, it } from 'vitest';
import { chips, filtersNow, NO_FILTERS } from '../features/gradebook/model/filters.ts';
import { firstChoices, readSheet } from '../features/gradebook/model/sheet.ts';
import { readCategories } from '../data-api/assessments.ts';
import { readCompetencies, readModules } from '../data-api/competencies.ts';
import { _rekey } from '../shared/data-rekey.ts';

const CID = 'c1';
const NAMED = '90000000-0000-4000-8000-000000000000';
/** What each kind of filter is set to, and the kind of row it names (a competency is a section of the learning map). */
const FILTERS = [
  ['students', 'student', 'st1'],
  ['categories', 'category', 'cat1'],
  ['modules', 'module', 'mod1'],
  ['competencies', 'section', 'sec1'],
];

beforeEach(() => {
  COURSES = { [CID]: { id: CID, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' } };
  saveStudents(CID, [
    { id: 'st1', firstName: 'Ann', lastName: 'Zed' },
    { id: 'st2', firstName: 'Bo', lastName: 'Young' },
  ]);
  saveLearningMap(CID, {
    _customized: true,
    subjects: [{ id: 'sub1', name: 'Science' }],
    sections: [{ id: 'sec1', subject: 'sub1', name: 'Questioning', tags: [{ id: 'T1', label: 'Q' }] }],
  });
  saveCategories(CID, [{ id: 'cat1', name: 'Labs' }]);
  saveModules(CID, [{ id: 'mod1', name: 'Unit 1' }]);
  saveAssessments(CID, [
    { id: 'a1', title: 'Lab', date: '2026-10-01', categoryId: 'cat1', moduleId: 'mod1', tagIds: ['T1'] },
    { id: 'a2', title: 'Quiz', date: '2026-10-02', tagIds: [] },
  ]);
  _idRekeys = {};
  _learningMapIdRemap = {};
});

it.each(FILTERS)('a filter on %s still shows the same once the server names what it is on (B19)', (list, kind, id) => {
  const filters = { ...NO_FILTERS, [list]: [id] };
  const has = () => ({
    categories: readCategories(CID),
    modules: readModules(CID),
    competencies: readCompetencies(CID),
  });
  const seen = () => {
    const { rows, pieces } = readSheet(CID, { ...firstChoices(), filters });
    return [rows.map(({ student }) => student.name), pieces.map(({ assessment }) => assessment.title)];
  };
  const words = () => chips(filters, has()).map(({ text }) => text);
  const before = { seen: seen(), words: words() };
  expect(before.words).toHaveLength(1);
  expect(before.seen).toEqual(
    list === 'students' ? [['Ann Zed'], ['Quiz', 'Lab']] : [['Bo Young', 'Ann Zed'], ['Lab']],
  );
  // The same filters back while nothing is renamed: the address keeps its link.
  expect(filtersNow(filters)).toBe(filters);

  _rekey(CID, kind, id, NAMED);
  expect({ seen: seen(), words: words() }).toEqual(before);
  expect(filtersNow(filters)).toEqual({ ...NO_FILTERS, [list]: [NAMED] });
  expect(filtersNow(filters)).toBe(filtersNow(filters));
  expect(chips(filters, has()).map(({ without }) => without)).toEqual([NO_FILTERS]);
});
