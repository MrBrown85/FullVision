// What the teacher does in the Mac's Split the Scan.
import type { StudentId } from '../../../data-api/ids.ts';
import { letPagesGo } from '../../../data-api/madePages.ts';
import type { NameOffer } from '../model/pieceNames.ts';
import { offersOn, returnTakes, tabTakes } from '../model/pieceNames.ts';
import { pieceMatched } from '../model/pile.ts';
import type { Scan } from '../model/scan.ts';
import {
  blankKept,
  blanksLeftOut,
  nameLetGo,
  onePageFewer,
  onePageMore,
  perStudentSet,
  pieceNamed,
} from '../model/scan.ts';
import type { Changed, Matched } from '../model/scanMoves.ts';
import { matchedPieces, movedPage } from '../model/scanMoves.ts';
import { startedFresh } from '../model/scanSetup.ts';
import type { PieceShown } from '../model/split.ts';
import { pageMoves, readSplit } from '../model/split.ts';
import { changePile, changeWork, heldWork, placesOf } from './held.ts';
import { jobsDropped } from './jobs.ts';
import type { ChangeScan, Cutting, HeldScan } from './scanHeld.ts';
import {
  askOf,
  changeCut,
  everyTurned,
  newHeldScan,
  pageTurned,
  scanRead,
  setupKept,
  stickersLookedFor,
} from './scanHeld.ts';

const isOpen = (own: HeldScan): boolean => !own.isLeft();
const changing =
  (own: HeldScan): ChangeScan =>
  next =>
    isOpen(own) && changeWork(({ scan }) => (scan ? { scan: { ...scan, ...next(scan) } } : {}));

const cutNow = (): Cutting | null => heldWork()?.scan?.cut ?? null;

let isLooking = false;
/** One look at a time, however often the scan changes. */
function lookForStickers(own: HeldScan): void {
  if (isLooking) return;
  isLooking = true;
  stickersLookedFor(own, cutNow, changing(own))
    .catch(reportError)
    .finally(() => {
      isLooking = false;
    });
}

/** Opens a PDF of the whole pile. `key` is the app's own name for it. */
export function scanOpened(key: string): void {
  const now = heldWork();
  if (!now || now.isRunning) return;
  const own = newHeldScan();
  changeWork(() => ({ scan: own }));
  scanRead(key, placesOf(now), own, changing(own))
    .then(() => (isOpen(own) ? lookForStickers(own) : undefined))
    .catch(reportError);
}

/** How far the app is with reading it. False once the scan has been closed, and the app stops. */
export function scanStepped(isBlankStep: boolean, page: number, pages: number): boolean {
  if (!heldWork()?.scan) return false;
  changeWork(({ scan }) => (scan ? { scan: { ...scan, step: isBlankStep ? 'blank' : 'read', page, pages } } : {}));
  return true;
}

export function scanClosed(): void {
  const scan = heldWork()?.scan;
  if (!scan) return;
  scan.leave();
  jobsDropped('codes');
  jobsDropped('turn');
  changeWork(() => ({ scan: null }));
  letPagesGo([...(scan.cut?.pages.values() ?? [])]);
}

const SPLIT_DOES = [
  'per',
  'blanks',
  'listOrder',
  'fewer',
  'more',
  'keep',
  'leaveOut',
  'letGo',
  'move',
  'turn',
  'turnEvery',
  'fresh',
] as const;
export type SplitDoes = (typeof SPLIT_DOES)[number];

/** The ways to change how it is cut. `at` is a piece or, for keep and leaveOut, a page. */
function cutAgain(scan: Scan, does: SplitDoes, at: number): Scan {
  switch (does) {
    case 'per':
      return perStudentSet(scan, at);
    case 'blanks':
      return blanksLeftOut(scan, at > 0);
    case 'listOrder':
      return { ...scan, isInListOrder: at > 0 };
    case 'fewer':
      return onePageFewer(scan, at);
    case 'more':
      return onePageMore(scan, at);
    case 'keep':
      return blankKept(scan, at, true);
    case 'leaveOut':
      return blankKept(scan, at, false);
    case 'letGo':
      return nameLetGo(scan, at);
    case 'move':
    case 'turn':
    case 'turnEvery':
    case 'fresh':
      return scan;
  }
}

