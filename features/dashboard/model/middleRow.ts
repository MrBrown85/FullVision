// The Dashboard's middle row: how the Inbox, Bulletins and Competencies share the window, and what each shows in the room
// it has. The web page sizes its own boxes with these; the Mac asks for the whole row at once (`readMiddleRow`).
import type { AssessmentId } from '../../../data-api/ids.ts';
import type { BulletinsTile } from './bulletins.ts';
import type { InboxView, ToGradeView } from './inbox.ts';
import { cardsShown } from './inbox.ts';
import type { BulletinsShape, InboxShape, StacksFit } from './rowFit.ts';
import { fitRow, fitStacks, noteColumns, NOTES_FROM, questionLines } from './rowFit.ts';

/** What the row has to fit in, in pixels. */
export interface Room {
  readonly windowHeight: number;
  /** Where the row starts with the page scrolled to its top. */
  readonly top: number;
  /** Across the inside of a tile of the left column, less its padding and border. */
  readonly across: number;
  /** The tiles are one under another. */
  readonly isStacked: boolean;
}

/** What the Inbox is on. */
export interface InboxOn {
  /** The class has one. Its recent assessments, in its place, take all the room. */
  readonly hasInbox: boolean;
  readonly mode: InboxView;
  readonly isOpen: boolean;
  readonly isAdding: boolean;
  /** Files are held over it. */
  readonly isOver: boolean;
}

export const bulletinsShape = ({ state }: BulletinsTile, across: number): BulletinsShape => {
  if (state === 'none') return 'none';
  if (state !== 'notes') return 'strip';
  return across < NOTES_FROM ? 'rows' : 'notes';
};

/** Heights where the tiles are one under another. */
const STACKED = { inbox: 450, line: 64, bulletins: 300 };

const cardsIn = ({ stacks, piles, groups }: ToGradeView): number => stacks.length + piles.length + groups.length;

function inboxShape(view: ToGradeView, on: InboxOn, bulletins: BulletinsShape): InboxShape {
  if (!on.hasInbox || on.mode === 'rollcall' || on.isOpen || on.isAdding) return 'fill';
  if (cardsIn(view)) return 'stacks';
  return view.isQuiet && bulletins !== 'none' && !on.isOver ? 'quiet' : 'fill';
}

interface TilesFit {
  /** Null where the tiles are one under another. */
  readonly height: number | null;
  readonly inboxHeight: number;
  readonly bulletinsHeight: number;
  /** Nothing waits: the Inbox is one line, and Bulletins has the room. */
  readonly isLine: boolean;
  /** Null with no cards. */
  readonly stacks: StacksFit | null;
}

/** The heights, and what of the stacks fits. */
export function fitTiles(room: Room, bulletins: BulletinsShape, view: ToGradeView, on: InboxOn): TilesFit {
  const inbox = inboxShape(view, on, bulletins);
  const units = cardsIn(view);
  const stacks = {
    across: room.across,
    units,
    upcoming: view.upcoming.length,
    questions: view.questions.length,
    hasReturn: view.piles.length > 0,
  };
  const isLine = inbox === 'quiet';
  const wide = fitRow({ ...room, bulletins, inbox, stacks });
  const share = isLine ? STACKED.line : STACKED.inbox;
  const fit = room.isStacked
    ? { height: null, inboxHeight: share, bulletinsHeight: bulletins === 'none' ? 0 : STACKED.bulletins, stacks: null }
    : wide;
  // With a stack spread open there is still a size for the others.
  const sized = fit.stacks ?? fitStacks({ ...stacks, share: fit.inboxHeight });
  return { ...fit, isLine, stacks: units ? sized : null };
}

/** The question lines over what else the Inbox holds. */
export const linesIn = (view: ToGradeView, fit: StacksFit | null, height: number): number =>
  fit?.lines ?? questionLines(height - 128, view.questions.length);

/** Stacks and groups left out. Groups are first in the row, and the count is of the stacks left out. */
export const stacksLeftOut = (view: ToGradeView, fit: StacksFit | null, isOpen: boolean): number =>
  fit && !isOpen ? Math.max(0, view.stacks.length + view.groups.length - cardsShown(view, fit)) : 0;

/** Piles to return left out, once every stack shows: with one spread open they all stand beside it. */
export const pilesLeftOut = (view: ToGradeView, fit: StacksFit | null, isOpen: boolean): number =>
  fit && !isOpen && !stacksLeftOut(view, fit, isOpen) ? Math.max(0, cardsIn(view) - cardsShown(view, fit)) : 0;

interface NotesFit {
  /** Notes across, or 1 for rows. */
  readonly columns: number;
  /** How many bulletins there is room for, and how many are left out. */
  readonly shown: number;
  readonly more: number;
}

export function fitNotes(
  tile: BulletinsTile,
  shape: BulletinsShape,
  room: Pick<Room, 'across' | 'isStacked'>,
  height: number,
): NotesFit {
  const isNotes = shape === 'notes';
  const columns = !isNotes ? 1 : room.isStacked ? (room.across < 860 ? 2 : 3) : noteColumns(room.across);
  const shown = Math.min(tile.notes.length, isNotes ? columns : Math.max(0, Math.floor((height - 74) / 40)));
  return { columns, shown, more: isNotes && !room.isStacked ? tile.notes.length - shown : 0 };
}

/** One whose work is all graded has shut itself, and a quiz opens on its own page. */
export const openNow = (view: ToGradeView, picked: AssessmentId | null): AssessmentId | null =>
  view.stacks.some(({ assessmentId, isQuiz }) => assessmentId === picked && !isQuiz) ? picked : null;
