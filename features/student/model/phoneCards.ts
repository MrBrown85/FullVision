// The cards of the iPhone's Students tab: how each student stands, what of theirs waits to be graded, handed in or
// returned, and their newest results.
import { readClassObservations } from '../../../data-api/classObservations.ts';
import type { CellShown, Shown } from '../../../data-api/grades.ts';
import { readCellShown, readGrade } from '../../../data-api/grades.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { readOldPhotos } from '../../../data-api/oldPhotos.ts';
import { readOverall } from '../../../data-api/overall.ts';
import { readRecording } from '../../../data-api/recordings.ts';
import { readReturnLists, readToReturn, returnWords } from '../../../data-api/returns.ts';
import type { StudentPiece } from '../../../data-api/studentPieces.ts';
import { readOutlook, readPieces } from '../../../data-api/studentPieces.ts';
import { readStudentWork } from '../../../data-api/studentWork.ts';
import type { Designation, Student } from '../../../data-api/students.ts';
import { readStudents } from '../../../data-api/students.ts';
import { readCellWaiting } from '../../../data-api/waiting.ts';
import { LABELS } from './labels.ts';
import { newestFirst } from './pieces.ts';
import { shortDay } from './words.ts';

type PhoneOrder = 'name' | 'proficiency' | 'missing' | 'lastObserved';

/** "Proficient", or a letter class's "B 78%", with a bar for each level, 0 for none. */
interface PhoneStanding {
  readonly word: string;
  readonly bars: number;
  readonly level: number;
}

interface PhoneResult {
  readonly id: AssessmentId;
  readonly title: string;
  /** "3+", "65 / 80", "Complete", "Missing". */
  readonly text: string;
  readonly level: number;
}

interface PhoneToGrade {
  readonly id: AssessmentId;
  readonly title: string;
  /** "Sent Oct 30 · 2 photos", or "Not In · Due Oct 26". */
  readonly line: string;
  /** Work is in. With none, it is Add Work's. */
  readonly isIn: boolean;
  readonly isMissing: boolean;
}

interface PhoneDraft {
  readonly id: AssessmentId;
  readonly title: string;
  /** "3+ · Avery can’t see it yet". */
  readonly line: string;
}

interface PhoneCard {
  readonly id: StudentId;
  readonly name: string;
  readonly initials: string;
  readonly pronouns: string;
  readonly badges: readonly string[];
  /** What a search looks in, in small letters. */
  readonly search: string;
  readonly missing: number;
  /** Beside the name in All Students. */
  readonly grades: readonly Shown[];
  readonly standing: PhoneStanding | null;
  readonly toGrade: readonly PhoneToGrade[];
  readonly drafts: readonly PhoneDraft[];
  /** The newest five, and how many there are. */
  readonly results: readonly PhoneResult[];
  readonly resultCount: number;
}

interface PhotosGoing {
  readonly classId: ClassId;
  readonly words: string;
}

interface PhoneCards {
  readonly cards: readonly PhoneCard[];
  readonly photosGoing: readonly PhotosGoing[];
  /** "And 2 more classes." '' for none. */
  readonly moreGoing: string;
}

const MOST_RESULTS = 5;
const MOST_CLASSES = 3;

/** IEP, MOD and ELL, each once. */
export const badgesFor = (designations: readonly Designation[]): readonly string[] => [
  ...new Set(
    designations.flatMap(({ code, needsIep, isModified }) => [
      ...(needsIep ? ['IEP'] : []),
      ...(isModified ? ['MOD'] : []),
      ...(code === 'ELL' ? ['ELL'] : []),
    ]),
  ),
];

const CREDIT = { complete: { text: LABELS.complete, level: 3 }, incomplete: { text: LABELS.incomplete, level: 1 } };

function resultOf(piece: StudentPiece, { kind, text, level }: CellShown): Shown | null {
  if (kind === 'missing' || kind === 'excused') return { text: LABELS[kind], level: 0 };
  if (kind === 'complete' || kind === 'incomplete') return CREDIT[kind];
  if (kind === 'points') return { text: piece.points, level };
  return kind === 'none' || text === '—' ? null : { text, level };
}

/** A piece's score with nothing left out: "65/80 · 81%". */
export const scoreLine = (piece: StudentPiece, { kind, text }: CellShown): string =>
  kind === 'points' ? `${piece.points.replace(' / ', '/')} · ${piece.score}` : text;

function standingOf(classId: ClassId, studentId: StudentId): PhoneStanding | null {
  const { level, showsLevel } = readOutlook(classId, studentId);
  const grade = readGrade(classId, studentId);
  const word = showsLevel ? level.word : grade.text;
  const bars = showsLevel ? level.level : 0;
  return word ? { word, bars, level: grade.level || bars } : null;
}

/** "Priya S.", for whoever sent a group's work. */
function senderOf(classId: ClassId, id: StudentId): string {
  const student = readStudents(classId, 'lastName').find(each => each.id === id);
  if (!student) return '';
  const initial = student.lastName.trim().charAt(0);
  return initial ? `${student.shortName} ${initial}.` : student.shortName;
}

