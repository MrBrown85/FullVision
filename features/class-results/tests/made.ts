// An assessment and students' ids made for a test.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { toAssessmentId, toStudentId } from '../../../data-api/ids.ts';

export const ids = (...names: readonly string[]): readonly StudentId[] => names.map(toStudentId);

export const madeWork = (more: Partial<Assessment>): Assessment => ({
  id: toAssessmentId('work'),
  title: 'Work',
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
