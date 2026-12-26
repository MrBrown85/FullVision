// Mark Up as an app draws it: the app says what the pointer did, and is given each page's marks to draw. The marks, their
// Undo and Redo, and their saves are kept here while the tools are down. The web page keeps its own (web/pane/useMarked.ts).
import type { ClassId, MarkId, PageId } from '../../../data-api/ids.ts';
import { toMarkId } from '../../../data-api/ids.ts';
import { settledOn } from '../../../data-api/pageInk.ts';
import type { Ink, MarkedPage, PageMark, PagePoint } from '../../../data-api/pageMarks.ts';
import { INKS, loadMarks, openPage, readPageMarks } from '../../../data-api/pageMarks.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { GraderFocus } from './keys.ts';
import type { Marked, MarkTool } from './markUp.ts';
import {
  afterSave,
  COLOURS,
  isLeftward,
  lineFrom,
  lineTo,
  marked,
  markKeyDoes,
  markUnder,
  notesIn,
  noteLeft,
  NOTHING_MARKED,
  PIN,
  SIGN,
  signAt,
  stepped,
  TOOLS,
  without,
} from './markUp.ts';

/** What the pointer has done with a tool, from where it was pressed. */
export interface Stroke {
  readonly page: PageId;
  readonly tool: MarkTool;
  readonly ink: Ink;
  readonly points: readonly PagePoint[];
  /** The page's height over its width. */
  readonly tall: number;
}

/** A line, a tick or a cross. */
interface DrawnMark {
  readonly id: MarkId;
  readonly kind: 'pen' | 'highlight' | 'tick' | 'cross';
  /** "#d93025". */
  readonly colour: string;
  /** A line's thickness, or how far a tick or a cross reaches from its middle: a share of the page's width. */
  readonly size: number;
  /** A line's places. A tick's or a cross's one middle. */
  readonly points: readonly PagePoint[];
}

interface DrawnNote {
  readonly id: MarkId;
  readonly number: number;
  /** "Remove Note 2". */
  readonly removes: string;
  readonly text: string;
  readonly at: PagePoint;
  /** Its words go to the left of its pin, toward the page's middle. */
  readonly isLeft: boolean;
}

interface DrawnPage {
  readonly page: PageId;
  readonly marks: readonly DrawnMark[];
  readonly notes: readonly DrawnNote[];
}

interface ToolButton {
  readonly tool: MarkTool;
  readonly name: string;
}

interface InkButton {
  readonly ink: Ink;
  readonly name: string;
  readonly colour: string;
}

export interface MarksShown {
  readonly tools: readonly ToolButton[];
  readonly inks: readonly InkButton[];
  readonly pages: readonly DrawnPage[];
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Why marks were not kept. '' for nothing. */
  readonly said: string;
  readonly noteColour: string;
  /** How far a note's pin reaches from its middle: a share of the page's width. */
  readonly pin: number;
}

/** A page, as it is turned on the screen, in degrees. */
export interface TurnedPage {
  readonly page: PageId;
  readonly turn: number;
}

const DOOR = { loadMarks, openPage, readPageMarks };
type MarkDoor = typeof DOOR;

let all: Marked = NOTHING_MARKED;
let open = new Map<PageId, MarkedPage>();
let saving: Promise<void> = Promise.resolve();

/** Done once the server has answered the last save: `marksShown` then has its marks, if another device saved first. */
export const marksSaved = (): Promise<void> => saving;

/** The tools come down, or go away, or another student's pages are on the screen: Undo starts from here. */
export async function marksBegun(cell: Cell, isDown: boolean, door: MarkDoor = DOOR): Promise<void> {
  all = NOTHING_MARKED;
  open = new Map();
  if (isDown) await door.loadMarks(cell.classId, cell.assessmentId);
}

const marksOf = (classId: ClassId, page: PageId, door: MarkDoor): readonly PageMark[] =>
  all.pages[page]?.now ?? door.readPageMarks(classId, page);

/** Shown at once, and saved. Done once the server has answered. */
async function keep(classId: ClassId, page: PageId, next: Marked, door: MarkDoor): Promise<void> {
  const one = open.get(page) ?? door.openPage(classId, page);
  open.set(page, one);
  all = next;
  const answer = await one.save(next.pages[page]?.now ?? []);
  // Only while these tools are the ones down.
  if (open.get(page) === one) all = afterSave(all, page, answer);
}