function sentLine(classId: ClassId, studentId: StudentId, id: AssessmentId): string {
  const sent = readStudentWork(classId, studentId, id)?.sent;
  if (!sent) return '';
  if (sent.how === 'paper') return LABELS.onPaper;
  const length = readRecording(classId, studentId, id)?.length;
  const what = [length ? `${LABELS.recording} · ${length}` : '', sent.what].filter(Boolean).join(' · ');
  const by = sent.how === 'teacher' ? '' : senderOf(classId, sent.senderId);
  const who = sent.forGroup ? `${by ? `Sent by ${by}` : 'Added by you'} for the group` : 'Sent';
  return [[who, sent.day].filter(Boolean).join(sent.forGroup ? ', ' : ' '), what].filter(Boolean).join(' · ');
}

const notInLine = ({ status, wasDue }: StudentPiece): string =>
  [status === 'missing' ? LABELS.missing : LABELS.notIn, wasDue && `${LABELS.due} ${shortDay(wasDue)}`]
    .filter(Boolean)
    .join(' · ');

/** What is in and not graded, then what is not in, each by its day. */
function toGradeOf(classId: ClassId, studentId: StudentId, pieces: readonly StudentPiece[]): PhoneCard['toGrade'] {
  const rows = newestFirst(pieces).flatMap((piece): PhoneToGrade | readonly PhoneToGrade[] => {
    const { id, title, status } = piece;
    const lists = readReturnLists(classId, id);
    if (!lists?.takesWork) return [];
    if (lists.toGrade.includes(studentId))
      return { id, title, line: sentLine(classId, studentId, id), isIn: true, isMissing: false };
    if (!lists.notIn.includes(studentId)) return [];
    return { id, title, line: notInLine(piece), isIn: false, isMissing: status === 'missing' };
  });
  return [...rows.filter(({ isIn }) => isIn), ...rows.filter(({ isIn }) => !isIn)];
}

/** What the student can't see yet. A status is not one of them. */
function givenOn(piece: StudentPiece, cell: CellShown): string {
  if (cell.kind === 'complete' || cell.kind === 'incomplete') return LABELS[cell.kind];
  return cell.kind === 'points' || cell.kind === 'level' ? scoreLine(piece, cell) : '';
}

function draftsOf(classId: ClassId, student: Student, pieces: readonly StudentPiece[]): PhoneCard['drafts'] {
  return newestFirst(pieces)
    .filter(({ id }) => readCellWaiting(classId, student.id, id).draft)
    .map(piece => {
      const cell = readCellShown(classId, student.id, piece.id);
      const hidden = `${student.shortName || student.name} can’t see it yet`;
      return { id: piece.id, title: piece.title, line: [givenOn(piece, cell), hidden].filter(Boolean).join(' · ') };
    });
}

function cardOf(classId: ClassId, student: Student): PhoneCard {
  const { id, name, initials, pronouns, firstName, lastName, designations } = student;
  const pieces = readPieces(classId, id);
  const results = newestFirst(pieces).flatMap(piece => {
    const result = resultOf(piece, readCellShown(classId, id, piece.id));
    return result ? [{ id: piece.id, title: piece.title, ...result }] : [];
  });
  return {
    id,
    name,
    initials,
    pronouns,
    badges: badgesFor(designations),
    search: [firstName, lastName, name, `${lastName}, ${firstName}`].join(' ').toLowerCase(),
    missing: pieces.filter(({ status }) => status === 'missing').length,
    grades: readOverall(classId, id).grades,
    standing: standingOf(classId, id),
    toGrade: toGradeOf(classId, id, pieces),
    drafts: draftsOf(classId, student, pieces),
    results: results.slice(0, MOST_RESULTS),
    resultCount: results.length,
  };
}

function inOrder(classId: ClassId, order: PhoneOrder): readonly Student[] {
  if (order === 'name') return readStudents(classId, 'lastName');
  if (order !== 'lastObserved') return readStudents(classId, order);
  const last = new Map<StudentId, string>();
  for (const { studentId, written } of readClassObservations(classId))
    if (written > (last.get(studentId) ?? '')) last.set(studentId, written);
  const lastOf = ({ id }: Student) => last.get(id) ?? '';
  return [...readStudents(classId, 'lastName')].sort((a, b) => lastOf(b).localeCompare(lastOf(a)));
}

export function readPhoneCards(classId: ClassId, order: PhoneOrder): PhoneCards {
  const going = readOldPhotos(classId);
  const more = going.length - MOST_CLASSES;
  return {
    cards: inOrder(classId, order).map(student => cardOf(classId, student)),
    photosGoing: going.slice(0, MOST_CLASSES).map(({ classId: id, words }) => ({ classId: id, words })),
    moreGoing: more > 0 ? `And ${more} more ${more === 1 ? 'class' : 'classes'}.` : '',
  };
}

/** What a Return on a card asks first. */
interface PhoneReturn {
  readonly question: string;
  readonly message: string;
  readonly button: string;
}

/** Null when it returns only the grade on the card, and asks nothing. */
export function askPhoneReturn(classId: ClassId, studentId: StudentId, id: AssessmentId): PhoneReturn | null {
  const waiting = readToReturn(classId, id, [studentId]);
  if (!waiting || waiting.students.length < 2) return null;
  const { question, label } = returnWords(waiting.students.length);
  return { question, message: [waiting.who, waiting.leftOut].filter(Boolean).join(' '), button: label };
}
