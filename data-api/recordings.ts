// A recording a student or a group sent, in parts, or a link sent in place of one. The sound is the player's
// (recordingPlayer.ts), and the words are transcripts.ts's.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, handBack, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, SoundPartId, StudentId } from './ids.ts';
import { toMomentId, toPartId, toRowId, toStudentId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _safeLSSet } from '../shared/data-local-copies.ts';
import { RecordingDataLive } from '../shared/data-recordings-live.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { getSubmissionVersions } from '../shared/data-revisions.ts';
import { getStudentWorkGroup } from '../shared/data-student-work.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { courseDayOf } from '../shared/data.ts';
import { RecordingOver } from '../shared/recording-over.ts';
import type { Cell } from './marks.ts';
import type { EarlierMoments, FirstSending, ListeningWays, Moment, RawPart, Recording } from './soundParts.ts';
import { linkOf, partOf, peopleOf, rawPart, SPEEDS } from './soundParts.ts';

export type {
  EarlierMoments,
  FirstSending,
  ListeningWays,
  Moment,
  RawPart,
  Recording,
  RecordingPart,
  RecordingPerson,
} from './soundParts.ts';
export { clock, LONGEST_MOMENT, MOST_MOMENTS, SPEEDS } from './soundParts.ts';

interface Raw {
  /** Whose hand-in it is. */
  readonly owner: StudentId;
  readonly parts: readonly RawPart[];
  readonly fields: Fields;
}

/** The recording a student is graded on: their own, or a group's, which is kept under one of them. */
export function rawRecording({ classId, studentId, assessmentId }: Cell): Raw | null {
  const group = fieldsOf(getStudentWorkGroup(classId, studentId, assessmentId));
  for (const owner of [studentId, ...listOf(group['members']).map(toStudentId)]) {
    const found: unknown = RecordingData.of(classId, assessmentId, owner);
    const fields = fieldsOf(found);
    const parts = listOf(fields['parts']).map(rawPart);
    const isSent = oneOf(fields['status'], ['sent', 'returned', 'revise']) !== null;
    if (isSent && (parts.length > 0 || fields['link'])) return { owner, parts, fields };
  }
  return null;
}

const dayOf = (classId: ClassId, at: string): string => {
  const day = at && textOf(courseDayOf(classId, at));
  return day && textOf(formatShortDate(day));
};

const sentAt = (version: Fields | undefined): string => textOf(version?.['sent_at'] || version?.['created_at']);

/** The parts sent the first time. Null when it came once, or came again as it was. */
export function rawFirst(
  { classId, assessmentId }: Cell,
  { owner, parts: now, fields }: Raw,
): readonly RawPart[] | null {
  const versions = listOf(getSubmissionVersions(classId, owner, assessmentId)).map(fieldsOf);
  if (versions.length < 2) return null;
  const by = sentAt(versions[0]);
  const first = listOf(fieldsOf(fields['first'])['parts']).map(rawPart);
  const parts = first.length ? first : now.filter(({ at }) => !at || !by || at <= by);
  return parts.length && now.some(({ id }) => !parts.some(part => part.id === id)) ? parts : null;
}

function firstOf(cell: Cell, raw: Raw): FirstSending | null {
  const parts = rawFirst(cell, raw);
  if (!parts) return null;
  const versions = listOf(getSubmissionVersions(cell.classId, raw.owner, cell.assessmentId)).map(fieldsOf);
  const again = sentAt(versions.at(-1));
  return {
    parts: parts.map(partOf),
    day: dayOf(cell.classId, sentAt(versions[0])),
    againDay: dayOf(cell.classId, again),
    sentAt: again,
  };
}

/** Null when there is none. */
export const readRecording = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): Recording | null => {
    const cell = { classId, studentId, assessmentId };
    const raw = rawRecording(cell);
    if (!raw) return null;
    const { owner, parts, fields } = raw;
    const people = listOf(fields['members']).map(member => {
      const { id, name, initials } = fieldsOf(member);
      return { id: textOf(id), name: textOf(name), initials: textOf(initials) };
    });
    const sent = textOf(fields['sentAt']);
    return {
      owner,
      parts: parts.map(partOf),
      people: peopleOf(people),
      link: parts.length ? null : linkOf(fields['link']),
      length: textOf(RecordingOver.length(classId, assessmentId, handBack({ ...fields, parts, members: people }))),
      day: sent && dayOf(classId, sent),
      first: parts.length ? firstOf(cell, raw) : null,
    };
  },
);

/** The first try's own, to look back at while a second is in. Only the live data layer keeps one that wasn't sent again as a
    recording. */
export function readFirstRecording(
  classId: ClassId,
  studentId: StudentId,
  assessmentId: AssessmentId,
): Recording | null {
  const recording = readRecording(classId, studentId, assessmentId);
  return recording?.first ? recording : null;
}

/* ── Comments at a moment ─────────────────────────────────────── */

const momentOf = (stored: unknown): Moment => {
  const { id, at, crit, text } = fieldsOf(stored);
  return { id: toMomentId(id), at: numberOf(at) ?? 0, rowId: crit ? toRowId(crit) : null, text: textOf(text) };
};

