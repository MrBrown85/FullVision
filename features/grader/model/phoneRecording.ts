// A recording on the iPhone's grader card: its parts, its waveform, and the comments at a moment of it. Each comment is
// saved as its box closes, on top of the others as they are by then.
import { readCompetencyRows } from '../../../data-api/byCompetency.ts';
import { fieldsOf, listOf, numberOf, textOf } from '../../../data-api/check.ts';
import type { MomentId, RowId, SoundPartId } from '../../../data-api/ids.ts';
import { toPartId } from '../../../data-api/ids.ts';
import { readMarking } from '../../../data-api/marking.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { readSound } from '../../../data-api/recordingSound.ts';
import type { Moment, Recording, RecordingPart } from '../../../data-api/recordings.ts';
import { clock, MOST_MOMENTS, readRecording, saveMoments } from '../../../data-api/recordings.ts';
import { readOpened } from './earlier.ts';
import { isMark, lengthOf, momentAdded, momentGone, momentsKept, partAt, startOf } from './moments.ts';
import { barsOf, linkShown } from './recording.ts';

interface PhoneSoundPart {
  readonly id: SoundPartId;
  /** "2 · Interview", or "Part 2". */
  readonly title: string;
  /** "Jordan · 4:05". */
  readonly line: string;
  /** Where it starts in the whole recording, in milliseconds. */
  readonly at: number;
}

/** A stretch of a part's file that plays. A part can keep more than one. */
interface PhoneStretch {
  readonly partId: SoundPartId;
  readonly from: number;
  readonly to: number;
}

/** A criterion or a competency that a comment can be about. */
interface PhoneAbout {
  readonly rowId: RowId;
  readonly name: string;
}

interface PhoneMoment {
  readonly id: MomentId;
  readonly at: number;
  /** "5:06". */
  readonly time: string;
  readonly rowId: RowId | null;
  readonly text: string;
}

interface PhoneSoundLink {
  readonly site: string;
  /** '' for one that isn't a web address. */
  readonly opens: string;
}

interface PhoneRecording {
  readonly length: number;
  readonly total: string;
  readonly parts: readonly PhoneSoundPart[];
  readonly stretches: readonly PhoneStretch[];
  /** Out of 100. */
  readonly bars: readonly number[];
  readonly about: readonly PhoneAbout[];
  readonly moments: readonly PhoneMoment[];
  /** No more fit. */
  readonly isFull: boolean;
  /** A link sent in place of a recording. Null with a recording in too: the phone shows one or the other. */
  readonly link: PhoneSoundLink | null;
}

const BARS = 60;
/** A comment hears this long again, up to its moment. */
const HEARD = 5000;

const firstWord = (name: string): string => name.trim().split(/\s+/)[0] ?? '';
const joined = (words: readonly string[]): string => words.filter(Boolean).join(' · ');

const whoIn = ({ people }: Recording, { speakers }: RecordingPart): string =>
  speakers
    .map(id => firstWord(people.find(person => person.id === id)?.name ?? ''))
    .filter(Boolean)
    .join(' and ');

const stretchesOf = (cell: Cell): readonly PhoneStretch[] => {
  const sound = readSound(cell, false);
  return listOf(sound && fieldsOf(JSON.parse(sound))['segments']).map(row => {
    const { part, from, to } = fieldsOf(row);
    return { partId: toPartId(textOf(fieldsOf(part)['id'])), from: numberOf(from) ?? 0, to: numberOf(to) ?? 0 };
  });
};

const aboutOf = ({ classId, assessmentId }: Cell): readonly PhoneAbout[] =>
  (readMarking(classId, assessmentId)?.rows ?? readCompetencyRows(classId, assessmentId)).map(({ id, name }) => ({
    rowId: id,
    name,
  }));

/** The comments as they are now. Those made on a first sending go to where they fall in the one sent again. */
function momentsOf(cell: Cell, recording: Recording): readonly Moment[] {
  const { moments, savesNow } = readOpened(cell, recording, false);
  // One that didn't reach the server is held, and sent again.
  if (savesNow) saveMoments(cell, recording.owner, moments).then(undefined, () => undefined);
  return moments;
}

const read = ({ classId, studentId, assessmentId }: Cell): Recording | null =>
  readRecording(classId, studentId, assessmentId);

/** Null for none. */
export function readPhoneRecording(cell: Cell): PhoneRecording | null {
  const recording = read(cell);
  if (!recording) return null;
  const { parts, people, link } = recording;
  const moments = momentsOf(cell, recording);
  return {
    length: lengthOf(parts),
    total: recording.length,
    parts: parts.map((part, i) => ({
      id: part.id,
      title: part.name ? `${i + 1} · ${part.name}` : `Part ${i + 1}`,
      line: joined([whoIn(recording, part), clock(part.length)]),
      at: startOf(parts, i),
    })),
    stretches: stretchesOf(cell),
    bars: barsOf(parts, people, BARS).map(({ height }) => height),
    about: aboutOf(cell),
    moments: moments
      .filter(moment => !isMark(moment))
      .map(({ id, at, rowId, text }) => ({ id, at, time: clock(at), rowId, text })),
    isFull: moments.length >= MOST_MOMENTS,
    link: link && !parts.length ? linkShown(link.url) : null,
  };
}

interface PhoneMomentAt {
  readonly at: number;
  readonly time: string;
  /** What Hear Again plays, and "5:01 to 5:06". */
  readonly from: number;
  readonly to: number;
  readonly heard: string;
  /** "Part 2 · Interview · Jordan". */
  readonly place: string;
}

/** A moment, kept inside the recording. */
export function readPhoneMoment(cell: Cell, at: number): PhoneMomentAt | null {
  const recording = read(cell);
  if (!recording) return null;
  const { parts } = recording;
  const now = Math.max(0, Math.min(lengthOf(parts), Math.round(at)));
  const from = Math.max(0, now - HEARD);
  const nth = partAt(parts, now);
  const part = parts[nth];
  return {
    at: now,
    time: clock(now),
    from,
    to: now,
    heard: `${clock(from)} to ${clock(now)}`,
    place: part ? joined([`Part ${nth + 1}`, part.name, whoIn(recording, part)]) : '',
  };
}

/** A comment as its box is left. */
interface PhoneMomentTyped {
  /** Null for a new one. */
  readonly id: MomentId | null;
  readonly at: number;
  readonly rowId: RowId | null;
  readonly text: string;
}

/** Saved. Emptied, it is taken off. False when it can't be kept. */
export async function phoneMomentLeft(cell: Cell, typed: PhoneMomentTyped, newId: MomentId): Promise<boolean> {
  const recording = read(cell);
  if (!recording) return false;
  const { id, at, rowId } = typed;
  const text = typed.text.trim();
  const now = momentsOf(cell, recording);
  const others = id ? momentGone(now, id) : now;
  if (text && others.length >= MOST_MOMENTS) return false;
  const next = text ? momentAdded(others, { id: id ?? newId, at, rowId, text }) : others;
  return saveMoments(cell, recording.owner, momentsKept(next));
}
