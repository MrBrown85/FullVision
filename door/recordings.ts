// A recording a student or a group sent, in parts, or a link sent in place of one, and the comments at its moments. The sound
// is the player's (recordingPlayer.ts), and the words are transcripts.ts's.
import type { Cell } from '../data-api/marks.ts';
import type {
  EarlierMoments,
  FirstSending,
  ListeningWays,
  Moment,
  RawPart,
  Recording,
} from '../data-api/soundParts.ts';
import { linkOf, partOf, peopleOf, SPEEDS } from '../data-api/soundParts.ts';
import { fieldsOf, textOf } from '../data-api/check.ts';
import { displayName, formatShortDate } from '../shared/data-utilities.ts';
import { RecordingModel } from '../shared/recording-model.ts';
import { RecordingOver } from '../shared/recording-over.ts';
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { dayOfMoment } from './classClock.ts';
import { keepHere, readHere } from './device.ts';
import type { AssessmentId, ClassId, SoundPartId, StudentId } from './ids.ts';
import { toPartId } from './ids.ts';
import { isBegunOn, keepMoments, momentsOn } from './moments.ts';
import { layer } from './parts.ts';
import type { Raw } from './recorded.ts';
import { firstSent, partsIn, rawFirst, rawRecording } from './recorded.ts';
import type { Handin } from './sentWork.ts';
import { sendersOf, sentOf } from './sentWork.ts';
import { markOn } from './separate.ts';

export type {
  EarlierMoments,
  FirstSending,
  ListeningWays,
  Moment,
  RawPart,
  Recording,
  RecordingPart,
  RecordingPerson,
} from '../data-api/soundParts.ts';
export { clock, LONGEST_MOMENT, MOST_MOMENTS, SPEEDS } from '../data-api/soundParts.ts';

const dayOf = (classId: ClassId, at: string | null): string => {
  const day = at && dayOfMoment(classId, at);
  return day ? formatShortDate(day) : '';
};

/** The student's group on the piece, and whoever recorded or speaks in a part. */
function membersOf(cell: Cell, { owner, parts }: Raw) {
  const spoke = parts.flatMap(({ by, speakers }) => [by, ...speakers]);
  const ids: readonly string[] = [...new Set([owner, ...sendersOf(cell), ...spoke])].filter(Boolean);
  const students = layer().students.list(cell.classId);
  return ids.map(id => {
    const student = students.find(each => each.id === id);
    const name = student ? displayName(student) : 'A Student';
    const [first = '', ...rest] = name.trim().split(/\s+/);
    return { id, name, initials: (first.charAt(0) + (rest.at(-1) ?? '').charAt(0)).toUpperCase() };
  });
}

/** "6:40", or past the piece's limit "6:40 (1:40 over)". One for each student doesn't hold for a group's. */
function lengthOf({ classId, assessmentId }: Cell, parts: readonly RawPart[], isGroups: boolean): string {
  const work = layer().work.read(classId, assessmentId);
  const minutes = work?.recordingPer === 'each' && isGroups ? null : work?.recordingMinutes;
  const long = parts.reduce((sum, part) => sum + partOf(part).length, 0);
  return textOf(RecordingOver.words(long, minutes ? minutes * 60_000 : null));
}

function firstOf(cell: Cell, raw: Raw): FirstSending | null {
  const parts = rawFirst(cell, raw);
  if (!parts) return null;
  const { classId } = cell;
  return {
    parts: parts.map(partOf),
    day: dayOf(classId, firstSent(cell, raw)?.at ?? null),
    againDay: dayOf(classId, raw.sent.at),
    sentAt: raw.sent.at ?? '',
  };
}

function recordingOf(cell: Cell, raw: Raw, isFirst: boolean): Omit<Recording, 'first'> {
  const { owner, parts, sent } = raw;
  const members = membersOf(cell, raw);
  return {
    owner,
    parts: parts.map(partOf),
    people: peopleOf(members),
    link: linkOf(sent.link ?? sentOf(cell, isFirst).find(({ link }) => link)?.link),
    length: lengthOf(cell, parts, members.length > 1),
    day: dayOf(cell.classId, sent.at),
  };
}

/** Null when there is none. */
export const readRecording = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Recording | null => {
    const cell = { classId, studentId, assessmentId };
    const raw = rawRecording(cell);
    return raw && { ...recordingOf(cell, raw, false), first: raw.parts.length ? firstOf(cell, raw) : null };
  },
);

/** The first try's own, to look back at while a second is in. Null when it had none. */
export const readFirstRecording = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Recording | null => {
    const cell = { classId, studentId, assessmentId };
    const raw = rawRecording(cell, true);
    const again = readRecording(classId, studentId, assessmentId)?.first ?? null;
    return raw && { ...recordingOf(cell, raw, true), first: again };
  },
);

/* ── Comments at a moment ─────────────────────────────────────── */

const ownRaw = (classId: ClassId, owner: StudentId, assessmentId: AssessmentId): Raw | null =>
  rawRecording({ classId, studentId: owner, assessmentId });

