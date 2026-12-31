// The door as a test needs it: a class of three, and one piece of work on a rubric, with only what the test is about
// changed.
import type { Assessment } from '../../../data-api/assessments.ts';
import type { GradeUnit } from '../../../data-api/groups.ts';
import {
  toAssessmentId,
  toChangeId,
  toCheckId,
  toClassId,
  toRowId,
  toStudentId,
  toPartId,
} from '../../../data-api/ids.ts';
import type { Marked, Marking, MarkingLevel } from '../../../data-api/marking.ts';
import type { Mark } from '../../../data-api/marks.ts';
import type { Readings } from '../../../data-api/readings.ts';
import type { Recording, RecordingPart, RecordingPerson } from '../../../data-api/recordings.ts';
import type { Student } from '../../../data-api/students.ts';
import type { GraderActs } from '../model/act.ts';
import type { GraderReads } from '../model/grader.ts';
import type { OfferDoor } from '../model/offers.ts';
import type { GraderPlace } from '../model/queue.ts';
import type { ReturnDoor } from '../model/returning.ts';

const student = (id: string, shortName: string, lastName: string): Student => ({
  id: toStudentId(id),
  name: `${shortName} ${lastName}`,
  shortName,
  firstName: shortName,
  lastName,
  pronouns: '',
  number: '',
  flagged: false,
  initials: '',
  colour: '',
  designations: [],
});

export const [ana, ben, cy] = [student('ana', 'Ana', 'Abe'), student('ben', 'Ben', 'Bo'), student('cy', 'Cy', 'Cole')];
export const ROW = toRowId('ideas');
export const BOX = toCheckId('box');

export const madeWork = (more: Partial<Assessment> = {}): Assessment => ({
  id: toAssessmentId('essay'),
  title: 'Essay',
  scoring: 'levels',
  outOf: null,
  rows: [{ id: ROW, name: 'Ideas' }],
  onRubric: true,
  categoryId: null,
  moduleId: null,
  competencyIds: [],
  assigned: '',
  due: '',
  assignedShort: '',
  dueShort: '',
  together: null,
  needsCategory: false,
  colour: '',
  someSeparate: false,
  factor: '',
  ...more,
});

const NAMES = ['Emerging', 'Developing', 'Proficient', 'Extending'] as const;
const FOUR: readonly MarkingLevel[] = ([1, 2, 3, 4] as const).map(level => ({
  key: level,
  name: NAMES[level - 1] ?? '',
  short: ['EMG', 'DEV', 'PRF', 'EXT'][level - 1] ?? '',
  level,
  plusMinus: 0,
  countsAs: NAMES[level - 1] ?? '',
  takesMinus: level > 1,
  takesPlus: level < 4,
}));

export const madeMarking = (more: Partial<Marking> = {}): Marking => ({
  kind: 'standard',
  name: 'Essay Rubric',
  hasOwnLevels: false,
  levels: FOUR,
  rows: [
    {
      id: ROW,
      name: 'Ideas',
      codes: ['CRT'],
      words: '',
      levels: FOUR.map(({ key }) => ({
        key,
        words: `Words at ${key}.`,
        checks: key === 3 ? [{ id: BOX, words: 'Clear' }] : [],
      })),
    },
  ],
  takesComments: true,
  ...more,
});

/** A rubric with levels of its own: the fifth counts as Proficient +. */
export const SIX = madeMarking({
  hasOwnLevels: true,
  levels: [
    { ...levelNumbered(5), name: 'Proficient', level: 3, plusMinus: 1, countsAs: 'Proficient +' },
    { ...levelNumbered(6), name: 'Superior', level: 4, plusMinus: 0, countsAs: 'Extending' },
  ],
});

function levelNumbered(key: number) {
  return { key, short: '', takesMinus: false, takesPlus: false };
}

export const madeMark = (more: Partial<Mark> = {}): Mark => ({
  levels: {},
  points: null,
  complete: null,
  status: null,
  locked: false,
  comment: '',
  ...more,
});

export const madeMarked = (more: Partial<Marked> = {}): Marked => ({ keys: {}, ticked: [], comments: {}, ...more });

export const madeReadings = (more: Partial<Readings> = {}): Readings => ({
  windows: [
    { key: 'boy', name: 'Beginning of Year', isPicked: false },
    { key: 'moy', name: 'Middle of Year', isPicked: true },
  ],
  numbers: { orfWrc: '98', orfErrors: '3', mazeCorrect: '', mazeIncorrect: '' },
  accuracy: '97%',
  adjusted: '',
  fluency: { level: 2, name: 'Strategic' },
  maze: null,
  fluencyCuts: { above: 160, core: 138, strategic: 109 },
  mazeCuts: { above: 24, core: 18, strategic: 12 },
  ...more,
});