export const readMoments = (classId: ClassId, owner: StudentId, assessmentId: AssessmentId): readonly Moment[] =>
  listOf(RecordingData.comments(classId, assessmentId, owner)).map(momentOf);

/** Saves them all. Answers whether they were taken: one that only didn't reach the server is held and sent again, and the
    sync dot says so. */
export async function saveMoments(cell: Cell, owner: StudentId, moments: readonly Moment[]): Promise<boolean> {
  const { classId, assessmentId } = cell;
  if (!may(classId, 'edit')) return false;
  const list = moments.map(({ id, at, rowId, text }) => ({ id, at, crit: rowId, text }));
  const again = inDemoMode() ? null : RecordingDataLive.firstComments(classId, assessmentId, owner);
  if (again) savedHere.add(again.id);
  const isTaken = await RecordingData.saveComments(classId, assessmentId, owner, list).then(
    () => true,
    () => false,
  );
  noteChoice();
  return isTaken;
}

/* ── Kept on this device, as today's Grader does ──────────────── */

const stored = (key: string): Fields => {
  try {
    return fieldsOf(JSON.parse(textOf(getViewPref(key)) || 'null'));
  } catch {
    return {};
  }
};

export const readListeningWays = kept((): ListeningWays => {
  const { rate, skip, boost } = stored('fv-rec-prefs');
  return { speed: SPEEDS.find(each => each === rate) ?? 1, skipsSilence: skip === true, hasBoost: boost === true };
});

export function keepListeningWays({ speed, skipsSilence, hasBoost }: ListeningWays): void {
  _safeLSSet('fv-rec-prefs', JSON.stringify({ rate: speed, skip: skipsSilence, boost: hasBoost }));
  noteChoice();
}

const keyOf = ({ classId, assessmentId }: Cell, owner: StudentId): string => [classId, assessmentId, owner].join('|');

/** Where the teacher stopped. 0 for its start. */
export const readStopped = (cell: Cell, owner: StudentId, isFirst: boolean): number =>
  Number(getViewPref(`fv-rec-at-${keyOf(cell, owner)}${isFirst ? '|first' : ''}`)) || 0;

export function keepStopped(cell: Cell, owner: StudentId, isFirst: boolean, at: number): void {
  _safeLSSet(`fv-rec-at-${keyOf(cell, owner)}${isFirst ? '|first' : ''}`, String(Math.round(at)));
}

/** The parts there were when it was first opened, and any played from the banner since. Null before it is opened. */
export function readSeenParts(cell: Cell, owner: StudentId): readonly SoundPartId[] | null {
  try {
    const seen: unknown = JSON.parse(textOf(getViewPref(`fv-rec-seen-${keyOf(cell, owner)}`)) || 'null');
    return Array.isArray(seen) ? seen.map(toPartId) : null;
  } catch {
    return null;
  }
}

export function keepSeenParts(cell: Cell, owner: StudentId, parts: readonly SoundPartId[]): void {
  _safeLSSet(`fv-rec-seen-${keyOf(cell, owner)}`, JSON.stringify(parts));
}

/** The recordings whose comments were saved since the page loaded: the server says so of the rest. */
const savedHere = new Set<string>();

/** `sentAt`: when it was sent again. Signed in, the server has both sendings' comments. Demo Mode has one list, so what it
    was is kept on this device as they are moved. */
export function readEarlier(cell: Cell, owner: StudentId, sentAt: string): EarlierMoments {
  const { classId, assessmentId } = cell;
  const now = readMoments(classId, owner, assessmentId);
  if (!inDemoMode()) {
    const first = RecordingDataLive.firstComments(classId, assessmentId, owner);
    return {
      moments: (first?.comments ?? now).map(momentOf),
      areMoved: !first || first.areSaved || now.length > 0 || savedHere.has(first.id),
    };
  }
  const { nowAt, original } = stored(`fv-rec-earlier-${keyOf(cell, owner)}`);
  return nowAt === sentAt
    ? { moments: listOf(original).map(momentOf), areMoved: true }
    : { moments: now, areMoved: false };
}

/** Answers whether they are to be saved where they fall now at once. Signed in they wait for the teacher's first change or
    level: once a new recording has a comment, its student can't take it back. */
export function keepEarlier(cell: Cell, owner: StudentId, nowAt: string, moments: readonly Moment[]): boolean {
  if (!inDemoMode()) return false;
  const original = moments.map(({ id, at, rowId, text }) => ({ id, at, crit: rowId, text }));
  const ids = moments.map(({ id }) => id);
  _safeLSSet(`fv-rec-earlier-${keyOf(cell, owner)}`, JSON.stringify({ nowAt, original, ids }));
  return moments.length > 0;
}

/** By assessment, for work that takes a recording: how many minutes of listening are still to grade. */
export const readListening = kept((classId: ClassId): Readonly<Record<string, number>> =>
  Object.fromEntries(
    listOf(getAssessments(classId))
      .map(row => textOf(fieldsOf(row)['id']))
      .filter(id => RecordingData.settings(classId, id).takesRecording)
      .map(id => [id, Math.round(numberOf(RecordingData.minutes(classId, id)) ?? 0)]),
  ),
);
