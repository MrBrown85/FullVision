// What the teacher does on the Mac's Add Work, and on the iPhone's.
import { compareFileNames, readWorkIn } from '../../../data-api/addWork.ts';
import type { Layout } from '../../../data-api/addWorkKept.ts';
import { keepLayout } from '../../../data-api/addWorkKept.ts';
import { noteChoice } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { toStudentId } from '../../../data-api/ids.ts';
import { pageFrom, unreadWords } from '../../../data-api/madePages.ts';
import { startTalk, yesOrCancel } from '../../../data-api/talk.ts';
import type { Choice } from '../model/choices.ts';
import { picked } from '../model/choices.ts';
import type { ReturnPress, StudentChoice } from '../model/find.ts';
import { returnPressed, studentsFor } from '../model/find.ts';
import { matchIn } from '../model/match.ts';
import { readAddWork } from '../model/page.ts';
import { fileFor, fileMoved, fileRead, fileReadFor, filesGiven, filesOff, paperPressed } from '../model/pile.ts';
import type { Adding } from '../model/run.ts';
import { countOf, leftNotIn, paperNow, sendAll } from '../model/send.ts';
import { takeFiles } from '../model/taken.ts';
import { forKept } from '../model/twoClasses.ts';
import { studentsOn } from '../model/where.ts';
import type { Which } from '../model/writes.ts';
import { writesOf } from '../model/writes.ts';
import type { Held, Reading } from './held.ts';
import {
  beingReadOf,
  changeAdding,
  changePile,
  changeWork,
  closeWork,
  heldWork,
  openWork,
  placesOf,
  secondOff,
  secondOn,
} from './held.ts';
import { made } from './jobs.ts';
import { scanOpened } from './scanActs.ts';

export function addWorkOpened(classId: ClassId, assessmentId: AssessmentId): void {
  openWork({ classId, assessmentId });
}

export const addWorkClosed = (): void => closeWork();

export function addWorkLayout(layout: Layout): void {
  keepLayout(layout);
  noteChoice();
}

/** A file the app has been given: its own name for it, where it is in the folder it came in, and its kind. */
export interface GivenFile {
  readonly key: string;
  readonly path: string;
  readonly type: string;
}

const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

export const folderLooked = (isLooking: boolean): void => changeWork(() => ({ isLooking }));

let isReading = false;

/** Reads the files one at a time, each matched only then, against the class as it is. */
async function readEach(): Promise<void> {
  if (isReading) return;
  isReading = true;
  try {
    for (let [next] = heldWork()?.queue ?? []; next; [next] = heldWork()?.queue ?? []) await readOne(next);
  } finally {
    isReading = false;
  }
}

async function readOne(job: Reading): Promise<void> {
  const { pages: read, why } = await made('file', job.key);
  const now = heldWork();
  if (!now?.queue.includes(job)) return;
  const pages = read.map(pageFrom);
  const file = {
    id: job.id,
    name: job.name,
    pages: pages.length,
    refusal: why || !pages.length ? unreadWords(why ?? 'unreadable') : '',
  };
  const { studentId } = job;
  if (pages.length) changeWork(({ pages: had }) => ({ pages: new Map(had).set(job.id, pages) }));
  const match = matchIn(placesOf(now), job.name);
  changeWork(({ queue, read: before }) => {
    const rest = queue.filter(each => each !== job);
    const isLast = rest.every(each => each.studentId);
    return { queue: rest, read: isLast ? 0 : before + Number(!studentId) };
  });
  changePile(pile => (studentId ? fileReadFor(pile, file, studentId) : fileRead(pile, file, match)));
}

let count = 0;
const reading = ({ key, path }: GivenFile, studentId: StudentId | null): Reading => {
  count += 1;
  return { id: `file-${count}`, key, name: nameOf(path), studentId };
};

/** Files dropped or chosen: a student's own, or for the page to match. */
export function workGiven(files: readonly GivenFile[], studentId: StudentId | null): void {
  const now = heldWork();
  if (!now || !files.length || now.isRunning) return;
  if (studentId) {
    const inOrder = [...files].sort((a, b) => compareFileNames(nameOf(a.path), nameOf(b.path)));
    changePile(pile => filesGiven(pile, studentId));
    changeWork(({ queue }) => ({ queue: [...queue, ...inOrder.map(file => reading(file, studentId))] }));
  } else {
    const { places, said, isScan } = takeFiles(placesOf(now), files, beingReadOf(now).all > 0);
    const found = places.flatMap(place => files[place] ?? []);
    const [scan] = found;
    changeWork(() => ({ said }));
    if (isScan && scan) return scanOpened(scan.key);
    changeWork(({ queue }) => ({ queue: [...queue, ...found.map(file => reading(file, null))] }));
  }
  readEach().catch(reportError);
}

