// A scan of the whole pile, cut into one piece for each student. The pages stay in the scan's order unless the teacher
// moves one; a blank page left out stays where it is, so keeping it puts it back in its own piece.
import { MOST_PAGES } from '../../../data-api/addWork.ts';
import type { StudentId } from '../../../data-api/ids.ts';

export interface Sheet {
  /** Its page in the scan, from 1. */
  readonly no: number;
  readonly isBlank: boolean;
  /** Blank, and the teacher wants it. */
  readonly isKept: boolean;
  /** A piece starts here. */
  readonly isCut: boolean;
}

export interface Scan {
  readonly sheets: readonly Sheet[];
  readonly perStudent: number;
  readonly leavesBlanksOut: boolean;
  /** The teacher said the pile is in the class list's order. */
  readonly isInListOrder: boolean;
  /** The names the teacher put on, each held to the first page it was read from. Null for nobody, on purpose. */
  readonly names: ReadonlyMap<number, StudentId | null>;
}

/** Pages from one cut to the next, as places in `sheets`: `kept` are those not left out. */
export interface Run {
  readonly from: number;
  readonly to: number;
  readonly kept: readonly number[];
}

export const isOut = ({ leavesBlanksOut }: Pick<Scan, 'leavesBlanksOut'>, { isBlank, isKept }: Sheet): boolean =>
  leavesBlanksOut && isBlank && !isKept;

const keptAt = (scan: Scan): readonly number[] => scan.sheets.flatMap((sheet, at) => (isOut(scan, sheet) ? [] : at));

/** No runs at all when every page is left out. */
export function runsOf(scan: Scan): readonly Run[] {
  const kept = keptAt(scan);
  if (!kept.length) return [];
  const starts = scan.sheets.flatMap((sheet, at) => (at === 0 || sheet.isCut ? at : []));
  return starts.map((from, at) => {
    const to = starts[at + 1] ?? scan.sheets.length;
    return { from, to, kept: kept.filter(place => place >= from && place < to) };
  });
}

const cutAt = (scan: Scan, cuts: ReadonlySet<number>): Scan => ({
  ...scan,
  sheets: scan.sheets.map((sheet, at) => ({ ...sheet, isCut: at > 0 && cuts.has(at) })),
});

/** Every piece has a page, and none has more than work can have. One left empty joins the piece before it, or after it at
 * the start. */
function tidied(scan: Scan): Scan {
  const runs = runsOf(scan);
  const full = runs.filter(({ kept }) => kept.length);
  const starts = full.slice(1).map(({ from }) => from);
  const over = full.flatMap(({ kept }) => kept.filter((_, at) => at > 0 && at % MOST_PAGES === 0));
  return cutAt(scan, new Set([...starts, ...over]));
}

/** From kept page `first` on, a new piece every so many pages. Cuts up to `after` stay. */
function cutAgain(scan: Scan, after: number, first: number): Scan {
  const kept = keptAt(scan);
  const before = scan.sheets.flatMap((sheet, at) => (sheet.isCut && at <= after ? at : []));
  const next = kept.filter((place, at) => place > after && at >= first && (at - first) % scan.perStudent === 0);
  return tidied(cutAt(scan, new Set([...before, ...next])));
}

const within = (pages: number): number => Math.max(1, Math.min(MOST_PAGES, Math.round(pages) || 1));

/** Cuts the whole scan again. The last piece takes what is left. */
export function perStudentSet(scan: Scan, pages: number): Scan {
  const perStudent = within(pages);
  return cutAgain({ ...scan, perStudent }, -1, perStudent);
}

/** Pages for each student, when the scan divides evenly. Null when it doesn't. */
export function evenShare(scan: Scan, students: number): number | null {
  const pages = keptAt(scan).length;
  const share = students ? pages / students : 0;
  return Number.isInteger(share) && share >= 1 && share <= MOST_PAGES ? share : null;
}

/** `blanks`: whether each page is blank, in the scan's order. */
export function newScan(blanks: readonly boolean[], students: number): Scan {
  const scan: Scan = {
    sheets: blanks.map((isBlank, at) => ({ no: at + 1, isBlank, isKept: false, isCut: false })),
    perStudent: 1,
    leavesBlanksOut: true,
    isInListOrder: false,
    names: new Map(),
  };
  return perStudentSet(scan, evenShare(scan, students) ?? 1);
}

