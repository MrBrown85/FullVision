// A recording a student or a group sent, in parts, or a link sent in place of one. The sound is the player's
// (recordingPlayer.ts), and the words are transcripts.ts's.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import type { Fields } from './check.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, MomentId, SoundPartId, RowId, StudentId } from './ids.ts';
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
import { RecordingModel } from '../shared/recording-model.ts';
import { RecordingOver } from '../shared/recording-over.ts';
import type { Cell } from './marks.ts';

export interface RecordingPart {
  readonly id: SoundPartId;
  /** '' for one its students didn't name. */
  readonly name: string;
  /** How long it plays: what they cut out is not in it. In milliseconds, as every time here is. */
  readonly length: number;
  /** Who speaks in it, or who recorded it. */
  readonly speakers: readonly StudentId[];
  /** How loud it is, from 0 to 100, at even steps. */
  readonly loudness: readonly number[];
}

/** One of those it is by, with a colour of their own. */
export interface RecordingPerson {
  readonly id: StudentId;
  readonly name: string;
  readonly initials: string;
  readonly solid: string;
  readonly soft: string;
  /** For words on `soft`. */
  readonly text: string;
}

export interface RecordingLink {
  readonly url: string;
  /** "Sent Dec 3, 2:30 pm". '' when it isn't known. */
  readonly sent: string;
}

/** The first time it was sent, while it is in again. */
export interface FirstSending {
  readonly parts: readonly RecordingPart[];
  /** "Dec 1", and when it was sent again. */
  readonly day: string;
  readonly againDay: string;
  /** Changes with each time it is sent. */
  readonly sentAt: string;
}

export interface Recording {
  /** Whose hand-in it is: a group's is one member's. */
  readonly owner: StudentId;
  readonly parts: readonly RecordingPart[];
  readonly people: readonly RecordingPerson[];
  /** In place of a recording, with no parts. */
  readonly link: RecordingLink | null;
  /** "6:40", or past the piece's limit "6:40 (1:40 over)". */
  readonly length: string;
  /** "Dec 3". */
  readonly day: string;
  readonly first: FirstSending | null;
}

/** "8:57", or "1:02:10". */
export const clock = (time: number): string => textOf(RecordingModel.fmt(time));

/** A part as it is kept, for the player too. */
export interface RawPart {
  readonly id: string;
  readonly name: string;
  readonly by: string;
  readonly speakers: string[];
  /** Its file's whole length, and what of it plays. */
  readonly ms: number;
  readonly keep: number[][];
  readonly peaks: number[];
  readonly mime: string;
  readonly at: string;
  readonly state: 'ready';
  /** Demo Mode's sound. */
  readonly sample: number;
  readonly url: string;
  /** Where a signed-in class's file is. */
  readonly path: string;
}

function rawPart(value: unknown): RawPart {
  const { id, name, by, speakers, ms, keep, peaks, mime, at, sample, url, path } = fieldsOf(value);
  const length = numberOf(ms) ?? 0;
  const ranges = listOf(keep).map(range => listOf(range).map(end => numberOf(end) ?? 0));
  return {
    id: textOf(id),
    name: textOf(name),
    by: textOf(by),
    speakers: listOf(speakers).map(textOf),
    ms: length,
    keep: ranges.length ? ranges : [[0, length]],
    peaks: listOf(peaks).map(peak => numberOf(peak) ?? 0),
    mime: textOf(mime),
    at: textOf(at),
    state: 'ready',
    sample: numberOf(sample) ?? 0,
    url: textOf(url),
    path: textOf(path),
  };
}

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

const playedOf = (part: RawPart): number => numberOf(RecordingModel.partMs(part)) ?? 0;

/** The stretches of its file that play. */
const rangesOf = (part: RawPart) =>
  listOf(RecordingModel.segments([part])).map(range => {
    const { from, to } = fieldsOf(range);
    return { from: numberOf(from) ?? 0, to: numberOf(to) ?? 0 };
  });

function partOf(part: RawPart): RecordingPart {
  const speakers = part.speakers.length ? part.speakers : [part.by];
  return {
    id: toPartId(part.id),
    name: part.name.trim(),
    length: playedOf(part),
    speakers: speakers.filter(Boolean).map(toStudentId),
    loudness: loudnessOf(part),
  };
}

/** Of what plays: the stretches cut out are left out. */
function loudnessOf(part: RawPart): readonly number[] {
  const { peaks, ms } = part;
  if (!peaks.length || !ms) return [];
  const at = (time: number) => (time / ms) * peaks.length;
  return rangesOf(part).flatMap(({ from, to }) => peaks.slice(Math.floor(at(from)), Math.ceil(at(to))));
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

function linkOf(link: unknown): RecordingLink | null {
  const { url: address, at: sentAt } = fieldsOf(link);
  const [url, time] = [textOf(address), new Date(textOf(sentAt))];
  if (!url) return null;
  if (Number.isNaN(time.getTime())) return { url, sent: '' };
  const day = time.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  const hour = time.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  return { url, sent: `Sent ${day}, ${hour}` };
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
      people: people.map(({ id, name, initials }) => {
        const { solid, soft, text } = fieldsOf(RecordingModel.colour(people, id, null));
        const colours = { solid: textOf(solid), soft: textOf(soft), text: textOf(text) };
        return { id: toStudentId(id), name, initials: initials || name.charAt(0), ...colours };
      }),
      link: parts.length ? null : linkOf(fields['link']),
      length: textOf(RecordingOver.length(classId, assessmentId, { ...fields, parts, members: people })),
      day: sent && dayOf(classId, sent),
      first: parts.length ? firstOf(cell, raw) : null,
    };
  },
);

/* ── Comments at a moment ─────────────────────────────────────── */

/** A comment at a moment of the whole recording, or with no words, when a level was picked as it played. */
export interface Moment {
  readonly id: MomentId;
  readonly at: number;
  readonly rowId: RowId | null;
  readonly text: string;
}

export const MOST_MOMENTS = 300;
export const LONGEST_MOMENT = 2000;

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

/** One speed for every recording, and whether quiet is skipped and quiet voices are lifted. */
export interface ListeningWays {
  readonly speed: number;
  readonly skipsSilence: boolean;
  readonly hasBoost: boolean;
}

const stored = (key: string): Fields => {
  try {
    return fieldsOf(JSON.parse(textOf(getViewPref(key)) || 'null'));
  } catch {
    return {};
  }
};

export const SPEEDS = [1, 1.5, 2] as const;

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

/** The comments made on the first sending, as they were. */
export interface EarlierMoments {
  readonly moments: readonly Moment[];
  /** They are in the one sent again already, each where it falls there. */
  readonly areMoved: boolean;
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
