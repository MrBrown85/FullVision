// Whose each piece of the scan is: the name the teacher typed, else its sticker's, else the class list's. A sticker never
// changes a typed name, and names nobody when there is any doubt.
import type { StudentId } from '../../../data-api/ids.ts';
import type { StickerCode, StickerFound } from '../../../data-api/stickers.ts';
import type { Run, Scan, Sheet } from './scan.ts';
import { isOut, runsOf } from './scan.ts';

/** What reading the stickers has found. */
export interface Stickers {
  readonly codes: readonly StickerCode[];
  /** By page: null for none on it. A page not here hasn't been read. */
  readonly found: ReadonlyMap<number, StickerFound | null>;
}

export const NO_STICKERS: Stickers = { codes: [], found: new Map() };

/** Why the sticker on a piece's first page names nobody. */
type WhyNobody = 'twice' | 'retired' | 'other class' | 'left the class';

interface PieceSticker {
  readonly studentId: StudentId | null;
  readonly why: WhyNobody | null;
  /** The other pieces with the same sticker. */
  readonly also: readonly number[];
}

export interface Piece {
  /** Its place, from 0. */
  readonly at: number;
  /** Its pages in the scan, without those left out. */
  readonly pages: readonly number[];
  /** With them. */
  readonly sheets: readonly Sheet[];
  /** Its pages as runs: [[7, 8], [21, 21]]. */
  readonly spans: readonly (readonly [number, number])[];
  readonly studentId: StudentId | null;
  readonly isTyped: boolean;
  readonly isBySticker: boolean;
  readonly sticker: PieceSticker | null;
  /** Its sticker is waiting for its other pages to be read. */
  readonly isWaiting: boolean;
  /** Its sticker's student is typed on this piece. */
  readonly clashesWith: number | null;
  /** The pieces whose stickers say this one's student. */
  readonly clashedBy: readonly number[];
  /** A later page has someone else's sticker: `studentId` is null for one that isn't the class's. */
  readonly wrong: { readonly place: number; readonly studentId: StudentId | null } | null;
}

/** One left out between two pages doesn't part them. */
function spansOf(sheets: readonly Sheet[], isLeftOut: (sheet: Sheet) => boolean): Piece['spans'] {
  const spans: [number, number][] = [];
  let before = 0;
  let isNew = true;
  for (const sheet of sheets) {
    if (sheet.no !== before + 1) isNew = true;
    before = sheet.no;
    if (isLeftOut(sheet)) continue;
    const last = spans.at(-1);
    if (isNew || !last) spans.push([sheet.no, sheet.no]);
    else last[1] = sheet.no;
    isNew = false;
  }
  return spans;
}

/** Each piece's sticker, from its first page. A code held by two students names neither. */
function stickersOn(firsts: readonly number[], listed: ReadonlySet<StudentId>, { codes, found }: Stickers) {
  const codeOn = firsts.map(no => found.get(no)?.code ?? '');
  return codeOn.map((code, at): PieceSticker | null => {
    if (!code) return null;
    const also = codeOn.flatMap((other, place) => (other === code && place !== at ? place : []));
    const [label, ...others] = codes.filter(each => each.code === code);
    const no = (why: WhyNobody): PieceSticker => ({ studentId: null, why, also });
    if (also.length) return no('twice');
    if (!label || others.some(each => each.studentId !== label.studentId || each.isRetired !== label.isRetired))
      return no('other class');
    if (label.isRetired) return no('retired');
    return listed.has(label.studentId) ? { studentId: label.studentId, why: null, also } : no('left the class');
  });
}

/** Whose sticker is on a page: undefined for none, null for one that isn't a listed student's. */
function whoseOn(no: number, listed: ReadonlySet<StudentId>, { codes, found }: Stickers) {
  const code = found.get(no)?.code;
  if (!code) return undefined;
  return codes.find(each => each.code === code && listed.has(each.studentId))?.studentId ?? null;
}

interface Known {
  readonly scan: Scan;
  readonly runs: readonly Run[];
  readonly students: readonly StudentId[];
  readonly listed: ReadonlySet<StudentId>;
  readonly stickers: Stickers;
  readonly onFirst: readonly (PieceSticker | null)[];
  /** Student → the piece they are typed on. */
  readonly typedOn: ReadonlyMap<StudentId, number>;
}

