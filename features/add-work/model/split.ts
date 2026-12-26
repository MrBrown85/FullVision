// Everything Split the Scan says: one rule answers for the whole screen, on the web and on the Mac.
import { MOST_PAGES } from '../../../data-api/addWork.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Piece, Stickers } from './pieces.ts';
import { mayMatch, onTwo, pieceNumbers, piecesOf } from './pieces.ts';
import type { Scan, Sheet } from './scan.ts';
import { isOut } from './scan.ts';
import { stickerWords } from './stickerWords.ts';
import type { PageStudent } from './where.ts';
import { callOf } from './where.ts';

/** One page of a piece. */
export interface SheetShown {
  readonly no: number;
  readonly isOut: boolean;
  /** Blank and kept: it can be left out again. */
  readonly mayLeaveOut: boolean;
  /** Its sticker is upside down. */
  readonly isUpsideDown: boolean;
}

export interface PieceShown {
  readonly at: number;
  /** The piece's first page in the scan, which its name is held to. */
  readonly first: number;
  readonly pages: readonly number[];
  readonly sheets: readonly SheetShown[];
  /** "Piece 5 · Pages 9–10" */
  readonly title: string;
  readonly studentId: StudentId | null;
  readonly name: string;
  /** Named from the class list, not by the teacher or a sticker. */
  readonly isFromList: boolean;
  readonly isTwice: boolean;
  /** "Mia is on pieces 5 and 9", or that they have work in. */
  readonly note: string;
  readonly isBySticker: boolean;
  readonly sticker: string;
  /** Its sticker says another name than the one typed. */
  readonly mayUseSticker: boolean;
  /** "2 pages" */
  readonly size: string;
  readonly mayFewer: boolean;
  readonly mayMore: boolean;
  /** "Make It Mia’s Page 3", for a page moved here. */
  readonly makeIt: string;
  readonly isFull: boolean;
}

export interface SplitPage {
  readonly pieces: readonly PieceShown[];
  /** "56 pages make 28 pieces of 2." */
  readonly line: string;
  readonly blanks: string;
  readonly order: string;
  readonly isOrderWrong: boolean;
  readonly checkEnds: boolean;
  readonly named: number;
  readonly toName: number;
  readonly onTwo: number;
  readonly leftOut: number;
  /** "Reading stickers: 4 of 56", '' with none. */
  readonly stickers: string;
  readonly mayMatch: boolean;
}

/** In a sentence, with no capital. */
const some = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

/** "Pages 3–5", "Page 12", "Pages 7–8, 21". */
export function pagesWords(spans: Piece['spans'], isCapital: boolean): string {
  const [first] = spans;
  const isOne = spans.length === 1 && first?.[0] === first?.[1];
  const list = spans.map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)).join(', ');
  return `${isCapital ? 'P' : 'p'}${isOne ? 'age' : 'ages'} ${list}`;
}

/** "55 pages make 28 pieces: 27 of 2 and 1 of 1." */
function lineOf(pieces: readonly Piece[], pageCount: number): string {
  if (!pieces.length) return pageCount ? 'Every page is left out.' : '';
  const sizes = new Map<number, number>();
  for (const { pages } of pieces) sizes.set(pages.length, (sizes.get(pages.length) ?? 0) + 1);
  const kept = pieces.reduce((sum, { pages }) => sum + pages.length, 0);
  const start = `${kept} ${kept === 1 ? 'page makes' : 'pages make'} ${some(pieces.length, 'piece')}`;
  const most = [...sizes].sort(([a, many], [b, few]) => few - many || a - b);
  if (most.length === 1) return `${start} of ${most[0]?.[0]}.`;
  const parts = most.map(([size, count]) => `${count} of ${size}`);
  return `${start}: ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.`;
}

function blanksWords({ sheets, leavesBlanksOut }: Scan): string {
  const blank = sheets.filter(({ isBlank }) => isBlank);
  const kept = blank.filter(({ isKept }) => isKept).length;
  if (!blank.length) return 'No blank pages found.';
  if (!leavesBlanksOut) return `${some(blank.length, 'page looks', 'pages look')} blank. All are kept.`;
  const left = `${some(blank.length - kept, 'blank page')} left out. Click one to keep it.`;
  return kept ? `${left} ${kept} kept.` : left;
}

function orderWords(scan: Scan, students: number, pieces: number): string {
  if (!scan.isInListOrder)
    return 'Each piece shows the top of its first page. Type two or three letters and press Return; the next piece is ready.';
  if (pieces !== students)
    return `Class List Order needs one piece for each student: ${some(students, 'student')}, ${some(pieces, 'piece')}. Type the names instead.`;
  return 'Each piece gets the next student on the class list. Type a name on a piece to change it.';
}

