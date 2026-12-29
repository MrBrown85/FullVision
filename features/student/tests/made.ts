// A student and their figures, made up for the tests beside this.
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import type { CompetencyLevel, CompetencyStanding } from '../../../data-api/competencyLevels.ts';
import { toAssessmentId, toCompetencyId, toObservationId, toStudentId } from '../../../data-api/ids.ts';
import type { StudentOutlook, StudentPiece } from '../../../data-api/studentPieces.ts';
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

/** A level as a Proficiency class shows it. */
export const levelAt = (value: number): CompetencyLevel => ({
  value,
  level: Math.round(value),
  text: value ? value.toString() : '—',
  word: ['', 'Emerging', 'Developing', 'Proficient', 'Extending'][Math.round(value)] ?? '',
});

/** A competency at this level now, up from the first when there is one. */
export const standing = (name: string, now: number, from: number | null = null, scores = 2): CompetencyStanding => ({
  id: toCompetencyId(name),
  name,
  shortName: name,
  wording: '',
  hasWording: true,
  now: levelAt(now),
  moved: from === null ? null : { from: levelAt(from), to: levelAt(now) },
  scores,
  observations: 0,
  latest: null,
  isOverridden: false,
});

export const pieceCalled = (id: string, more: Partial<StudentPiece> = {}): StudentPiece => ({
  id: toAssessmentId(id),
  title: id,
  description: '',
  date: '2026-10-04',
  due: '',
  wasDue: '2026-10-04',
  status: null,
  isScored: true,
  score: '3',
  points: '',
  level: 3,
  counts: true,
  gain: 0,
  category: '',
  competencyIds: [],
  ...more,
});

export const OUTLOOK: StudentOutlook = {
  now: { letter: 'B', percent: '78%', value: 78 },
  level: levelAt(3),
  showsLevel: true,
  withAll: null,
  isThin: false,
  assigned: 6,
  assessed: 4,
  missing: 2,
  handedIn: 4,
};

/** An observation of Ana's. */
export const noteCalled = (id: string, more: Partial<ClassObservation> = {}): ClassObservation => ({
  id: toObservationId(id),
  studentId: toStudentId('ana'),
  text: `about ${id}`,
  type: null,
  isOpenConcern: false,
  isFromReflection: false,
  context: null,
  tags: [],
  work: null,
  mapLineId: null,
  written: '',
  day: '2026-10-04',
  time: '',
  quotedIn: null,
  followUps: [],
  ...more,
});
