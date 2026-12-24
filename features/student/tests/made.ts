// A student and their figures, made up for the tests beside this.
import { toStudentId } from '../../../data-api/ids.ts';
import type { StudentFigures } from '../../../data-api/studentPage.ts';
import type { Student } from '../../../data-api/students.ts';

export const studentCalled = (id: string): Student => ({
  id: toStudentId(id),
  colour: '',
  initials: '',
  name: '',
  shortName: '',
  firstName: '',
  lastName: '',
  pronouns: '',
  number: '',
  designations: [],
  flagged: false,
});

export const FIGURES: StudentFigures = {
  hasStudentPage: false,
  birthday: '',
  missing: [],
  excused: [],
  late: [],
  level: { text: '3.0', word: 'Proficient', level: 3 },
  letter: null,
  competencies: 27,
  scored: 0,
  proficient: 0,
  assessments: 38,
  work: null,
  notes: 0,
  goals: 0,
  reflections: null,
  sent: { work: 'here', feedback: 'here', answers: 'here' },
};
