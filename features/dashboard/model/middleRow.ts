// The Dashboard's middle row: how the Inbox, Bulletins and Competencies share the window, and what each shows in the room
// it has. The web page sizes its own boxes with these; the Mac asks for the whole row at once (`readMiddleRow`).
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { readInbox } from '../../../data-api/inbox.ts';
import { takesSentWork } from '../../../data-api/recentWork.ts';
import type { BulletinsTile } from './bulletins.ts';
import { readBulletinsTile } from './bulletins.ts';
import { isSpanCovered } from './competencies.ts';
import type { InboxView, NextTaking, OpenStackShown, ToGradeView, WorkTarget } from './inbox.ts';
import {
  cardsShown,
  isTaking,
  readChips,
  readInboxView,
  readNextTaking,
  readOpenStackShown,
  readTargets,
  readToGradeView,
} from './inbox.ts';
import type { AskedLine } from './questions.ts';
import { askedLine, moreQuestions } from './questions.ts';
import type { RecentTile } from './recent.ts';
import { readRecentTile } from './recent.ts';
import type { RollCover, RollShown } from './rollCall.ts';
import { coverFor, readRollShown, rollColumns } from './rollCall.ts';
import type { BulletinsShape, InboxShape, StacksFit } from './rowFit.ts';
import { fitRow, fitStacks, noteColumns, noteHeights, NOTES_FROM, questionLines } from './rowFit.ts';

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

/** What the Mac's row has to fit in, and what the teacher has done to it. */
interface RowAsked {
  readonly windowHeight: number;
  readonly top: number;
  readonly width: number;
  readonly isStacked: boolean;
  /** When they last looked, as it was kept. '' on a first look. */
  readonly seen: string;
  /** The stack spread open. */
  readonly open: AssessmentId | null;
  readonly isAdding: boolean;
  readonly isOver: boolean;
}

interface InboxShown {
  readonly mode: InboxView;
  readonly view: ToGradeView;
  /** The stack spread open, while it has work to grade. */
  readonly open: AssessmentId | null;
  readonly opened: OpenStackShown | null;
  readonly isLine: boolean;
  /** With cards to size. */
  readonly stacks: StacksFit | null;
  /** How many of the groups, stacks and piles show, in that order. */
  readonly cards: number;
  /** "+ 3 More", '' for none. */
  readonly more: string;
  readonly spokenMore: string;
  /** Question lines shown, and what is under them. */
  readonly lines: number;
  readonly moreQuestions: string;
  readonly chips: readonly WorkTarget[];
  readonly targets: readonly WorkTarget[];
  readonly next: NextTaking | null;
  /** Null on To Grade. */
  readonly roll: RollShown | null;
  readonly rollColumns: number;
  /** Where files let go anywhere on Roll Call go. Null for nowhere. */
  readonly dropOn: AssessmentId | null;
  /** What files held there are told. Null for nothing: they are refused by the pointer alone. */
  readonly cover: RollCover | null;
}

interface MiddleRow {
  readonly height: number | null;
  readonly leftWidth: number;
  readonly sideWidth: number;
  readonly inboxHeight: number;
  readonly bulletinsHeight: number;
  /** Null in a class that takes no work, which has its recent assessments there. */
  readonly inbox: InboxShown | null;
  readonly recent: RecentTile | null;
  readonly questions: readonly AskedLine[];
  readonly bulletins: BulletinsTile;
  readonly bulletinsShape: BulletinsShape;
  readonly notes: NotesFit;
  /** A note's height, and the most a long message makes it. */
  readonly noteHeight: number;
  readonly noteMost: number;
}

const GAP = 12;
const TILE_SIDES = 42;

/** Competencies has a third, or until anything this term carries one, a narrow column. */
function sideOf({ width, isStacked }: RowAsked, isWide: boolean): number {
  if (isStacked) return width;
  return Math.round(isWide ? (width - GAP) / 3 : Math.max(260, Math.min(340, width * 0.22)));
}

const readRoll = (classId: ClassId, mode: InboxView): RollShown | null =>
  mode === 'rollcall' ? readRollShown(classId) : null;

function inboxShown(classId: ClassId, asked: RowAsked, room: Room, view: ToGradeView, fit: TilesFit): InboxShown {
  const mode = readInboxView(classId);
  const open = openNow(view, asked.open);
  const roll = readRoll(classId, mode);
  const dropOn = roll?.now && isTaking(classId, roll.now.id) ? roll.now : null;
  const left = stacksLeftOut(view, fit.stacks, open !== null);
  const lines = linesIn(view, fit.stacks, fit.inboxHeight);
  return {
    mode,
    view,
    open,
    opened: open && readOpenStackShown(classId, open),
    isLine: fit.isLine,
    stacks: fit.stacks,
    cards: fit.stacks ? cardsShown(view, fit.stacks) : 0,
    more: left ? `+ ${left} More` : '',
    spokenMore: `${left} more to grade: open To Grade on Assignments`,
    lines,
    moreQuestions: moreQuestions(view.questions.length, lines),
    chips: readChips(classId),
    targets: readTargets(classId),
    next: readNextTaking(classId),
    roll,
    rollColumns: rollColumns(room.across),
    dropOn: dropOn?.id ?? null,
    cover: roll && coverFor(roll.now, readInbox(classId).taking),
  };
}

/** One whose work is all graded has shut itself, and a quiz opens on its own page. */
export const openNow = (view: ToGradeView, picked: AssessmentId | null): AssessmentId | null =>
  view.stacks.some(({ assessmentId, isQuiz }) => assessmentId === picked && !isQuiz) ? picked : null;

/** When the teacher last looked, as `readToGradeView` has it. */
const seenAt = (kept: string): string => String(Date.parse(kept) || 0);

export function readMiddleRow(classId: ClassId, asked: RowAsked): MiddleRow {
  const sideWidth = sideOf(asked, isSpanCovered(classId));
  const leftWidth = asked.isStacked ? asked.width : asked.width - GAP - sideWidth;
  const room: Room = { ...asked, across: Math.max(1, leftWidth - TILE_SIDES) };
  const hasInbox = takesSentWork(classId);
  const view = readToGradeView(classId, seenAt(asked.seen));
  const bulletins = readBulletinsTile(classId, new Date());
  const shape = bulletinsShape(bulletins, room.across);
  const { isAdding, isOver } = asked;
  const isOpen = openNow(view, asked.open) !== null;
  const fit = fitTiles(room, shape, view, { hasInbox, mode: readInboxView(classId), isOpen, isAdding, isOver });
  const heights = noteHeights(fit.bulletinsHeight);
  return {
    height: fit.height,
    leftWidth,
    sideWidth,
    inboxHeight: fit.inboxHeight,
    bulletinsHeight: fit.bulletinsHeight,
    inbox: hasInbox ? inboxShown(classId, asked, room, view, fit) : null,
    recent: hasInbox ? null : readRecentTile(classId, fit.inboxHeight),
    questions: view.questions.map(question => askedLine(question, classId)),
    bulletins,
    bulletinsShape: shape,
    notes: fitNotes(bulletins, shape, room, fit.bulletinsHeight),
    noteHeight: heights.usual,
    noteMost: heights.most,
  };
}
