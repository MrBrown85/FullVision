// A recording as an app shows it: its card, its comments and what is said over it, and what each press does. The app plays
// the sound (data-api/recordingSound.ts) and says where it is. The web page keeps its own (web/audio/session.ts).
import type { MomentId, SoundPartId, RowId, StudentId } from '../../../data-api/ids.ts';
import type { Cell } from '../../../data-api/marks.ts';
import type { ListeningWays, Moment, Recording } from '../../../data-api/recordings.ts';
import {
  clock,
  keepListeningWays,
  keepSeenParts,
  keepStopped,
  LONGEST_MOMENT,
  MOST_MOMENTS,
  readListeningWays,
  readRecording,
  readSeenParts,
  readStopped,
  saveMoments,
  SPEEDS,
} from '../../../data-api/recordings.ts';
import { readOpened } from './earlier.ts';
import { LABELS } from './labels.ts';
import { isWorthKeeping, JUMP, KEY_LIST, listeningKeyDoes, PREVIEW, speedBy } from './listening.ts';
import {
  isMark,
  lastRow,
  levelMarked,
  momentAdded,
  momentGone,
  momentsKept,
  momentWritten,
  partAt,
  standsNow,
  timeFor,
  timeTyped,
} from './moments.ts';
import type { RecordingCard } from './recording.ts';
import { linkShown, partAdded, recordingCard } from './recording.ts';

const DOOR = { keepSeenParts, readRecording, readSeenParts, readStopped, saveMoments };
type ListenDoor = typeof DOOR;

export interface Session {
  readonly cell: Cell;
  readonly recording: Recording;
  readonly isFirst: boolean;
  readonly card: RecordingCard | null;
  readonly earlier: readonly MomentId[];
  readonly resumed: number;
  moments: readonly Moment[];
  added: ReturnType<typeof partAdded>;
  isDue: boolean;
  /** Moved from the first sending, and not saved here yet. */
  isOwed: boolean;
}

/** The one open. */
let open: Session | null = null;

interface MomentLine {
  readonly id: MomentId;
  readonly at: number;
  /** "5:06". */
  readonly time: string;
  readonly rowId: RowId | null;
  readonly text: string;
  readonly isEarlier: boolean;
  /** Where one made on the first sending falls now: "In Part 2, Redone". '' for any other. */
  readonly place: string;
  /** A level was picked there, and nothing is written. */
  readonly isMark: boolean;
}

interface PartAdded {
  readonly id: SoundPartId;
  readonly words: string;
  readonly play: string;
}

interface LinkCard {
  readonly site: string;
  /** '' for one that isn't a web address. */
  readonly opens: string;
  /** "Sent Dec 3, 2:30 pm · https://…". */
  readonly line: string;
}

interface RowTime {
  readonly rowId: RowId;
  readonly at: number;
  readonly time: string;
}

export interface ListeningShown {
  /** Another recording, or the same one sent again, has another. */
  readonly key: string;
  readonly owner: StudentId;
  readonly isFirst: boolean;
  /** Null for a link. */
  readonly card: RecordingCard | null;
  readonly link: LinkCard | null;
  readonly moments: readonly MomentLine[];
  /** No more fit. */
  readonly isFull: boolean;
  /** The criterion the next comment is most likely on. */
  readonly lastRow: RowId | null;
  /** Each criterion's time, to play from. */
  readonly rowTimes: readonly RowTime[];
  readonly added: PartAdded | null;
  /** Where the teacher left it. 0 for its start. */
  readonly resumed: number;
  readonly longest: number;
}

const keyFor = ({ cell, recording, isFirst }: Session): string => {
  const parts = recording.parts.map(({ id }) => id);
  return JSON.stringify([cell.classId, cell.assessmentId, recording.owner, parts, recording.first?.sentAt, isFirst]);
};

function placeOf({ recording: { first, parts }, isFirst }: Session, at: number): string {
  if (!first || isFirst) return '';
  const place = partAt(parts, at);
  const isSame = standsNow(first.parts, parts)[place] === 'same';
  return `In Part ${place + 1}, ${isSame ? LABELS.sameShort : LABELS.redone}`;
}

function linkOf({ link }: Recording): LinkCard | null {
  if (!link) return null;
  return { ...linkShown(link.url), line: [link.sent, link.url].filter(Boolean).join(' · ') };
}

function shownOf(session: Session): ListeningShown {
  const { recording, isFirst, card, earlier, moments, added, resumed } = session;
  const rows = [...new Set(moments.flatMap(({ rowId }) => rowId ?? []))];
  return {
    key: keyFor(session),
    owner: recording.owner,
    isFirst,
    card,
    link: linkOf(recording),
    moments: moments.map(moment => {
      const isEarlier = earlier.includes(moment.id);
      const { id, at, rowId, text } = moment;
      const place = isEarlier ? placeOf(session, at) : '';
      return { id, at, time: clock(at), rowId, text, isEarlier, place, isMark: isMark(moment) };
    }),
    isFull: moments.length >= MOST_MOMENTS,
    lastRow: lastRow(moments),
    rowTimes: rows.flatMap(rowId => {
      const at = timeFor(moments, rowId);
      return at === null ? [] : [{ rowId, at, time: clock(at) }];
    }),
    added,
    resumed,
    longest: LONGEST_MOMENT,
  };
}