/** `at`: a page, a piece, a number of pages, or 1 and 0 for on and off. `to`: the piece a page moves to. */
export function splitDid(does: SplitDoes, at: number, to: number): void {
  const now = heldWork();
  const own = now?.scan;
  const cut = own?.cut;
  if (!own || !cut) return;
  const set = changeCut(changing(own));
  if (does === 'turn')
    pageTurned(at, cut, changing(own))
      .then(() => lookForStickers(own))
      .catch(reportError);
  else if (does === 'turnEvery')
    everyTurned(own, cut, changing(own))
      .then(() => lookForStickers(own))
      .catch(reportError);
  else if (does === 'fresh') set(() => ({ ...startedFresh(cut.scan, cut.fresh), setup: '' }));
  else if (does === 'move') set(() => movedPage(askOf(cut, placesOf(now)), at, to));
  else set(() => ({ scan: cutAgain(cut.scan, does, at), said: '' }));
  lookForStickers(own);
}

export const splitNow = () => {
  const now = heldWork();
  const cut = now?.scan?.cut;
  if (!now?.scan || !cut) return null;
  const ask = askOf(cut, placesOf(now));
  return { own: now.scan, cut, ask, page: readSplit(ask), places: placesOf(now) };
};

const pieceAt = (at: number): PieceShown | undefined => splitNow()?.page.pieces[at];

/** Who the letters typed on a piece could be. */
export function namesTyped(at: number, letters: string): readonly NameOffer[] {
  const split = splitNow();
  return split ? offersOn(split.page.pieces, split.ask.students, at, letters) : [];
}

export interface NameTaken {
  /** The piece has the name, or nobody: the box can go. */
  readonly isTaken: boolean;
}

function named(at: number, studentId: StudentId | null): NameTaken {
  const split = splitNow();
  if (!split || (studentId === null && !pieceAt(at)?.studentId)) return { isTaken: false };
  changeCut(changing(split.own))(({ scan }) => ({ scan: pieceNamed(scan, at, studentId), said: '' }));
  return { isTaken: true };
}

/** Pressed on, in the list. */
export const nameChosen = (at: number, studentId: StudentId): NameTaken => named(at, studentId);

const NAME_KEYS = ['return', 'tab'] as const;
export type NameKey = (typeof NAME_KEYS)[number];

/** Return or Tab, with these letters typed. `lit` is the offer the list shows lit, and `isPicked` that the arrows chose it. */
export function nameKeyed(key: NameKey, at: number, letters: string, lit: number, isPicked: boolean): NameTaken {
  const split = splitNow();
  if (!split) return { isTaken: false };
  const took =
    key === 'tab'
      ? tabTakes(split.ask.students, letters)
      : returnTakes(namesTyped(at, letters), { lit, isPicked, typed: letters });
  if (took.said) changeCut(changing(split.own))(() => ({ said: took.said }));
  return took.studentId === undefined ? { isTaken: false } : named(at, took.studentId);
}

export interface PieceMove {
  readonly at: number;
  readonly name: string;
}

export const movesOff = (at: number): readonly PieceMove[] => pageMoves(splitNow()?.page.pieces ?? [], at);

/** What a piece is called once it is a file on its student. */
export const pieceFileId = ({ name }: HeldScan, { nos }: Pick<Matched, 'nos'>): string => `${name}-${nos[0] ?? 0}`;

/** These pieces go to their students, and leave the scan as `scan` has it. */
export function piecesTaken(matched: readonly Matched[], { scan, said }: Changed): void {
  const split = splitNow();
  if (!split) return;
  const [place] = split.places;
  if (place) setupKept(place, split.cut);
  const made = matched.map(piece => ({
    ...piece,
    id: pieceFileId(split.own, piece),
    pages: piece.nos.flatMap(no => split.cut.pages.get(no) ?? []),
  }));
  const gone = new Set(matched.flatMap(({ nos }) => nos));
  changeWork(({ pages }) => ({ pages: new Map([...pages, ...made.map(each => [each.id, each.pages] as const)]) }));
  changePile(pile =>
    made.reduce((now, { id, name, pages, nos, studentId }) => {
      const file = { id, name, pages: pages.length, refusal: '' };
      return pieceMatched(now, file, studentId, nos[0] ?? 1);
    }, pile),
  );
  changeCut(changing(split.own))(({ pages }) => ({
    scan,
    said,
    pages: new Map([...pages].filter(([no]) => !gone.has(no))),
  }));
}

/** The named pieces go to their students. Answers whether the scan is done with. */
export function piecesMatched(): boolean {
  const split = splitNow();
  if (!split?.page.mayMatch || split.cut.turning.length || split.cut.every.step) return false;
  const { matched, left, scan, said } = matchedPieces(split.ask);
  piecesTaken(matched, { scan, said });
  if (!left) scanClosed();
  return !left;
}