function stickersLine(pieces: readonly Piece[], { codes, found }: Stickers): string {
  const pages = pieces.flatMap(piece => piece.pages);
  if (!codes.length || !pages.length) return '';
  const read = pages.filter(no => found.has(no)).length;
  if (read < pages.length) return `Reading stickers: ${read} of ${pages.length}`;
  const by = pieces.filter(({ isBySticker }) => isBySticker).length;
  const left = pieces.filter(({ studentId }) => !studentId).length;
  return `${some(by, 'piece')} named by sticker, ${left} left to type.`;
}

const sheetShown = (scan: Scan, sheet: Sheet, { found }: Stickers): SheetShown => ({
  no: sheet.no,
  isOut: isOut(scan, sheet),
  mayLeaveOut: scan.leavesBlanksOut && sheet.isBlank && sheet.isKept,
  isUpsideDown: found.get(sheet.no)?.isUpsideDown === true,
});

/** What a page moved to the piece becomes. */
export const makeItWords = (piece: Piece, students: readonly PageStudent[]): string => {
  const place = piece.pages.length + 1;
  return piece.studentId
    ? `${callOf(students, piece.studentId)}’s Page ${place}`
    : `Page ${place} of Piece ${piece.at + 1}`;
};

function pieceShown(piece: Piece, isLast: boolean, asked: SplitAsk, twice: readonly number[]): PieceShown {
  const { scan, students, stickers } = asked;
  const { at, pages, studentId, sticker } = piece;
  const student = students.find(each => each.studentId === studentId);
  const isOverdue = twice.length > 0 && studentId;
  const had = student?.work ? 'Already has work in' : '';
  const typedOver = piece.isTyped && sticker?.studentId && sticker.studentId !== studentId;
  return {
    at,
    first: pages[0] ?? 0,
    pages,
    sheets: piece.sheets.map(sheet => sheetShown(scan, sheet, stickers)),
    title: `Piece ${at + 1} · ${pagesWords(piece.spans, true)}`,
    studentId,
    name: student?.name ?? '',
    isFromList: studentId !== null && !piece.isTyped && !piece.isBySticker,
    isTwice: twice.length > 0,
    note: isOverdue ? `${callOf(students, studentId)} is on pieces ${pieceNumbers(twice)}` : had,
    isBySticker: piece.isBySticker,
    sticker: stickers.codes.length ? stickerWords(piece, students) : '',
    mayUseSticker: Boolean(typedOver) && piece.clashesWith === null && !piece.wrong,
    size: some(pages.length, 'page'),
    mayFewer: pages.length > 1,
    mayMore: !isLast && pages.length < MOST_PAGES,
    makeIt: `Make It ${makeItWords(piece, students)}`,
    isFull: pages.length >= MOST_PAGES,
  };
}

export interface SplitAsk {
  readonly scan: Scan;
  /** The class list, or both. */
  readonly students: readonly PageStudent[];
  readonly stickers: Stickers;
}

export function readSplit(asked: SplitAsk): SplitPage {
  const { scan, students, stickers } = asked;
  const ids = students.map(({ studentId }) => studentId);
  const pieces = piecesOf(scan, ids, stickers);
  const twice = onTwo(pieces);
  const named = pieces.filter(({ studentId }) => studentId).length;
  const isFit = pieces.length === ids.length;
  return {
    pieces: pieces.map((piece, at) =>
      pieceShown(piece, at === pieces.length - 1, asked, (piece.studentId && twice.get(piece.studentId)) || []),
    ),
    line: lineOf(pieces, scan.sheets.length),
    blanks: blanksWords(scan),
    order: orderWords(scan, ids.length, pieces.length),
    isOrderWrong: scan.isInListOrder && !isFit,
    checkEnds: scan.isInListOrder && isFit,
    named,
    toName: pieces.length - named,
    onTwo: twice.size,
    leftOut: scan.sheets.filter(sheet => isOut(scan, sheet)).length,
    stickers: stickersLine(pieces, stickers),
    mayMatch: mayMatch(pieces),
  };
}

interface PageMove {
  /** The piece it would go to. */
  readonly at: number;
  readonly name: string;
}

/** Each other piece a page of piece `from` could go to. Two pieces with one name are told apart by their numbers. */
export function pageMoves(pieces: readonly PieceShown[], from: number): readonly PageMove[] {
  const others = pieces.filter(({ at, isFull }) => at !== from && !isFull);
  return others.map(({ at, makeIt, pages }) => {
    const isOne = others.filter(other => other.makeIt === makeIt).length === 1;
    return { at, name: isOne ? makeIt : `Make It Page ${pages.length + 1} of Piece ${at + 1}` };
  });
}