function put(classId: ClassId, page: PageId, next: readonly PageMark[], door: MarkDoor): void {
  saving = keep(classId, page, marked(all, page, marksOf(classId, page, door), next), door);
}

const DRAWING = toMarkId('drawing');

/** The page's marks with this stroke on it, or without what the Eraser went over. */
function strokeOn(marks: readonly PageMark[], { tool, ink, points, tall }: Stroke, id: MarkId): readonly PageMark[] {
  const [from, ...rest] = points;
  if (!from || tool === 'hand' || tool === 'note') return marks;
  if (tool === 'tick' || tool === 'cross') return [...marks, signAt(tool, ink, id, from)];
  if (tool === 'eraser')
    return points.reduce((left, at) => {
      const under = markUnder(left, at, tall);
      return under ? without(left, [under]) : left;
    }, marks);
  return [...marks, rest.reduce(lineTo, lineFrom(tool, ink, id, from))];
}

function drawn(mark: PageMark): readonly DrawnMark[] {
  if (mark.type === 'note') return [];
  const isLine = 'points' in mark;
  return [
    {
      id: mark.id,
      kind: mark.type,
      colour: INKS[mark.color],
      size: isLine ? mark.width : SIGN,
      points: isLine ? mark.points : [mark.at],
    },
  ];
}

/** What to draw on these pages. `stroke`: the one still being drawn. */
export function marksShown(
  classId: ClassId,
  pages: readonly TurnedPage[],
  stroke: Stroke | null,
  door: MarkDoor = DOOR,
): MarksShown {
  return {
    tools: TOOLS,
    inks: COLOURS.map(each => ({ ...each, colour: INKS[each.ink] })),
    pages: pages.map(({ page, turn }) => {
      const kept = marksOf(classId, page, door);
      const marks = stroke?.page === page ? strokeOn(kept, stroke, DRAWING) : kept;
      const notes = notesIn(marks).map(({ id, number, removes, text, at }) => ({
        id,
        number,
        removes,
        text,
        at,
        isLeft: isLeftward(at, turn),
      }));
      return { page, marks: marks.flatMap(drawn), notes };
    }),
    canUndo: stepped(all, 'undo') !== null,
    canRedo: stepped(all, 'redo') !== null,
    said: all.said,
    noteColour: INKS.red,
    pin: PIN,
  };
}

/** The pointer has let go. `id`: the new mark's. */
export function strokeDone(classId: ClassId, stroke: Stroke, id: MarkId, door: MarkDoor = DOOR): void {
  const marks = marksOf(classId, stroke.page, door);
  const next = strokeOn(marks, stroke, id);
  if (next === marks) return;
  const settled = next.map(mark => (mark.id === id && 'points' in mark ? settledOn(stroke.page, mark) : mark));
  put(classId, stroke.page, settled, door);
}

/** A note as it is kept. Its id is its own from when its box opens. */
export interface NoteTyped {
  readonly page: PageId;
  readonly id: MarkId;
  readonly at: PagePoint;
  readonly text: string;
}

/** Saved, or its box left half typed. */
export function noteKept(classId: ClassId, typed: NoteTyped, door: MarkDoor = DOOR): void {
  const next = noteLeft(marksOf(classId, typed.page, door), typed, typed.text);
  if (next) put(classId, typed.page, next, door);
}

export const markRemoved = (classId: ClassId, page: PageId, id: MarkId, door: MarkDoor = DOOR): void =>
  put(classId, page, without(marksOf(classId, page, door), [id]), door);

/** Undo, or Redo, on the page last marked. */
export function marksStepped(classId: ClassId, isRedo: boolean, door: MarkDoor = DOOR): void {
  const next = stepped(all, isRedo ? 'redo' : 'undo');
  if (next?.last) saving = keep(classId, next.last, next, door);
}

interface MarkKeyPressed {
  readonly does: 'nothing' | 'toggle' | 'close' | 'hand' | 'undo' | 'redo';
}

/** What a key does with Mark Up, before `graderKeyDoes`. */
export const markKeyPressed = (
  key: string,
  focus: GraderFocus,
  isTyping: boolean,
  isDown: boolean,
  hasShift: boolean,
  hasCommand: boolean,
): MarkKeyPressed => ({
  does: markKeyDoes(key, { focus, isTyping, isDown }, { hasShift, hasCommand }) ?? 'nothing',
});