export const group = (name: string, ...members: readonly Student[]): GradeUnit => {
  const ids = members.map(({ id }) => id);
  return { studentId: ids[0] ?? toStudentId('nobody'), group: name, members: ids };
};
export const single = ({ id }: Student): GradeUnit => ({ studentId: id, group: '', members: [id] });

export const madePlace = (more: Partial<GraderPlace> = {}): GraderPlace => ({
  classId: toClassId('c1'),
  assessmentId: toAssessmentId('essay'),
  studentId: ben.id,
  order: [],
  byGroup: false,
  opened: null,
  run: null,
  isFirst: false,
  ...more,
});

export const cell = { classId: toClassId('c1'), assessmentId: toAssessmentId('essay'), studentId: ben.id };

const saved = () => ({ saved: true }) as const;

type Door = GraderReads & GraderActs & OfferDoor & ReturnDoor;
/** Nothing in, nothing returned, and every save goes. */
const QUIET: Door = {
  hasQuiz: () => false,
  readRowsApart: () => null,
  keepsMarks: () => true,
  readWhoSees: () => 'onReturn',
  readGroupOf: () => null,
  readOwnWork: () => null,
  hidesChecklists: () => false,
  keepComment: saved,
  lookForReadings: () => undefined,
  readAssessment: () => madeWork(),
  readCountsAs: () => '',
  readGiven: () => null,
  readGradeUnits: () => null,
  readKeptComments: () => null,
  readLastComment: () => null,
  readLevelWords: () => 'auto',
  readBoxes: () => ({ comment: '', own: null, rows: {} }),
  readMark: () => madeMark(),
  readMarked: () => madeMarked(),
  readMarking: () => madeMarking(),
  readPaperLevels: () => [],
  readSamePhoto: () => [],
  readUnsubmit: () => null,
  setFromPaper: saved,
  readReadings: () => madeReadings(),
  readReturned: () => ({ students: [], names: [] }),
  readReturnLists: () => null,
  readReturnState: () => null,
  readRevision: () => null,
  readReflection: () => null,
  readReportNote: () => null,
  mayRevise: () => false,
  readToReturn: () => null,
  returnWords: count => ({ label: `Return ${count} Graded`, question: `Return ${count} Grades Now?` }),
  returnGrade: () => true,
  returnGrades: () => true,
  takeBackGrades: () => undefined,
  takeBackSoon: () => undefined,
  readScoreBox: () => ({ text: '', outOf: '10', percent: '', factored: '' }),
  readStudents: () => [ana, ben, cy],
  giveRowComment: saved,
  readStudentWork: () => null,
  didWorkFail: () => false,
  isListHere: () => true,
  readFirstRecording: () => null,
  readRecording: () => null,
  giveRowLevel: saved,
  lastChange: () => toChangeId('change-1'),
  readPrintMark: () => null,
  readPoints: () => ({ points: null, problem: '' }),
  typeComment: saved,
  typeComplete: saved,
  typeOwnLine: saved,
  typePoints: saved,
  typeReading: saved,
  typeStatus: saved,
  typeTick: saved,
};
export function madeDoor(more: Partial<Door> = {}): Door {
  const door = { ...QUIET, ...more };
  // Nobody's words here are for one of a group alone, so the boxes hold what the marks do.
  const readBoxes: Door['readBoxes'] = (classId, studentId, assessmentId) => ({
    comment: door.readMark({ classId, studentId, assessmentId }).comment,
    own: null,
    rows: door.readMarked(classId, studentId, assessmentId).comments,
  });
  return { ...door, readBoxes, ...more };
}

/** A group's work whose rubric hasn't come, so whose each row is can't be told. */
export const UNKNOWN_ROWS = {
  readGradeUnits: () => [group('Group 1', ana, ben, cy)],
  readRowsApart: () => ({ isUnknown: true, each: [], apart: {} }),
};

/** Ana's: two parts, 11.7 and 10.5 seconds. */
export const madeRecording = (more: Partial<Recording> = {}): Recording => ({
  owner: ana.id,
  parts: [madePart('one', 11_753, 'What Plates Are'), madePart('two', 10_475)],
  people: [madePerson(ana)],
  link: null,
  length: '0:22',
  day: 'Dec 3',
  first: null,
  ...more,
});

export const madePart = (id: string, length: number, name = '', speakers = [ana.id]): RecordingPart => ({
  id: toPartId(id),
  name,
  length,
  speakers,
  loudness: [10, 80],
});

export const madePerson = ({ id, name }: Student): RecordingPerson => ({
  id,
  name,
  initials: name.charAt(0),
  solid: `solid ${name}`,
  soft: `soft ${name}`,
  text: '',
});
