// Everything Add Work for the Class says: one rule answers for the whole page, on the web and on the Mac.
import { readWorkInState } from '../../../data-api/addWork.ts';
import { readAssessment } from '../../../data-api/assessments.ts';
import { rowKeyOf } from '../../../data-api/changes.ts';
import type { ClassState } from '../../../data-api/classes.ts';
import { readClass, readClassState } from '../../../data-api/classes.ts';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { studentIdNow } from '../../../data-api/ids.ts';
import type { WorkPlace, SameWork } from '../../../data-api/sameAssessment.ts';
import { readSameWork } from '../../../data-api/sameAssessment.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { Done } from './done.ts';
import { addedCount, goingCount, paperWords, readDone } from './done.ts';
import { LABELS } from './labels.ts';
import { whyWords } from './match.ts';
import { footWords, mayTryAgain } from './notAdded.ts';
import type { PileFile } from './pile.ts';
import type { FileShown, TryAgain, WorkRow } from './rows.ts';
import { fileShown, plural, rowOf } from './rows.ts';
import type { Adding } from './run.ts';
import { goingIds, refusedIn } from './run.ts';
import { spotsOf } from './spots.ts';
import { switchWords } from './twoClasses.ts';
import type { PageStudent } from './where.ts';
import { inGroups, studentsOn, withClass } from './where.ts';

/** The files still being read. */
export interface BeingRead {
  /** Those put on the page: "Reading 3 of 28…". */
  readonly done: number;
  readonly all: number;
  /** Whose own files are being read. */
  readonly studentIds: readonly StudentId[];
  /** A folder's files are still being found. */
  readonly isLooking: boolean;
  /** The other class, while it is being read. */
  readonly className: string;
}

/** A student to press for a waiting file: "Yes, Mateo". */
interface FileOffer {
  readonly key: string;
  readonly studentId: StudentId;
  readonly words: string;
}

export interface WaitingFile extends FileShown {
  readonly isRefused: boolean;
  readonly why: string;
  readonly note: string;
  /** "Is this Mateo?" */
  readonly ask: string;
  readonly offers: readonly FileOffer[];
}

/** In place of the students. */
interface NobodyHere {
  readonly title: string;
  readonly hint: string;
  readonly canTryAgain: boolean;
}

/** This Pile Has Two Classes. */
export interface TwoClasses {
  readonly isOn: boolean;
  /** The other classes with the same assessment. With two or more there is a menu. */
  readonly others: readonly SameWork[];
  readonly words: string;
}

interface AddButton {
  readonly words: string;
  readonly isOff: boolean;
}

export interface AddWorkPage {
  /** "Cell Lab · Science 8 · 28 Students", and who is left out: "12 are graded with a group on this assessment". */
  readonly about: string;
  readonly nobody: NobodyHere | null;
  /** What is already in didn't come, so no row says that nothing is. */
  readonly isWorkMissing: boolean;
  /** Null when no other class has this assessment. */
  readonly twoClasses: TwoClasses | null;
  readonly rows: readonly WorkRow[];
  readonly waiting: readonly WaitingFile[];
  /** "3 Files", '' for none. */
  readonly waitingCount: string;
  readonly waitingHint: string;
  /** "Reading 3 of 28…" */
  readonly reading: string;
  /** "3 ready to add · 2 files waiting · 1 to decide · 12 students with nothing to add stay Not In" */
  readonly counts: string;
  /** "Add Work for 3 Students" */
  readonly button: AddButton;
  /** What the last press did, '' before the first and once all is well. */
  readonly after: string;
  /** Try Again beside it: null when no row can go again as it is. */
  readonly tryAgain: TryAgain | null;
  /** In place of the students once everything is added. */
  readonly done: Done | null;
  /** What leaving now would lose, '' for nothing. */
  readonly loses: string;
}

