// What a page moved to another piece, and the pieces sent to the class, say about it: nothing changes out of sight.
import type { StudentId } from '../../../data-api/ids.ts';
import type { Piece } from './pieces.ts';
import { piecesOf } from './pieces.ts';
import type { ReadFile } from './pile.ts';
import { TOO_MANY } from './pile.ts';
import type { Scan } from './scan.ts';
import { pageMoved, piecesGone, whichPiece } from './scan.ts';
import type { SplitAsk } from './split.ts';
import { makeItWords, pagesWords } from './split.ts';

export interface Changed {
  readonly scan: Scan;
  readonly said: string;
}

const piecesIn = ({ scan, students, stickers }: SplitAsk): readonly Piece[] =>
  piecesOf(
    scan,
    students.map(({ studentId }) => studentId),
    stickers,
  );

/** "Page 5 is now Mia’s Page 3." */
export function movedPage(asked: SplitAsk, no: number, toPiece: number): Changed {
  const { scan, students } = asked;
  const pieces = piecesIn(asked);
  const [from, to] = [pieces[whichPiece(scan, no)], pieces[toPiece]];
  const next = pageMoved(scan, no, toPiece);
  if (!from || !to || from === to) return { scan, said: '' };
  if (!next) return { scan, said: TOO_MANY };
  const name = students.find(({ studentId }) => studentId === from.studentId)?.name ?? '';
  const said = [`Page ${no} is now ${makeItWords(to, students)}.`];
  if (from.pages.length === 1)
    said.push(`Piece ${from.at + 1} had no pages left and went${name ? `, and ${name} with it` : ''}.`);
  else if (from.pages[0] === no && name)
    said.push(`The piece it came from starts on another page now, so ${name} came off it.`);
  return { scan: next, said: said.join(' ') };
}

/** A named piece, for its student. */
export interface Matched {
  readonly studentId: StudentId;
  /** Its pages in the scan. */
  readonly nos: readonly number[];
  readonly name: ReadFile['name'];
}

/** The named pieces go to the class page, and those with no name stay. */
export function matchedPieces(
  asked: SplitAsk,
): Changed & { readonly matched: readonly Matched[]; readonly left: number } {
  const pieces = piecesIn(asked);
  const named = pieces.filter(({ studentId }) => studentId);
  const left = pieces.length - named.length;
  const went = `${named.length} ${named.length === 1 ? 'piece' : 'pieces'} went to the class page.`;
  return {
    scan: piecesGone(
      asked.scan,
      named.map(({ at }) => at),
    ),
    said: left ? `${went} ${left} ${left === 1 ? 'piece has' : 'pieces have'} no name yet.` : went,
    left,
    matched: named.flatMap(({ studentId, pages, spans }) =>
      studentId ? [{ studentId, nos: pages, name: `Scan, ${pagesWords(spans, false)}` }] : [],
    ),
  };
}

/** "56 pages", as the top of the page says it. */
export const pileWords = (pages: number): string => `${pages} ${pages === 1 ? 'Page' : 'Pages'}`;

/** What closing a scan still being read would lose. */
export const readingWords = (page: number): string =>
  page ? `${page} ${page === 1 ? 'page has' : 'pages have'} been read.` : '';
