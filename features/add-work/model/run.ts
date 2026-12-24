// What happens to the files once Add Work is pressed. A student's files stay on the page until the server has answered:
// they leave when it has taken them, and come back with the reason when it hasn't.
import type { Sent } from '../../../data-api/sendWork.ts';
import { readUpload } from '../../../data-api/sendWork.ts';
import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import { studentIdNow, toStudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { picked } from './choices.ts';
import type { NotAdded } from './notAdded.ts';
import { rowWords } from './notAdded.ts';
import type { Pile, ReadFile } from './pile.ts';
import { fileKept, filesOff } from './pile.ts';
import type { Write } from './writes.ts';
import { workFor } from './where.ts';

/** One student's files, sent and not in yet. */
export interface Try {
  readonly cell: Cell;
  /** The other assessment, null for the page's own. */
  readonly forId: AssessmentId | null;
  readonly shortName: string;
  readonly fileIds: readonly string[];
  /** Their pages', by which they are known on the server. */
  readonly hashes: readonly string[];
  readonly scanPlace: number;
  /** '' with nothing to ask about. */
  readonly upload: string;
  /** Null while the server hasn't answered. */
  readonly refused: NotAdded | null;
}

interface StudentAdded {
  readonly studentId: StudentId;
  readonly forId: AssessmentId | null;
  readonly scanPlace: number;
}

interface RunStep {
  readonly now: number;
  readonly all: number;
}

interface PaperSet {
  readonly studentId: StudentId;
  readonly isSaved: boolean;
}

export interface Run {
  /** Add Work has been pressed and its first round has ended. */
  readonly hasRun: boolean;
  /** "Adding 2 of 28…", while it is running. */
  readonly step: RunStep | null;
  readonly tries: readonly Try[];
  readonly added: readonly StudentAdded[];
  /** Set to Handed in on paper by Add Work. */
  readonly onPaper: readonly StudentId[];
  /** On the finishing screen: left Not In, and set to paper there. */
  readonly leftAlone: readonly StudentId[];
  readonly paperNow: readonly PaperSet[];
  /** The last On Paper couldn't be saved. */
  readonly isPaperLost: boolean;
}

export const NOT_RUN: Run = {
  hasRun: false,
  step: null,
  tries: [],
  added: [],
  onPaper: [],
  leftAlone: [],
  paperNow: [],
  isPaperLost: false,
};

/** The files, and what has become of those sent. */
export interface Adding {
  readonly pile: Pile;
  readonly run: Run;
}

const isTryOf =
  ({ cell, forId }: { readonly cell: Cell; readonly forId: AssessmentId | null }) =>
  (each: Try): boolean =>
    each.cell.studentId === cell.studentId && each.forId === forId;

/** The try for a student's files for one assessment. */
export const tryOf = ({ tries }: Run, studentId: StudentId, forId: AssessmentId | null): Try | undefined =>
  tries.find(each => each.cell.studentId === studentId && each.forId === forId);

/** On their way: not on the row, nor counted with the files that wait. */
export const goingIds = ({ tries }: Run): ReadonlySet<string> =>
  new Set(tries.flatMap(({ refused, fileIds }) => (refused ? [] : fileIds)));

/** Those refused whose files are still on the page. */
export function refusedIn({ pile, run }: Adding): readonly NotAdded[] {
  const here = new Set(pile.files.map(({ id }) => id));
  return run.tries.flatMap(({ refused, fileIds }) => (refused && fileIds.some(id => here.has(id)) ? refused : []));
}

function taken({ pile, run }: Adding, tried: Try): Adding {
  const { cell, forId, scanPlace, fileIds } = tried;
  const { studentId } = cell;
  const others = run.added.filter(each => each.studentId !== studentId || each.forId !== forId);
  const before = run.added.find(each => !others.includes(each))?.scanPlace ?? 0;
  return {
    pile: filesOff(pile, fileIds),
    run: {
      ...run,
      tries: run.tries.filter(each => !isTryOf(tried)(each)),
      added: [...others, { studentId, forId, scanPlace: before || scanPlace }],
    },
  };
}

/** The files wait for another student: this one has left the class. */
const withoutStudent = (pile: Pile, { fileIds }: Try, words: string): Pile => ({
  ...pile,
  files: pile.files.map(file => (fileIds.includes(file.id) ? { ...file, studentId: null, note: words } : file)),
});

function turnedAway({ pile, run }: Adding, tried: Try, refused: NotAdded): Adding {
  const { cell, forId, shortName } = tried;
  const tries = [...run.tries.filter(each => !isTryOf(tried)(each)), { ...tried, refused }];
  const next = { ...run, tries };
  const { why } = refused;
  if (why === 'not_found') return { pile: withoutStudent(pile, tried, rowWords(refused, shortName)), run: next };
  const spot = { studentId: cell.studentId, forId };
  // Something else is in now, or nothing is: what was chosen was about the work before.
  if (why === 'already_sent' || why === 'on_paper') return { pile: picked(pile, spot, workFor(cell), null), run: next };
  if (why === 'nothing_sent') return { pile: picked(pile, spot, null, 'usual'), run: next };
  return { pile, run: next };
}

/** This device has their pages under the newest upload now. */
const keptUnder = ({ pile, run }: Adding, { fileIds }: Try, upload: string): Adding => ({
  pile: upload
    ? { ...pile, files: pile.files.map(file => (fileIds.includes(file.id) ? { ...file, kept: upload } : file)) }
    : pile,
  run,
});

function told(was: Adding, tried: Try, { state, why, room, upload }: Sent): Adding {
  if (state === 'in') return taken(was, tried);
  const adding = keptUnder(was, tried, upload);
  if (state === 'refused') return turnedAway(adding, { ...tried, upload }, { why: why ?? 'not_saved', room });
  const tries = [...adding.run.tries.filter(each => !isTryOf(tried)(each)), { ...tried, upload, refused: null }];
  return { ...adding, run: { ...adding.run, tries } };
}

/** What came of one student's pages. */
export const answered = (adding: Adding, write: Write, hashes: readonly string[], sent: Sent): Adding =>
  told(adding, { ...write, hashes, upload: '', refused: null }, sent);

/** Work the server refused the last time the teacher was here, or on another page: back on its student, with the reason. */
export function broughtBack(adding: Adding, cell: Cell, shortName: string, file: ReadFile, upload: string): Adding {
  const { pile, run } = adding;
  const before = tryOf(run, cell.studentId, null);
  const tried: Try = {
    cell,
    forId: null,
    shortName,
    fileIds: [...(before?.fileIds ?? []), file.id],
    hashes: [],
    scanPlace: 0,
    upload,
    refused: null,
  };
  const { why, room } = readUpload(cell, upload, []);
  const now = { pile: fileKept(pile, file, cell.studentId, upload), run };
  return turnedAway(now, tried, { why: why ?? 'not_saved', room });
}

/** Asks again about each that is on its way, or that this device sends again by itself. */
export function lookedAgain(adding: Adding): Adding {
  let now = adding;
  for (const each of adding.run.tries.filter(({ upload }) => upload)) {
    const sent = readUpload(each.cell, each.upload, each.hashes);
    const isSame = sent.state === (each.refused ? 'refused' : 'going') && sent.why === (each.refused?.why ?? null);
    if (!isSame) now = told(now, each, sent);
  }
  return now;
}

/** A new student's id is now the server's. */
export function runNamed(run: Run, from: string, to: string): Run {
  const now = (id: StudentId): StudentId => (id === from ? toStudentId(to) : studentIdNow(id));
  return {
    ...run,
    tries: run.tries.map(each => ({ ...each, cell: { ...each.cell, studentId: now(each.cell.studentId) } })),
    added: run.added.map(each => ({ ...each, studentId: now(each.studentId) })),
    onPaper: run.onPaper.map(now),
    leftAlone: run.leftAlone.map(now),
    paperNow: run.paperNow.map(each => ({ ...each, studentId: now(each.studentId) })),
  };
}