const FILE_DOES = ['move', 'takeOff', 'setFor'] as const;
export type FileDoes = (typeof FILE_DOES)[number];

/** `to`: the student it moves to, or the assessment it is For, '' for the page's own. */
export function fileDid(does: FileDoes, fileId: string, to: string): void {
  const now = heldWork();
  if (!now || now.isRunning) return;
  if (does === 'takeOff') return changePile(pile => filesOff(pile, [fileId]));
  if (does === 'move') {
    const studentId = toStudentId(to);
    return changePile(pile => forKept(placesOf(now), fileMoved(pile, fileId, studentId), fileId, studentId));
  }
  const whose = now.adding.pile.files.find(({ id }) => id === fileId)?.studentId;
  const student = studentsOn(placesOf(now)).find(({ studentId }) => studentId === whose);
  const row = pageOf(now).rows.find(({ studentId }) => studentId === whose);
  const choice = row?.forChoices.find(({ id }) => id === to);
  if (!student) return;
  const isOwn = !choice || choice.id === student.assessmentId;
  changePile(pile => fileFor(pile, fileId, isOwn ? null : { classId: student.classId, assessmentId: choice.id }));
}

const pageOf = (held: Held) => readAddWork(placesOf(held), held.adding, beingReadOf(held));

export function workChosen(studentId: StudentId, forId: AssessmentId | null, choice: Choice): void {
  const now = heldWork();
  const student = now && studentsOn(placesOf(now)).find(each => each.studentId === studentId);
  if (!student || now.isRunning) return;
  const work = readWorkIn(student.classId, studentId, forId ?? student.assessmentId);
  changePile(pile => picked(pile, { studentId, forId }, work, choice));
}

const PAPER_DOES = ['press', 'now', 'leave'] as const;
export type PaperDoes = (typeof PAPER_DOES)[number];

/** press: On Paper on a row, which waits for Add Work. now: on the finishing screen, which saves at once. */
export function paperDid(does: PaperDoes, studentId: StudentId): void {
  const now = heldWork();
  if (!now || now.isRunning) return;
  if (does === 'press') changePile(pile => paperPressed(pile, studentId));
  else if (does === 'leave') changeAdding(was => leftNotIn(was, studentId));
  else paperNow(placesOf(now), studentId, changeAdding).catch(reportError);
}

/** Presses Add Work, which asks first before a student's own photos are deleted. The iPhone adds what is `seen`, some of it
 * still on the scan until `onYes`. */
export function pressed(which: Which, seen = ({ adding }: Held): Adding => adding, onYes = () => {}): string {
  return startTalk(async talk => {
    const now = heldWork();
    if (!now || now.isRunning) return '';
    const writes = writesOf(placesOf(now), seen(now), which);
    if (!countOf(writes)) return '';
    changeWork(() => ({ isRunning: true }));
    try {
      const { question } = writes;
      if (question) {
        const { button } = await talk.ask(yesOrCancel(question.title, question.message, question.yes, true));
        if (button !== 'yes') return '';
      }
      onYes();
      await sendAll(writes, heldWork()?.pages ?? now.pages, changeAdding);
      return 'sent';
    } finally {
      changeWork(() => ({ isRunning: false }));
    }
  });
}

/** `isAgain`: only those refused whose reason may have passed. */
export const addWorkPressed = (isAgain: boolean): string => pressed(isAgain ? 'again' : 'all');
export const addAgainPressed = (studentId: StudentId, forId: AssessmentId | null): string =>
  pressed({ studentId, forId });

/** Null turns the second class off. */
export function secondClassPressed(classId: ClassId | null): void {
  const now = heldWork();
  const other = now && pageOf(now).twoClasses?.others.find(each => each.classId === classId);
  if (!classId) secondOff();
  else if (other) secondOn(other).catch(reportError);
}

const studentsNow = (): readonly StudentChoice[] => {
  const now = heldWork();
  return now ? pageOf(now).rows : [];
};

/** The class under the box to type a name in. */
export const fitsTyped = (typed: string): readonly StudentChoice[] => studentsFor(studentsNow(), typed);
export const fitReturned = (typed: string): ReturnPress => returnPressed(studentsNow(), typed);