const NONE: NobodyHere = { title: 'No Students Yet', hint: 'Add students to the class first.', canTryAgain: false };
const NOT_TAKEN: NobodyHere = {
  title: 'Work Can’t Be Added Here',
  hint: 'This assessment may be a draft, a reading benchmark, or graded only in groups.',
  canTryAgain: false,
};
const WAITS: Readonly<Record<Exclude<ClassState, 'here' | 'offline'>, NobodyHere>> = {
  coming: { title: 'Loading this class…', hint: '', canTryAgain: false },
  unchecked: { title: 'Checking for updates…', hint: '', canTryAgain: false },
  failed: {
    title: 'This Class Didn’t Load',
    hint: 'Check your internet connection, then try again. Nothing you saved is lost.',
    canTryAgain: true,
  },
};

/** Only a class that is here, or offline with its saved copy, may be said to have nobody. */
function whyNobody(classId: ClassId): NobodyHere {
  const state = readClass(classId) ? readClassState(classId) : 'here';
  if (state !== 'here' && state !== 'offline') return WAITS[state];
  return readClass(classId) && !readStudents(classId, 'lastName').length ? NONE : NOT_TAKEN;
}

const offerTo = (studentId: StudentId, words: string): FileOffer => ({ key: rowKeyOf(studentId), studentId, words });

function waitingFile(file: PileFile, byId: ReadonlyMap<StudentId, PageStudent>): WaitingFile {
  const { match, note, refusal } = file;
  const fit = refusal ? [] : (match?.studentIds ?? []).flatMap(id => byId.get(id) ?? []);
  const [first] = fit;
  // One student, and not placed: there was no room there, so it isn't offered there again.
  const isAsked = first !== undefined && match?.kind === 'close';
  const offers = match?.kind === 'many' ? fit.map(student => offerTo(student.studentId, withClass(student))) : [];
  return {
    ...fileShown(file),
    isRefused: refusal !== '',
    // A piece of the scan has no name of its own to say anything of.
    why: refusal || (match ? whyWords(match) : note ? '' : 'Choose where it goes.'),
    note,
    ask: isAsked ? `Is this ${withClass({ ...first, name: first.shortName })}?` : '',
    offers: isAsked ? [offerTo(first.studentId, `Yes, ${first.shortName}`)] : offers,
  };
}

function countsOf(ready: number, waiting: number, decide: number, notIn: number): string {
  const stay =
    notIn === 1 ? '1 student with nothing to add stays Not In' : `${notIn} students with nothing to add stay Not In`;
  return [
    ready && `${ready} ready to add`,
    waiting && `${plural(waiting, 'file')} waiting`,
    decide && `${decide} to decide`,
    notIn && stay,
  ]
    .filter(Boolean)
    .join(' · ');
}

function readingWords({ done, all }: BeingRead): string {
  return all ? `Reading ${Math.min(done + 1, all)} of ${all}…` : '';
}

/** Everyone once, however many assessments they are ready in. Set to paper counts too. */
function tallied(adding: Adding, listed: readonly PageStudent[]) {
  const spots = listed.map(student => ({ student, spots: spotsOf(adding, student) }));
  const isSet = new Set(adding.pile.onPaper);
  return {
    ready: spots.filter(
      ({ student, spots: own }) =>
        own.some(({ isReady }) => isReady) || (!student.work && isSet.has(student.studentId)),
    ).length,
    decide: spots.flatMap(({ spots: own }) => own.filter(({ mustChoose }) => mustChoose)).length,
    notIn: spots.filter(
      ({ student, spots: own }) => !student.work && !own[0]?.files.length && !isSet.has(student.studentId),
    ).length,
    mayGoAgain: spots.flatMap(({ spots: own }) =>
      own.filter(({ refused }) => refused && (mayTryAgain(refused) || refused.why.endsWith('_full'))),
    ),
  };
}

function buttonOf({ run }: Adding, reading: BeingRead, ready: number): AddButton {
  if (run.step) return { words: `Adding ${run.step.now} of ${run.step.all}…`, isOff: true };
  if (reading.className) return { words: `Reading ${reading.className}…`, isOff: true };
  const isReading = reading.all > 0 || reading.studentIds.length > 0 || reading.isLooking;
  if (isReading) return { words: readingWords(reading) || LABELS.readingFiles, isOff: true };
  return { words: `Add Work for ${ready === 1 ? '1 Student' : `${ready} Students`}`, isOff: !ready };
}

