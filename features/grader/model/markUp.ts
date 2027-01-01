// Mark Up: the tools, what each does to a page's marks, and Undo and Redo while they are down. A place is a share of the page,
// so a mark is where it was put at any zoom and any turn.
import type { MarkId, PageId } from '../../../data-api/ids.ts';
import type {
  Ink,
  InkLine,
  MarksSaved,
  PageMark,
  PageNote,
  PagePoint,
  readWhoSees,
} from '../../../data-api/pageMarks.ts';
import type { GraderFocus } from './keys.ts';
import { LABELS } from './labels.ts';

export type MarkTool = 'hand' | 'pen' | 'highlight' | 'note' | 'tick' | 'cross' | 'eraser';

export const TOOLS: readonly { readonly tool: MarkTool; readonly name: string }[] = [
  { tool: 'hand', name: LABELS.hand },
  { tool: 'pen', name: LABELS.pen },
  { tool: 'highlight', name: LABELS.highlight },
  { tool: 'note', name: LABELS.noteTool },
  { tool: 'tick', name: LABELS.tick },
  { tool: 'cross', name: LABELS.cross },
  { tool: 'eraser', name: LABELS.eraser },
];
export const COLOURS: readonly { readonly ink: Ink; readonly name: string }[] = [
  { ink: 'red', name: LABELS.red },
  { ink: 'green', name: LABELS.green },
  { ink: 'blue', name: LABELS.blue },
];

/** Who sees the marks: a chip, and the whole of it on its tip. */
export interface MarkUpShown {
  readonly chip: string;
  readonly tip: string;
}

/** `name`: the student's first name, or the group's. */
export function markUpOf(whoSees: ReturnType<typeof readWhoSees>, name: string): MarkUpShown {
  if (whoSees === 'never') {
    const tip = `${name} won’t see these marks. Students See Your Mark Up is off for this piece.`;
    return { chip: LABELS.marksNever, tip };
  }
  return whoSees === 'onReturn'
    ? { chip: LABELS.marksOnReturn, tip: `${name} sees these marks and notes when you return the work.` }
    : { chip: LABELS.marksNow, tip: `${name} sees these marks and notes as soon as you make them.` };
}

/** Shares of the page's width: a line's thickness, and how far a pin, and a tick or cross, reach from their middle. */
const WIDTHS = { pen: 0.004, highlight: 0.03 } as const;
export const PIN = 0.018;
export const SIGN = 0.022;
/** How near a press has to be for the Eraser. */
const REACH = 0.015;
/** A line's next point is this far from its last, or it isn't kept. */
const STEP = 0.002;

const rounded = (share: number): number => Math.round(share * 10000) / 10000;
const roundedAt = ({ x, y }: PagePoint): PagePoint => ({ x: rounded(x), y: rounded(y) });

/** A page as laid out before it is turned: its middle on the screen, and its own width and height. */
interface PageBox {
  readonly middle: PagePoint;
  readonly width: number;
  readonly height: number;
}

/** Where on its page a place on the screen is. `turn` is in degrees, clockwise. */
export function placeOn({ middle, width, height }: PageBox, { x, y }: PagePoint, turn: number): PagePoint {
  const [across, down] = [x - middle.x, y - middle.y];
  const back: Readonly<Record<number, readonly [number, number]>> = {
    90: [down, -across],
    180: [-across, -down],
    270: [-down, across],
  };
  const [left, top] = back[((turn % 360) + 360) % 360] ?? [across, down];
  const share = (from: number, whole: number) => Math.min(1, Math.max(0, (from + whole / 2) / (whole || 1)));
  return { x: share(left, width), y: share(top, height) };
}

export const lineFrom = (type: InkLine['type'], color: Ink, id: MarkId, at: PagePoint): InkLine => ({
  id,
  type,
  color,
  width: WIDTHS[type],
  points: [roundedAt(at)],
});

/** The line on to here. The same one when that is too near its end to matter. */
export function lineTo(line: InkLine, at: PagePoint): InkLine {
  const end = line.points.at(-1);
  if (end && Math.abs(end.x - at.x) < STEP && Math.abs(end.y - at.y) < STEP) return line;
  return { ...line, points: [...line.points, roundedAt(at)] };
}

export const signAt = (type: 'tick' | 'cross', color: Ink, id: MarkId, at: PagePoint): PageMark => ({
  id,
  type,
  color,
  at: roundedAt(at),
});

type Marks = readonly PageMark[];

/** Null for no words: there is no note to keep. */
export function noteAt(id: MarkId, at: PagePoint, typed: string): PageMark | null {
  const text = typed.trim();
  return text ? { id, type: 'note', text, at: roundedAt(at) } : null;
}

/** A note being written, where it was begun. Its id is its own from the start. */
export interface NewNote {
  readonly id: MarkId;
  readonly page: PageId;
  readonly at: PagePoint;
}

/** The page's marks once a note is saved, or left half typed: by Done, Back, another student, another tool, or a Return. Left
    twice it is there once, as last typed. Null for no words, which keep nothing. Cancel doesn't ask. */
export function noteLeft(marks: Marks, { id, at }: NewNote, typed: string): Marks | null {
  const note = noteAt(id, at, typed);
  return note && [...without(marks, [id]), note];
}

/** From a place to a line between two others, in page widths. `tall`: the page's height over its width. */
function awayFrom(at: PagePoint, from: PagePoint, to: PagePoint, tall: number): number {
  const [across, down] = [to.x - from.x, (to.y - from.y) * tall];
  const [x, y] = [at.x - from.x, (at.y - from.y) * tall];
  const long = across ** 2 + down ** 2;
  const along = long ? Math.min(1, Math.max(0, (x * across + y * down) / long)) : 0;
  return Math.hypot(along * across - x, along * down - y);
}

