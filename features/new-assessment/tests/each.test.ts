import { expect, it, vi } from 'vitest';
import { ALONE } from '../../../data-api/assessmentFields.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { backToGroup, readEachRows } from '../../../data-api/eachStudent.ts';
import {
  toAssessmentId,
  toClassId,
  toCompetencyId,
  toLinkedTagId,
  toRowId,
  toStudentId,
} from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { draftOf, NO_LINK } from '../model/draft.ts';
import { eachQuestion, eachSettings, eachTicks, isEachHeld } from '../model/each.ts';
import type { AssessmentForm } from '../model/form.ts';

vi.mock('../../../data-api/choosable.ts', () => ({ readChoosable: vi.fn() }));
vi.mock('../../../data-api/eachStudent.ts', () => ({ readEachRows: vi.fn(), backToGroup: vi.fn() }));
vi.mock('../../../data-api/students.ts', () => ({ readStudents: vi.fn() }));

const [plan, id] = [toCompetencyId('plan'), toAssessmentId('lab')];
const row = toRowId('plan');
const draft = draftOf({
  id,
  title: 'Lab',
  description: '',
  categoryId: null,
  moduleId: null,
  assigned: '',
  due: '',
  scoring: 'competencies',
  outOf: null,
  rubricId: null,
  competencyIds: [plan],
  kind: '',
  core: [],
  factor: 1,
  showsFactored: false,
  together: { ...ALONE, way: 'pair' },
});
const formWith = (each: Readonly<Record<string, boolean>>, changes: Partial<typeof draft> = {}): AssessmentForm => ({
  classId: toClassId('sci8'),
  editing: { id, isDraft: false, scored: 2 },
  link: NO_LINK,
  first: draft,
  draft: { ...draft, each, ...changes },
  offers: [],
  gone: [],
  isAnother: false,
  isRubricLost: false,
});

vi.mocked(readChoosable).mockReturnValue([
  { id: plan, storedAs: toLinkedTagId('plan'), code: 'C1', name: 'Plan', wording: '', colour: '' },
]);
vi.mocked(readEachRows).mockReturnValue({ rows: [row], owned: [], isKnown: true });

it('has a tick on pair or group work scored by levels alone, and writes only what changed (L10, L11)', () => {
  expect(eachTicks(formWith({}))).toEqual([{ id: row, name: 'Plan', was: true, isOn: true }]);
  expect(eachTicks(formWith({}, { scoring: 'points' }))).toEqual([]);
  expect(eachTicks(formWith({}, { together: ALONE }))).toEqual([]);
  expect(eachSettings(formWith({}))).toEqual([]);
  expect(eachSettings(formWith({ [row]: false }))).toEqual([{ rowId: row, isEach: false, wasEach: false }]);
});

it('asks only when a student’s mark would move, and names them (L12)', () => {
  const [ava, ben] = [toStudentId('ava'), toStudentId('ben')];
  const named = (student: typeof ava, name: string): Student => ({
    id: student,
    name,
    shortName: '',
    firstName: '',
    lastName: '',
    pronouns: '',
    number: '',
    flagged: false,
    initials: '',
    colour: '',
    designations: [],
  });
  vi.mocked(readStudents).mockReturnValue([named(ava, 'Ava Lee'), named(ben, 'Ben Roy')]);
  vi.mocked(backToGroup).mockReturnValue({ takes: [ava], held: ['mark', 'comment'], apart: [] });
  const question = eachQuestion(formWith({ [row]: false }), {});
  expect(question?.title).toBe('Grade Plan as a Group?');
  expect(question?.message).toMatch(/Ava Lee has nothing on Plan yet and will take the group’s mark and comment/);
  vi.mocked(backToGroup).mockReturnValue({ takes: [], held: ['mark'], apart: [ava, ben] });
  expect(eachQuestion(formWith({ [row]: false }), {})).toBeNull();
});

it('holds the save while the rubric isn’t here (L14)', () => {
  vi.mocked(readEachRows).mockReturnValue({ rows: [row], owned: [], isKnown: false });
  expect([isEachHeld(formWith({ [row]: false })), isEachHeld(formWith({}))]).toEqual([true, false]);
});
