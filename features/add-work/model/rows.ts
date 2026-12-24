// What one student's row says: their files, what is in already, what can be done with it, and how the last try went.
import type { WorkIn } from '../../../data-api/addWork.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { rowKeyOf } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import type { WorkPlace } from '../../../data-api/sameAssessment.ts';
import { readTakers } from '../../../data-api/sameAssessment.ts';
import type { Choice } from './choices.ts';
import type { StudentChoice } from './find.ts';
import { LABELS } from './labels.ts';
import { mayTryAgain, rowWords } from './notAdded.ts';
import type { PileFile } from './pile.ts';
import type { Adding } from './run.ts';
import type { Spot } from './spots.ts';
import { spotsOf } from './spots.ts';
import type { PageStudent } from './where.ts';
import { isTakenBy } from './where.ts';

export interface FileShown {
  readonly id: string;
  readonly name: string;
  /** "3 Pages" */
  readonly pages: string;
}

/** An assessment a file can be For. */
interface ForChoice {
  readonly id: AssessmentId;
  readonly name: string;
}

interface ChoiceShown {
  readonly id: Choice;
  /** "Skip Mia" */
  readonly name: string;
}

/** The button, off until what stops it is put right. */
export interface TryAgain {
  readonly isOff: boolean;
}

/** A student's files for one assessment. */
export interface SpotShown {
  readonly forId: AssessmentId | null;
  readonly assessmentId: AssessmentId;
  readonly files: readonly FileShown[];
  /** The server hasn't answered for the last ones. */
  readonly isAdding: boolean;
  /** "2 Photos, Oct 30". For another assessment: "Already has work in Cell Lab", '' for nothing in. */
  readonly alreadyIn: string;
  /** Empty until a file is placed. */
  readonly choices: readonly ChoiceShown[];
  readonly chosen: Choice | null;
  /** What a screen reader calls the choices. */
  readonly choicesFor: string;
  readonly warning: string;
  /** Why the files weren't added, or that the work changed meanwhile. */
  readonly said: string;
  /** Null for no button. */
  readonly tryAgain: TryAgain | null;
}

/** On Paper: there to press, or pressed. */
type PaperButton = 'offered' | 'set';

export interface WorkRow extends StudentChoice {
  readonly shortName: string;
  /** The class, over its first student, when there are two. */
  readonly heading: string;
  readonly own: SpotShown;
  /** Files for other assessments. */
  readonly late: readonly SpotShown[];
  /** Fewer than two and there is nothing to choose. */
  readonly forChoices: readonly ForChoice[];
  readonly isReading: boolean;
  /** What its button says. */
  readonly choose: string;
  /** The same, to a screen reader. */
  readonly spoken: string;
  /** The button's words while files, or a file from another row, are held over it. */
  readonly addHere: string;
  readonly moveHere: string;
  readonly note: string;
  /** Only with nothing in and nothing placed. */
  readonly paper: PaperButton | null;
}

/** A count on its own has a capital; one in a sentence has none. */
export const plural = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;

function alreadyIn(work: WorkIn | null): string {
  if (!work) return 'Nothing in';
  const { isOnPaper, photos, links, day } = work;
  if (isOnPaper) return 'Handed in on paper';
  const what = photos ? plural(photos, 'Photo') : links ? plural(links, 'Link') : 'Handed in';
  return day ? `${what}, ${day}` : what;
}

export const fileShown = ({ id, name, pages }: PileFile): FileShown => ({
  id,
  name: name || 'File',
  pages: pages ? plural(pages, 'Page') : '',
});

const SINCE = {
  came: 'Work came in for this student meanwhile. It is shown now.',
  paper: 'This was handed in on paper. Use Replace Them to add photos.',
  gone: 'That work was taken away meanwhile. Add it again as new work.',
} as const;

function spotShown(spot: Spot, { shortName, classId }: PageStudent, isKnown: boolean): SpotShown {
  const { forId, files, work, refused, since, chosen, cell } = spot;
  const title = forId ? readAssessment(classId, forId)?.title || 'Untitled' : '';
  const names = { add: LABELS.addPages, replace: LABELS.replace, skip: `Skip ${shortName}` };
  const other = work ? `${work.isOnPaper ? 'Handed in on paper' : 'Already has work'} in ${title}` : '';
  return {
    forId,
    assessmentId: cell.assessmentId,
    files: files.map(fileShown),
    isAdding: spot.isGoing,
    alreadyIn: forId ? other : isKnown || work ? alreadyIn(work) : '',
    choices: files.length ? spot.choices.map(id => ({ id, name: names[id] })) : [],
    chosen,
    choicesFor: forId ? `What to do in ${title}` : `What to do for ${shortName}`,
    warning: files.length && chosen === 'replace' && work?.photos ? LABELS.deleted : '',
    said: refused ? rowWords(refused, shortName) : files.length && since ? SINCE[since] : '',
    tryAgain: refused && mayTryAgain(refused) ? { isOff: !spot.isReady } : null,
  };
}

/** Every one of the class's that takes work from this student. */
const forChoicesOf = ({ classId, studentId }: PageStudent): readonly ForChoice[] =>
  readTakers(classId)
    .filter(({ id }) => isTakenBy({ classId, assessmentId: id }, studentId))
    .map(({ id, title }) => ({ id, name: title }));

export interface RowAsk {
  readonly adding: Adding;
  /** Whose own files are being read. */
  readonly beingRead: ReadonlySet<StudentId>;
  /** The classes whose work in has come. */
  readonly known: ReadonlySet<ClassId>;
}

export function rowOf(
  student: PageStudent,
  before: WorkPlace | undefined,
  { adding, beingRead, known }: RowAsk,
): WorkRow {
  const { studentId, name, shortName, className, work } = student;
  const [first, ...others] = spotsOf(adding, student).map(spot => spotShown(spot, student, known.has(student.classId)));
  if (!first) throw new Error('A student has a place for their own assessment.');
  const late = others.filter(({ files, isAdding }) => files.length || isAdding);
  const isReading = beingRead.has(studentId);
  const isEmpty = !first.files.length && !isReading;
  const mayPaper = isEmpty && !work && !first.isAdding && known.has(student.classId);
  return {
    key: rowKeyOf(studentId),
    studentId,
    name,
    shortName,
    className,
    heading: before?.classId === student.classId ? '' : className,
    own: first,
    late,
    forChoices: first.files.length || late.length ? forChoicesOf(student) : [],
    isReading,
    choose: isEmpty ? 'Drop here, or click to choose' : 'Add More…',
    spoken: `${isEmpty ? 'Choose files' : 'Add more files'} for ${shortName}`,
    addHere: `Drop to Add for ${shortName}`,
    moveHere: `Drop to Move to ${shortName}`,
    note: adding.pile.notes.find(note => note.studentId === studentId)?.words ?? '',
    paper: mayPaper ? (adding.pile.onPaper.includes(studentId) ? 'set' : 'offered') : null,
  };
}
