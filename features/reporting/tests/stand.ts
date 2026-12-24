// Stands in for the door under a page rule that saves: what is saved is kept here, and the class is the one made below.
import { engine } from '../../../data-api/commentEngine.ts';
import type { Facts } from '../../../data-api/commentEngine.ts';
import { noteChoice } from '../../../data-api/changes.ts';
import type { CommentChange, CommentPlace, SavedComment } from '../../../data-api/commentSaved.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { madeFacts } from './made.ts';

const NOTHING: SavedComment = {
  words: '',
  approvedAt: '',
  basis: 'grade',
  deadline: '',
  habits: {},
  piece: null,
  focus: '',
  record: null,
};
const saved = new Map<string, SavedComment>();
let facts: Partial<Facts> = {};
const keyOf = ({ studentId, report }: CommentPlace) => `${studentId}|${report}`;

const readSavedComment = (place: CommentPlace): SavedComment => saved.get(keyOf(place)) ?? NOTHING;

/** As the data layer saves: different words take the approval off, unless they come with one. */
export function saveCommentChange(place: CommentPlace, change: CommentChange): boolean {
  const was = readSavedComment(place);
  const isChanged = change.words !== undefined && change.words !== was.words && change.approvedAt === undefined;
  saved.set(keyOf(place), { ...was, ...change, ...(isChanged && { approvedAt: '' }) });
  noteChoice();
  return true;
}

/** Starts a test afresh, with these facts for every student. */
export function begin(more: Partial<Facts> = {}): void {
  saved.clear();
  facts = more;
  noteChoice();
}

const PEOPLE = ['noor', 'ben', 'cy'];
export const STUDENTS = PEOPLE.map((id): Student => {
  const name = id.charAt(0).toUpperCase() + id.slice(1);
  const id_ = toStudentId(id);
  return {
    id: id_,
    name,
    shortName: name,
    firstName: name,
    lastName: '',
    pronouns: 'she/her',
    number: '',
    flagged: false,
    initials: '',
    colour: '',
    designations: [],
  };
});

export const savedDoor = { readSavedComment, saveCommentChange, saveAttendance: () => true };

/** The saved basis and deadline are the facts', as the data layer reads them. */
function readFacts(place: CommentPlace): Facts {
  const { basis, deadline } = readSavedComment(place);
  const own = madeFacts(facts);
  const name = STUDENTS.find(({ id }) => id === place.studentId)?.name ?? '';
  const grade = { ...own.grade, basis, ieDeadline: deadline, ieDeadlineOk: deadline !== '' };
  return { ...own, name, first: name, sid: place.studentId, grade, bestPickId: readSavedComment(place).piece };
}

export const factsDoor = {
  asOfReport: <T>(_class: unknown, _report: unknown, read: () => T): T => read(),
  readFactsState: () => 'here' as const,
  readFacts,
  contextFor: (place: CommentPlace, own: Facts) => {
    const { habits, record } = readSavedComment(place);
    return engine().contextOf(own, { habits: { ...habits }, habitChoice: record?.habit_choice });
  },
  readHeadGrade: () => ({ grade: 'B · 75%', note: '10 of 10 handed in' }),
  readLetterInstead: () => 'B 75%',
  readCourseName: () => 'History 12',
  readOwedWork: () => [],
  readClassComments: (classId: CommentPlace['classId'], report: string) =>
    STUDENTS.flatMap(({ id, name }: { id: StudentId; name: string }) => {
      const { words } = readSavedComment({ classId, studentId: id, report: Number(report) });
      return words ? [{ sid: id, text: words, names: [name] }] : [];
    }),
};

/** The gradebook changes, and what is saved stays. */
export function moveFacts(more: Partial<Facts>): void {
  facts = more;
  noteChoice();
}