/** Who a sticker makes it, if anyone. */
function bySticker({ typedOn, stickers }: Known, at: number, pages: readonly number[], says: StudentId | null) {
  if (!says) return { studentId: null, isWaiting: false, clashesWith: null };
  // A later page may show that it was cut wrong.
  if (pages.some(no => !stickers.found.has(no))) return { studentId: null, isWaiting: true, clashesWith: null };
  const there = typedOn.get(says);
  const isClash = there !== undefined && there !== at;
  return { studentId: isClash ? null : says, isWaiting: false, clashesWith: isClash ? there : null };
}

function pieceOf(known: Known, { from, to, kept }: Run, at: number): Piece {
  const { scan, runs, students, listed, stickers, onFirst } = known;
  const pages = kept.flatMap(place => scan.sheets[place]?.no ?? []);
  const [first = 0, ...later] = pages;
  const typed = scan.names.get(first);
  const isTyped = typed !== undefined;
  const sticker = onFirst[at] ?? null;
  const own = typed ?? sticker?.studentId ?? null;
  const place = later.findIndex(no => {
    const whose = whoseOn(no, listed, stickers);
    return whose !== undefined && (whose === null || whose !== own);
  });
  const wrongNo = later[place];
  const wrong =
    wrongNo === undefined ? null : { place: place + 2, studentId: whoseOn(wrongNo, listed, stickers) ?? null };
  const says = isTyped || wrong ? null : (sticker?.studentId ?? null);
  const found = bySticker(known, at, pages, says);
  const isListFit = scan.isInListOrder && runs.length === students.length;
  const isLeftToList = !isTyped && !sticker?.studentId;
  const sheets = scan.sheets.slice(from, to);
  return {
    at,
    pages,
    sheets,
    spans: spansOf(sheets, sheet => isOut(scan, sheet)),
    studentId: typed ?? found.studentId ?? (isLeftToList && isListFit ? (students[at] ?? null) : null),
    isTyped,
    isBySticker: found.studentId !== null,
    sticker,
    isWaiting: found.isWaiting,
    clashesWith: found.clashesWith,
    clashedBy: [],
    wrong,
  };
}

/** `students` in the class list's order. */
export function piecesOf(scan: Scan, students: readonly StudentId[], stickers: Stickers): readonly Piece[] {
  const runs = runsOf(scan);
  const listed = new Set(students);
  const firsts = runs.map(({ kept }) => scan.sheets[kept[0] ?? -1]?.no ?? 0);
  const typedOn = new Map(
    firsts.flatMap((no, at) => {
      const who = scan.names.get(no);
      return who ? [[who, at] as const] : [];
    }),
  );
  const known = { scan, runs, students, listed, stickers, typedOn, onFirst: stickersOn(firsts, listed, stickers) };
  const pieces = runs.map((run, at) => pieceOf(known, run, at));
  return pieces.map(piece => ({
    ...piece,
    clashedBy: pieces.filter(({ clashesWith }) => clashesWith === piece.at).map(({ at }) => at),
  }));
}

/** Students on more than one piece, with the pieces. */
export function onTwo(pieces: readonly Piece[]): ReadonlyMap<StudentId, readonly number[]> {
  const on = new Map<StudentId, readonly number[]>();
  for (const { studentId, at } of pieces) if (studentId) on.set(studentId, [...(on.get(studentId) ?? []), at]);
  return new Map([...on].filter(([, ats]) => ats.length > 1));
}

/** Whether the named pieces can go to their students. */
export const mayMatch = (pieces: readonly Piece[]): boolean =>
  pieces.some(({ studentId }) => studentId) && !onTwo(pieces).size;

/** "5, 7 and 9" */
export const pieceNumbers = (ats: readonly number[]): string =>
  [ats.slice(0, -1).map(at => at + 1), ats.slice(-1).map(at => at + 1)]
    .map(numbers => numbers.join(', '))
    .filter(Boolean)
    .join(' and ');
