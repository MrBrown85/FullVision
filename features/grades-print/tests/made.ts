// A class made for a test: two pieces of work in Labs, one with no category, and three students.
import { toAssessmentId, toCategoryId, toStudentId } from '../../../data-api/ids.ts';
import type { PrintedClass, PrintedStudent, PrintedWork } from '../../../data-api/printGrades.ts';
import type { PrintChoices } from '../model/choices.ts';
import { firstChoices } from '../model/choices.ts';

export const LABS = toCategoryId('labs');
/** Tuesday, December 22, 2026, 3:04 p.m. */
export const NOW = new Date(2026, 11, 22, 15, 4).getTime();

export const madeWork = (id: string, more: Partial<PrintedWork> = {}): PrintedWork => ({
  id: toAssessmentId(id),
  title: id,
  scoring: 'levels',
  outOf: null,
  rows: [],
  onRubric: false,
  categoryId: LABS,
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
  total: '',
  average: '3.0',
  ...more,
});

const madeStudent = (firstName: string, lastName: string, more: Partial<PrintedStudent> = {}) => ({
  id: toStudentId(firstName),
  name: `${firstName} ${lastName}`,
  shortName: firstName,
  firstName,
  lastName,
  pronouns: '',
  number: '',
  flagged: false,
  initials: '',
  colour: '',
  designations: [],
  final: '3.0',
  scores: {},
  ...more,
});

const [FIRST, SECOND] = [toAssessmentId('first'), toAssessmentId('second')];
const score = (text: string, mark = '', late = false) => ({ text, mark, late });

export const madeClass = (more: Partial<PrintedClass> = {}): PrintedClass => ({
  school: 'Hill Secondary',
  className: 'Science 8',
  block: 'Block A',
  teacher: 'Ms. Lee',
  gradingStyle: 'proficiency',
  terms: [{ number: 1, name: 'Term 1', starts: '2026-09-08', ends: '2026-10-31' }],
  categories: [{ id: LABS, name: 'Labs', weight: 0, colour: '', pill: { fill: '', words: '' } }],
  work: [
    madeWork('poem', { categoryId: null, assigned: '2026-09-10' }),
    madeWork('second', { assigned: '2026-11-02' }),
    madeWork('first', { assigned: '2026-09-09', total: '/10' }),
  ],
  students: [
    madeStudent('Cy', 'Ade', { number: '10', scores: { [FIRST]: score('8', '', true), [SECOND]: score('M', 'M') } }),
    madeStudent('Ann', 'Bo', { number: '9', scores: { [FIRST]: score('—', '—') } }),
    madeStudent('Bea', 'Cole', { number: '100' }),
  ],
  final: '3.1',
  ...more,
});

export const choicesOf = (more: Partial<PrintChoices> = {}): PrintChoices => ({
  ...firstChoices(
    {
      paper: 'letter',
      size: 'normal',
      students: 'both',
      sortBy: 'last',
      finalGrade: true,
      average: true,
      late: true,
    },
    { gradingStyle: 'proficiency' },
  ),
  ...more,
});
