// The transcript under a recording: whose it is, its lines by part and speaker, the line being spoken, and how far one being
// made has got.
import type { MomentId, SoundPartId } from '../../../data-api/ids.ts';
import type { Moment, RecordingPart, RecordingPerson } from '../../../data-api/recordings.ts';
import { clock } from '../../../data-api/recordings.ts';
import type { Making, TranscriptLine, Transcripts } from '../../../data-api/transcripts.ts';
import { LABELS } from './labels.ts';

/** students: the ones who recorded it sent it. own: the teacher made it. */
export type TranscriptKind = 'students' | 'own';

/** A comment, beside the line it falls in. */
interface LineMoment {
  readonly id: MomentId;
  readonly at: number;
  readonly time: string;
}

interface ShownLine {
  /** Among all of them, in time order. */
  readonly place: number;
  readonly at: number;
  readonly time: string;
  readonly text: string;
  /** The comments that fall in it. */
  readonly moments: readonly LineMoment[];
}

/** The lines of one part. */
interface TranscriptPart {
  readonly id: SoundPartId;
  /** "What Plates Are · Priya Kaur", in its speaker's colour. */
  readonly name: string;
  readonly soft: string;
  readonly colour: string;
  readonly lines: readonly ShownLine[];
}

export interface TranscriptShown {
  /** Null for none. */
  readonly kind: TranscriptKind | null;
  /** "Sent by the Students". */
  readonly from: string;
  /** Both are there, to change between. */
  readonly hasBoth: boolean;
  /** "Make a Transcript Here". */
  readonly make: string;
  readonly parts: readonly TranscriptPart[];
  /** When each line begins, in time order. */
  readonly starts: readonly number[];
}

/** The line being spoken: the last to begin by then. -1 before the first. */
export const lineAt = (starts: readonly number[], at: number): number => starts.filter(start => start <= at).length - 1;

const FROM = { students: LABELS.fromStudents, own: LABELS.fromHere } as const;

function kindOf({ students, own }: Transcripts, picked: TranscriptKind | null): TranscriptKind | null {
  if (students && own) return picked ?? 'students';
  return students ? 'students' : own ? 'own' : null;
}

/** `picked`: the one chosen, where there are two. The students' shows first. */
export function transcriptShown(
  transcripts: Transcripts,
  picked: TranscriptKind | null,
  parts: readonly RecordingPart[],
  people: readonly RecordingPerson[],
  moments: readonly Moment[],
): TranscriptShown {
  const kind = kindOf(transcripts, picked);
  const has = (id: SoundPartId) => parts.some(part => part.id === id);
  const lines = [...((kind && transcripts[kind]) ?? [])]
    .filter(({ part, text }: TranscriptLine) => has(part) && text.trim())
    .sort((a, b) => a.at - b.at);
  const starts = lines.map(({ at }) => at);
  const shown = lines.map(({ at, text, part }, place) => ({
    place,
    at,
    text,
    part,
    time: clock(at),
    moments: moments
      .filter(moment => Math.max(0, lineAt(starts, moment.at)) === place)
      .map(moment => ({ id: moment.id, at: moment.at, time: clock(moment.at) })),
  }));
  const partOf = ({ id, name, speakers }: RecordingPart, i: number): TranscriptPart => {
    const speaking = people.filter(person => speakers.includes(person.id));
    const own = [name || `Part ${i + 1}`, speaking.map(person => person.name).join(' and ')];
    const [first] = speaking;
    const colours = { soft: first?.soft ?? '', colour: first?.text ?? '' };
    return { id, name: own.filter(Boolean).join(' · '), ...colours, lines: shown.filter(line => line.part === id) };
  };
  return {
    kind,
    from: kind ? FROM[kind] : LABELS.noneSent,
    hasBoth: Boolean(transcripts.students && transcripts.own),
    make: transcripts.own ? LABELS.makeAgain : transcripts.students ? LABELS.makeOwn : LABELS.makeHere,
    parts: parts.map(partOf).filter(part => part.lines.length > 0),
    starts,
  };
}

export interface MakingShown {
  /** "38 of 77 MB · First Time on This Computer". '' once its tools are here. */
  readonly ready: string;
  /** "Writing Out Opening". '' until then. */
  readonly writing: string;
  /** "Part 1 of 2". */
  readonly step: string;
  /** From 0 to 100. */
  readonly percent: number;
}

const megabytes = (bytes: number): number => Math.round(bytes / 1e6);

/** How far one being made has got. Only a first time has something to download. */
export function makingShown(now: Making, parts: readonly RecordingPart[]): MakingShown {
  if (now.stage === 'ready') {
    const { loaded, total } = now;
    const ready = total ? `${megabytes(loaded)} of ${megabytes(total)} MB · ${LABELS.firstTimeHere}` : '';
    return { ready, writing: '', step: '', percent: total ? Math.floor((loaded / total) * 100) : 0 };
  }
  const { number, of } = now;
  return {
    ready: '',
    writing: `Writing Out ${parts[number - 1]?.name || `Part ${number}`}`,
    step: of > 1 ? `Part ${number} of ${of}` : '',
    percent: Math.floor(((number - 1) / of) * 100),
  };
}