/** Files that aren't kept anywhere but on the page, those still being read among them, and those set to paper and not saved. */
function losesWords({ pile, run }: Adding, { done, all, studentIds, isLooking }: BeingRead): string {
  const isOut = goingIds(run);
  const unread = all - (all && done) + studentIds.length;
  const files = pile.files.filter(({ id, refusal, kept }) => !refusal && !kept && !isOut.has(id)).length + unread;
  // How many are in a folder isn't known yet.
  if (isLooking) return LABELS.readingFiles;
  if (files) return files === 1 ? '1 file is waiting.' : `${files} files are waiting.`;
  return pile.onPaper.length ? `${paperWords(pile.onPaper.length)}.` : '';
}

function twoClassesOf(places: readonly WorkPlace[], title: string): TwoClasses | null {
  const [first, second] = places;
  if (!first) return null;
  const others = readSameWork(first.classId, first.assessmentId);
  const isOn = second !== undefined;
  return isOn || others.length ? { isOn, others, words: switchWords(isOn, others, title) } : null;
}

/** `places`: the assessment, and the same one in a second class when the pile has two. */
export function readAddWork(places: readonly WorkPlace[], adding: Adding, reading: BeingRead): AddWorkPage {
  const listed = studentsOn(places);
  const byId = new Map(listed.map(student => [student.studentId, student]));
  const known = new Set(places.flatMap(({ classId }) => (readWorkInState(classId) === 'here' ? classId : [])));
  const beingRead = new Set(reading.studentIds.map(studentIdNow));
  // A student who has left the page gives their files back.
  const waiting = adding.pile.files.filter(({ studentId }) => !studentId || !byId.has(studentId));
  const usable = waiting.filter(({ refusal }) => !refusal).length;
  const { ready, decide, notIn, mayGoAgain } = tallied(adding, listed);
  const [first] = places;
  const title = first ? (readAssessment(first.classId, first.assessmentId)?.title ?? '') : '';
  const classes = places.map(({ classId }) => readClass(classId)?.name ?? '').join(' and ');
  const refused = refusedIn(adding);
  const going = goingCount(adding);
  const paper = adding.run.onPaper.length;
  const lost = adding.run.isPaperLost ? LABELS.paperLost : '';
  const people = listed.length ? plural(listed.length, 'Student') : '';
  const grouped = listed.length ? inGroups(places) : 0;
  const leftOut = grouped ? `${grouped} ${grouped === 1 ? 'is' : 'are'} graded with a group on this assessment` : '';
  return {
    about: [title, classes, people, leftOut].filter(Boolean).join(' · '),
    nobody: listed.length || !first ? null : whyNobody(first.classId),
    isWorkMissing: listed.length > 0 && places.some(({ classId }) => readWorkInState(classId) === 'failed'),
    twoClasses: twoClassesOf(places, title),
    rows: listed.map((each, at) => rowOf(each, listed[at - 1], { adding, beingRead, known })),
    waiting: waiting.map(file => waitingFile(file, byId)),
    waitingCount: usable ? plural(usable, 'File') : '',
    waitingHint: waiting.length ? LABELS.dragHint : LABELS.noneWaiting,
    reading: readingWords(reading),
    counts: countsOf(ready, usable, decide, known.size === places.length ? notIn : 0),
    button: buttonOf(adding, reading, ready),
    after: adding.run.hasRun
      ? [footWords(addedCount(adding), going, refused), paper ? `${paperWords(paper)}.` : '', lost]
          .filter(Boolean)
          .join(' ')
      : '',
    tryAgain: mayGoAgain.length ? { isOff: !mayGoAgain.some(({ isReady }) => isReady) } : null,
    done: readDone(adding, listed, places),
    loses: losesWords(adding, reading),
  };
}

/** The name of a file on the page. */
export const fileNamed = ({ rows, waiting }: AddWorkPage, fileId: string): string => {
  const placed = rows.flatMap(({ own, late }) => [own, ...late].flatMap(({ files }) => files));
  return [...waiting, ...placed].find(({ id }) => id === fileId)?.name ?? '';
};