/** The recording a student is graded on, open. The same one stays open, with what is typed in it. Null for none. */
export function listenOpened(cell: Cell, isFirst: boolean, door: ListenDoor = DOOR): ListeningShown | null {
  const recording = door.readRecording(cell.classId, cell.studentId, cell.assessmentId);
  if (!recording) {
    open = null;
    return null;
  }
  const { owner, parts, first } = recording;
  const card = recordingCard(recording, isFirst);
  const [stopped, seen] = [door.readStopped(cell, owner, isFirst), door.readSeenParts(cell, owner)];
  const made: Session = {
    cell,
    recording,
    isFirst,
    card,
    earlier: [],
    resumed: isWorthKeeping(stopped, card?.length ?? 0) ? stopped : 0,
    moments: [],
    added: first ? null : partAdded(parts, seen),
    isDue: false,
    isOwed: false,
  };
  if (open && keyFor(open) === keyFor(made)) return shownOf(open);
  const { moments, earlier, isMoved, savesNow } = readOpened(cell, recording, isFirst);
  open = { ...made, moments, earlier, isDue: savesNow, isOwed: isMoved };
  const ids = parts.map(({ id }) => id);
  if (!seen) door.keepSeenParts(cell, owner, ids);
  return shownOf(open);
}

export const openSession = (): Session | null => open;

/** As it now is. */
export const listeningShown = (): ListeningShown | null => open && shownOf(open);

/** The first sending's comments are only to read. */
function change(does: (moments: readonly Moment[]) => readonly Moment[]): void {
  if (!open || open.isFirst) return;
  const next = does(open.moments);
  // One too many would have the whole list refused: a level picked as it plays leaves no mark then.
  if (next.length > Math.max(MOST_MOMENTS, open.moments.length)) return;
  open.moments = next;
  open.isDue = true;
}

export interface NewMoment {
  readonly id: MomentId;
  readonly at: number;
  readonly rowId: RowId | null;
  readonly text: string;
}

export const momentMade = (moment: NewMoment): void => change(moments => momentAdded(moments, moment));
export const momentTyped = (id: MomentId, text: string): void => change(moments => momentWritten(moments, id, text));
export const momentRemoved = (id: MomentId): void => change(moments => momentGone(moments, id));

/** Its box is left: with no words and no criterion it goes. */
export function momentLeft(id: MomentId): void {
  const own = open?.moments.filter(moment => moment.id === id) ?? [];
  if (own.length && !momentsKept(own).length) change(moments => momentGone(moments, id));
}

/** A level was picked on this criterion as it played. */
export const levelHeard = (rowId: RowId, at: number, newId: MomentId): void =>
  change(moments => levelMarked(moments, rowId, at, newId));

/** A level was picked: grading has begun, so the comments moved from the first sending are to be saved too. */
export function recordingGraded(): void {
  if (open?.isOwed) open.isDue = true;
  if (open) open.isOwed = false;
}

/** Saves what has changed. One that was refused goes again with the next. */
export async function momentsSaved(door: ListenDoor = DOOR): Promise<void> {
  const session = open;
  if (!session?.isDue) return;
  session.isDue = false;
  const { cell, recording, moments } = session;
  if (!(await door.saveMoments(cell, recording.owner, momentsKept(moments)))) session.isDue = true;
}

/** Where the teacher stopped, for the next time. */
export function listenStopped(at: number): void {
  if (!open?.card) return;
  const { cell, recording, isFirst, card } = open;
  keepStopped(cell, recording.owner, isFirst, isWorthKeeping(at, card.length) ? at : 0);
}

/** A part added since was played from its banner, which goes for good. */
export function addedPlayed(door: ListenDoor = DOOR): void {
  if (!open?.added) return;
  const { cell, recording, added } = open;
  const seen = door.readSeenParts(cell, recording.owner) ?? [];
  door.keepSeenParts(cell, recording.owner, [...seen, added.id]);
  open.added = null;
}

interface SpeedButton {
  readonly speed: number;
  /** "1.5×". */
  readonly name: string;
}

interface ListeningBar extends ListeningWays {
  readonly speeds: readonly SpeedButton[];
  /** What plays round a pin rested on, before and after it, and how long the pointer rests first. */
  readonly before: number;
  readonly after: number;
  readonly rest: number;
  readonly jump: number;
}

export const readListeningBar = (): ListeningBar => ({
  ...readListeningWays(),
  speeds: SPEEDS.map(speed => ({ speed, name: `${speed}×` })),
  ...PREVIEW,
  jump: JUMP,
});

export const listeningSet = (ways: ListeningWays): void => keepListeningWays(ways);

/** `way`: 1 for faster, -1 for slower. */
export const speedStepped = (isFaster: boolean): void => {
  const ways = readListeningWays();
  keepListeningWays({ ...ways, speed: speedBy(ways.speed, isFaster ? 1 : -1) });
};

interface HeardKey {
  readonly does: 'nothing' | 'play' | 'back' | 'forward' | 'comment' | 'loop' | 'slower' | 'faster' | 'keys' | 'part';
  /** With part: which, from 1. */
  readonly part: number;
}

/** What a key does with the recording, before `graderKeyDoes`. `code`: "Digit3" for the 3 over the letters. */
export function heardKey(key: string, code: string, hasShift: boolean, hasOther: boolean, isTyping: boolean): HeardKey {
  const does = listeningKeyDoes({ key, code }, { hasShift, hasOther }, { isTyping, isOnButton: false });
  if (does && typeof does === 'object') return { does: 'part', part: does.part };
  return { does: does ?? 'nothing', part: 0 };
}

interface KeyLine {
  readonly keys: readonly string[];
  readonly does: string;
}

/** Behind ?. */
export const readKeyList = (): readonly KeyLine[] => KEY_LIST;

/** A time typed for a comment on a link. -1 for one that can't be read. */
export const readTime = (typed: string): number => timeTyped(typed) ?? -1;

/** "5:06". */
export const clockOf = (at: number): string => clock(at);