function isUnder(mark: PageMark, at: PagePoint, tall: number): boolean {
  if (!('points' in mark)) return awayFrom(at, mark.at, mark.at, tall) <= REACH + (mark.type === 'note' ? PIN : SIGN);
  const reach = REACH + mark.width / 2;
  return mark.points.some((from, i) => awayFrom(at, from, mark.points[i + 1] ?? from, tall) <= reach);
}

/** The mark the Eraser takes here: the last made of those under it. */
export const markUnder = (marks: readonly PageMark[], at: PagePoint, tall: number): MarkId | null =>
  marks.filter(mark => isUnder(mark, at, tall)).at(-1)?.id ?? null;

export const without = (marks: readonly PageMark[], ids: readonly MarkId[]): readonly PageMark[] =>
  marks.filter(({ id }) => !ids.includes(id));

/** A note with its number, by the order they were made. */
export interface NumberedNote extends PageNote {
  readonly number: number;
  /** "Remove Note 2". */
  readonly removes: string;
}

export const notesIn = (marks: readonly PageMark[]): readonly NumberedNote[] =>
  marks
    .filter(mark => mark.type === 'note')
    .map((note, i) => ({ ...note, number: i + 1, removes: `Remove Note ${i + 1}` }));

/** Where a note's words go from its pin. Left out, they are to its right, and under it. */
export interface NoteSides {
  readonly 'data-left'?: true;
  readonly 'data-up'?: true;
}

/** Toward the page's middle as it is turned on the screen, and over the pin near its foot, where they would run off it. */
export function sidesOf({ at: { x, y } }: Pick<PageNote, 'at'>, turn: number): NoteSides {
  const quarter = ((turn % 360) + 360) % 360;
  const [across, down] = { 90: [1 - y, x], 180: [1 - x, 1 - y], 270: [y, 1 - x] }[quarter] ?? [x, y];
  return { ...(Number(across) > 0.6 && { 'data-left': true }), ...(Number(down) > 0.85 && { 'data-up': true }) };
}

/* ── Undo and Redo ────────────────────────────────────────────── */

interface PageHistory {
  readonly past: readonly Marks[];
  readonly now: Marks;
  readonly undone: readonly Marks[];
}

/** What was marked since the tools came down, by page. */
export interface Marked {
  readonly pages: Readonly<Record<PageId, PageHistory>>;
  /** The page last marked, which Undo and Redo are for. */
  readonly last: PageId | null;
  /** Why marks were not kept. '' for nothing. */
  readonly said: string;
}

export const NOTHING_MARKED: Marked = { pages: {}, last: null, said: '' };
const MOST = 200;

/** `was`: the page's marks before, when it had not been marked yet. */
export function marked(all: Marked, page: PageId, was: Marks, next: Marks): Marked {
  const { past, now } = all.pages[page] ?? { past: [], now: was };
  const history = { past: [...past, now].slice(-MOST), now: next, undone: [] };
  return { pages: { ...all.pages, [page]: history }, last: page, said: '' };
}

/** Null with nothing to undo, or to do again. */
export function stepped(all: Marked, does: 'undo' | 'redo'): Marked | null {
  const history = all.last && all.pages[all.last];
  if (!all.last || !history) return null;
  const { past, now, undone } = history;
  const next = (does === 'undo' ? past : undone).at(-1);
  if (!next) return null;
  const stepped =
    does === 'undo'
      ? { past: past.slice(0, -1), now: next, undone: [...undone, now] }
      : { past: [...past, now], now: next, undone: undone.slice(0, -1) };
  return { ...all, pages: { ...all.pages, [all.last]: stepped }, said: '' };
}

export const REFUSED = {
  changed: LABELS.marksChanged,
  gone: LABELS.marksGone,
  off: LABELS.marksOff,
  failed: LABELS.marksFailed,
} as const;

/** Once a save is answered: another device's marks take the place of these, with nothing left to undo on that page. */
export function afterSave(all: Marked, page: PageId, { result, marks }: MarksSaved): Marked {
  if (result === 'saved' || result === 'skipped') return all;
  const said = REFUSED[result];
  if (result !== 'changed') return { ...all, said };
  return { ...all, pages: { ...all.pages, [page]: { past: [], now: marks, undone: [] } }, said };
}

/* ── Keys ─────────────────────────────────────────────────────── */

export type MarkKey = 'toggle' | 'close' | 'hand' | 'undo' | 'redo' | null;

/** What a key does with Mark Up. Asked before graderKeyDoes, which has the key when this is null. `isTyping`: the keyboard is
    in a box, whatever is in it. */
export function markKeyDoes(
  key: string,
  { focus, isTyping, isDown }: { readonly focus: GraderFocus; readonly isTyping: boolean; readonly isDown: boolean },
  { hasShift, hasCommand }: { readonly hasShift: boolean; readonly hasCommand: boolean },
): MarkKey {
  if (isTyping || focus === 'question') return null;
  const letter = key.toLowerCase();
  if (!hasCommand && letter === 'm') return 'toggle';
  if (!isDown) return null;
  if (hasCommand) return letter === 'z' ? (hasShift ? 'redo' : 'undo') : letter === 'y' ? 'redo' : null;
  return letter === 'h' ? 'hand' : key === 'Escape' ? 'close' : null;
}