const firstFor = (classId: ClassId, assessmentId: AssessmentId, raw: Raw): Handin | null =>
  firstSent({ classId, studentId: raw.owner, assessmentId }, raw);

export function readMoments(classId: ClassId, owner: StudentId, assessmentId: AssessmentId): readonly Moment[] {
  const raw = ownRaw(classId, owner, assessmentId);
  return raw ? momentsOn(classId, raw.sent, firstFor(classId, assessmentId, raw)) : [];
}

/** Saves them all. Answers whether they were taken: kept on this device, and sent in their turn. */
export function saveMoments(cell: Cell, owner: StudentId, moments: readonly Moment[]): Promise<boolean> {
  const { classId, assessmentId } = cell;
  const raw = may(classId, 'edit') ? ownRaw(classId, owner, assessmentId) : null;
  if (raw) keepMoments(classId, raw.sent, firstFor(classId, assessmentId, raw), moments);
  return Promise.resolve(raw !== null);
}

/** Each sending has its own comments. `sentAt`: when it was sent again. */
export function readEarlier({ classId, assessmentId }: Cell, owner: StudentId, _sentAt: string): EarlierMoments {
  const cell = { classId, studentId: owner, assessmentId };
  const [raw, first] = [rawRecording(cell), rawRecording(cell, true)];
  if (!first) return { moments: readMoments(classId, owner, assessmentId), areMoved: true };
  return { moments: momentsOn(classId, first.sent, null), areMoved: !raw || isBegunOn(classId, raw.sent) };
}

/** Never at once: they wait for the teacher's first change or level. Once a new recording has a comment, its student can't
    take it back. */
export const keepEarlier = (_cell: Cell, _owner: StudentId, _sentAt: string, _moments: readonly Moment[]): boolean =>
  false;

/* ── Kept on this device ──────────────────────────────────────── */

const storedAt = (key: string): unknown => {
  try {
    return JSON.parse(readHere(key) ?? 'null');
  } catch {
    return null;
  }
};

export const readListeningWays = kept((): ListeningWays => {
  const { rate, skip, boost } = fieldsOf(storedAt('fv-rec-prefs'));
  return { speed: SPEEDS.find(each => each === rate) ?? 1, skipsSilence: skip === true, hasBoost: boost === true };
});

export function keepListeningWays({ speed, skipsSilence, hasBoost }: ListeningWays): void {
  keepHere('fv-rec-prefs', JSON.stringify({ rate: speed, skip: skipsSilence, boost: hasBoost }));
  noteChoice();
}

const keyOf = ({ classId, assessmentId }: Cell, owner: StudentId): string => [classId, assessmentId, owner].join('|');
const stopKey = (cell: Cell, owner: StudentId, isFirst: boolean): string =>
  `fv-rec-at-${keyOf(cell, owner)}${isFirst ? '|first' : ''}`;

/** Where the teacher stopped. 0 for its start. */
export const readStopped = (cell: Cell, owner: StudentId, isFirst: boolean): number =>
  Number(readHere(stopKey(cell, owner, isFirst))) || 0;

export const keepStopped = (cell: Cell, owner: StudentId, isFirst: boolean, at: number): void =>
  keepHere(stopKey(cell, owner, isFirst), String(Math.round(at)));

/** The parts there were when it was first opened, and any played from the banner since. Null before it is opened. */
export function readSeenParts(cell: Cell, owner: StudentId): readonly SoundPartId[] | null {
  const seen = storedAt(`fv-rec-seen-${keyOf(cell, owner)}`);
  return Array.isArray(seen) ? seen.map(toPartId) : null;
}

export const keepSeenParts = (cell: Cell, owner: StudentId, parts: readonly SoundPartId[]): void =>
  keepHere(`fv-rec-seen-${keyOf(cell, owner)}`, JSON.stringify(parts));

/* ── How long there is to listen ──────────────────────────────── */

/** Whether the grade went back after this was sent. */
function isGraded(classId: ClassId, { student, work, at }: Handin): boolean {
  const back = student && work && markOn({ classId, studentId: student, assessmentId: work }).returned.returnedAt;
  return Boolean(back && at && back >= at);
}

/** By assessment, for work that takes a recording: how many minutes of listening are still to grade. */
export const readListening = kept((classId: ClassId): Readonly<Record<string, number>> => {
  const { work, students } = layer();
  const ids = students.list(classId).map(({ id }) => id);
  return Object.fromEntries(
    work
      .list(classId)
      .filter(({ takes }) => takes.includes('recording') || takes.includes('link'))
      .map(({ id }) => {
        const sent = ids.flatMap(studentId => sentOf({ classId, studentId, assessmentId: id, isOwn: true }));
        const toHear = sent.filter(each => each.recording && !isGraded(classId, each));
        const all = toHear.map(each => ({ status: 'sent', parts: partsIn(each) }));
        return [id, Math.round(RecordingModel.minutesToGrade(all))];
      }),
  );
});
