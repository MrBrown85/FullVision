// A student and an assessment made for a test, with only what the test is about filled in.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Column } from '../../../data-api/columns.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import { toAssessmentId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';

export const madeStudent = (id: string, more: Partial<Student> = {}): Student => ({
  id: toStudentId(id),
  name: id,
  shortName: id,
  firstName: id,
  lastName: '',
  pronouns: '',
  number: '',
  flagged: false,
  initials: '',
  colour: '',
  designations: [],
  ...more,
});

export const madeAssessment = (id: string, more: Partial<Assessment> = {}): Assessment => ({
  id: toAssessmentId(id),
  title: id,
  scoring: 'levels',
  outOf: null,
  rows: [],
  onRubric: false,
  categoryId: null,
  moduleId: null,
  competencyIds: [],
  assigned: '',
  due: '',
  dueShort: '',
  assignedShort: '',
  together: null,
  needsCategory: false,
  colour: '',
  someSeparate: false,
  factor: '',
  ...more,
});

export const madeColumn = (id: string, more: Partial<Column> = {}): Column => ({
  rowId: toRowId(id),
  takes: 'row',
  name: id,
  isCode: true,
  colour: '',
  about: '',
  folder: '',
  iCan: [],
  ...more,
});

export const madeShown = (more: Partial<CellShown> = {}): CellShown => ({
  kind: 'none',
  text: '',
  lines: [],
  level: 0,
  word: '',
  late: false,
  outOf: null,
  outOfRange: false,
  separate: false,
  ...more,
});