/** ›: a piece takes the next one's first page, and every piece after is cut again. */
export function onePageMore(scan: Scan, piece: number): Scan {
  const runs = runsOf(scan);
  const [run, next] = [runs[piece], runs[piece + 1]];
  const first = next?.kept[0];
  if (!run || first === undefined || run.kept.length >= MOST_PAGES) return scan;
  return cutAgain(scan, run.from, keptAt(scan).indexOf(first) + 1);
}

/** ‹: a piece gives its last page to the next. */
export function onePageFewer(scan: Scan, piece: number): Scan {
  const run = runsOf(scan)[piece];
  const last = run?.kept.at(-1);
  if (!run || last === undefined || run.kept.length < 2) return scan;
  return cutAgain(scan, run.from, keptAt(scan).indexOf(last));
}

/** Keeps a blank page, or leaves it out again. */
export const blankKept = (scan: Scan, no: number, isKept: boolean): Scan =>
  tidied({
    ...scan,
    sheets: scan.sheets.map(sheet => (sheet.no === no && sheet.isBlank ? { ...sheet, isKept } : sheet)),
  });

export const blanksLeftOut = (scan: Scan, leavesBlanksOut: boolean): Scan => tidied({ ...scan, leavesBlanksOut });

/** Puts a name on a piece, or nobody. */
export function pieceNamed(scan: Scan, piece: number, studentId: StudentId | null): Scan {
  const first = runsOf(scan)[piece]?.kept[0];
  const sheet = first === undefined ? undefined : scan.sheets[first];
  return sheet ? { ...scan, names: new Map(scan.names).set(sheet.no, studentId) } : scan;
}

/** Lets go of what was put on a piece, so its sticker names it. */
export function nameLetGo(scan: Scan, piece: number): Scan {
  const first = runsOf(scan)[piece]?.kept[0];
  const no = first === undefined ? undefined : scan.sheets[first]?.no;
  return { ...scan, names: new Map([...scan.names].filter(([page]) => page !== no)) };
}

export const whichPiece = (scan: Scan, no: number): number =>
  runsOf(scan).findIndex(({ kept }) => kept.some(at => scan.sheets[at]?.no === no));

/** A page of one piece made the last of another, for a pile out of order. The other piece keeps its first page, and so its
 * name. The one it leaves has no name once it starts on another page, and is gone with no pages left. Null when it can't. */
export function pageMoved(scan: Scan, no: number, toPiece: number): Scan | null {
  const runs = runsOf(scan);
  const fromPiece = whichPiece(scan, no);
  const [from, to] = [runs[fromPiece], runs[toPiece]];
  if (!from || !to || from === to || to.kept.length >= MOST_PAGES) return null;
  const place = scan.sheets.findIndex(sheet => sheet.no === no);
  const [page, last] = [scan.sheets[place], scan.sheets[to.kept.at(-1) ?? -1]];
  if (!page || !last) return null;
  const sheets = scan.sheets.filter(sheet => sheet !== page);
  // The piece it left still starts where it did.
  const following = place < from.to - 1 ? scan.sheets[place + 1] : undefined;
  const cut = sheets.map(sheet => (page.isCut && sheet === following ? { ...sheet, isCut: true } : sheet));
  const after = cut.findIndex(sheet => sheet.no === last.no) + 1;
  const names = new Map(scan.names);
  names.delete(no);
  const next = scan.sheets[from.kept[1] ?? -1];
  if (from.kept[0] === place && next) names.set(next.no, null);
  return tidied({ ...scan, names, sheets: [...cut.slice(0, after), { ...page, isCut: false }, ...cut.slice(after)] });
}

/** The pages of these pieces leave, with the blanks between them. The rest never take the class list's names. */
export function piecesGone(scan: Scan, pieces: readonly number[]): Scan {
  const runs = runsOf(scan).filter((_, at) => pieces.includes(at));
  const left = scan.sheets.filter((_, at) => !runs.some(({ from, to }) => at >= from && at < to));
  const names = new Map([...scan.names].filter(([no]) => left.some(sheet => sheet.no === no)));
  return tidied({ ...scan, sheets: left, names, isInListOrder: false });
}
