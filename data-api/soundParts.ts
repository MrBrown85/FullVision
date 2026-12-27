// The shapes a recording takes, and what is worked out of its parts alone: how long each plays, how loud it is, where it is
// quiet. They touch no data.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { MomentId, RowId, SoundPartId, StudentId } from './ids.ts';
import { toPartId, toStudentId } from './ids.ts';
import './layer.ts';
import { RecordingModel } from '../shared/recording-model.ts';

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

export function rawPart(value: unknown): RawPart {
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

const playedOf = (part: RawPart): number => numberOf(RecordingModel.partMs(part)) ?? 0;

/** The stretches of its file that play. */
const rangesOf = (part: RawPart) =>
  listOf(RecordingModel.segments([part])).map(range => {
    const { from, to } = fieldsOf(range);
    return { from: numberOf(from) ?? 0, to: numberOf(to) ?? 0 };
  });

export function partOf(part: RawPart): RecordingPart {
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

export function linkOf(link: unknown): RecordingLink | null {
  const { url: address, at: sentAt } = fieldsOf(link);
  const [url, time] = [textOf(address), new Date(textOf(sentAt))];
  if (!url) return null;
  if (Number.isNaN(time.getTime())) return { url, sent: '' };
  const day = time.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  const hour = time.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  return { url, sent: `Sent ${day}, ${hour}` };
}

/** Each with a colour of their own, by their place among them. */
export function peopleOf(
  all: readonly { readonly id: string; readonly name: string; readonly initials: string }[],
): readonly RecordingPerson[] {
  return all.map(({ id, name, initials }) => {
    const { solid, soft, text } = fieldsOf(RecordingModel.colour([...all], id, null));
    const colours = { solid: textOf(solid), soft: textOf(soft), text: textOf(text) };
    return { id: toStudentId(id), name, initials: initials || name.charAt(0), ...colours };
  });
}

/** A comment at a moment of the whole recording, or with no words, when a level was picked as it played. */
export interface Moment {
  readonly id: MomentId;
  readonly at: number;
  readonly rowId: RowId | null;
  readonly text: string;
}

export const MOST_MOMENTS = 300;
export const LONGEST_MOMENT = 2000;

/** The comments made on the first sending, as they were. */
export interface EarlierMoments {
  readonly moments: readonly Moment[];
  /** They are in the one sent again already, each where it falls there. */
  readonly areMoved: boolean;
}

/** One speed for every recording, and whether quiet is skipped and quiet voices are lifted. */
export interface ListeningWays {
  readonly speed: number;
  readonly skipsSilence: boolean;
  readonly hasBoost: boolean;
}

export const SPEEDS = [1, 1.5, 2] as const;

/** Quieter than this, out of 100, for this long, is silence. */
const QUIET = 6;
const LONG = 1500;

/** The quiet stretches of a part's file. */
export function silencesOf({ peaks, ms }: RawPart): number[][] {
  const each = peaks.length ? ms / peaks.length : 0;
  const found: number[][] = [];
  let from = -1;
  for (const [i, loud] of [...peaks, Infinity].entries()) {
    if (loud < QUIET && from < 0) from = i;
    if (loud >= QUIET && from >= 0) {
      if ((i - from) * each >= LONG) found.push([Math.round(from * each), Math.round(i * each)]);
      from = -1;
    }
  }
  return found;
}
