// The recording a student or a group sent, to play in an open card without going to the Grader, and whose Listen to All plays.
import { readAssessment } from '../../../data-api/assessments.ts';
import { kept } from '../../../data-api/changes.ts';
import type { AssessmentId, ClassId, SoundPartId, StudentId } from '../../../data-api/ids.ts';
import type { RecordingPart, RecordingPerson } from '../../../data-api/recordings.ts';
import { readListening, readRecording } from '../../../data-api/recordings.ts';
import { readStudentWork } from '../../../data-api/studentWork.ts';

interface PartShown {
  readonly id: SoundPartId;
  /** "Opening · Priya". */
  readonly words: string;
  /** Its speaker's, for the words. */
  readonly colour: string;
  /** Where in the whole it starts, in milliseconds. */
  readonly from: number;
}

export interface RecordingShown {
  /** Its first part, which only it has: every member of a group reads the same recording. */
  readonly id: SoundPartId;
  /** "Priya Kaur", "Priya Kaur and Jordan Kim", or "Priya Kaur and 2 more". */
  readonly whose: string;
  readonly length: number;
  /** "8:57", or "8:57 (3:57 over)". */
  readonly total: string;
  readonly parts: readonly PartShown[];
  /** Each out of 100, in its speaker's colour. */
  readonly bars: readonly { readonly height: number; readonly colour: string }[];
  /** "2 Also Sent". '' for nothing beside the recording. */
  readonly also: string;
}

const BARS = 120;
/** A bar with nothing heard. */
const LOWEST = 8;

const firstWord = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

const speakerOf = ({ speakers }: RecordingPart, people: readonly RecordingPerson[]) =>
  people.find(({ id }) => id === speakers[0]) ?? people[0];

function whoseIs(people: readonly RecordingPerson[]): string {
  const [first, second, ...more] = people.map(({ name }) => name.trim());
  if (!first) return 'Recording';
  if (!second) return first;
  return more.length ? `${first} and ${people.length - 1} more` : `${first} and ${second}`;
}

/** The loudest of each stretch, over the whole recording. */
function barsOf(
  parts: readonly RecordingPart[],
  starts: readonly number[],
  length: number,
  people: readonly RecordingPerson[],
) {
  return Array.from({ length: BARS }, (_each, at) => {
    const [from, to] = [(at / BARS) * length, ((at + 1) / BARS) * length];
    const place = Math.max(0, starts.filter(start => start <= from).length - 1);
    const part = parts[place];
    const colour = part ? (speakerOf(part, people)?.solid ?? '') : '';
    if (!part?.loudness.length) return { height: LOWEST, colour };
    const step = (time: number) => ((time - (starts[place] ?? 0)) / part.length) * part.loudness.length;
    const first = Math.min(part.loudness.length - 1, Math.floor(step(from)));
    return { height: Math.max(4, ...part.loudness.slice(first, Math.max(first + 1, Math.ceil(step(to))))), colour };
  });
}

/** Null with none sent, a link in place of one, or on work that takes none. */
export const readRecordingShown = kept(
  (classId: ClassId, studentId: StudentId, assessmentId: AssessmentId): RecordingShown | null => {
    if (!(assessmentId in readListening(classId))) return null;
    const recording = readRecording(classId, studentId, assessmentId);
    if (!recording) return null;
    const { parts, people } = recording;
    const [opening] = parts;
    if (!opening) return null;
    const starts = parts.map((_part, at) => parts.slice(0, at).reduce((sum, { length }) => sum + length, 0));
    const length = parts.reduce((sum, part) => sum + part.length, 0);
    const beside = readStudentWork(classId, studentId, assessmentId)?.sent;
    const also = beside ? beside.pages.length + beside.files.length + beside.links.length + beside.writings.length : 0;
    return {
      id: opening.id,
      whose: whoseIs(people),
      length,
      total: recording.length,
      parts: parts.map((part, at) => {
        const speaker = speakerOf(part, people);
        const words = [part.name || `Part ${at + 1}`, firstWord(speaker?.name ?? '')].filter(Boolean).join(' · ');
        return { id: part.id, words, colour: speaker?.text ?? '', from: starts[at] ?? 0 };
      }),
      bars: barsOf(parts, starts, length, people),
      also: also ? `${also} Also Sent` : '',
    };
  },
);

/** Whose recordings Listen to All plays: those still to grade, in the order given, a group's once. */
export function toListenTo(
  classId: ClassId,
  assessmentId: AssessmentId,
  toGrade: readonly StudentId[],
): readonly StudentId[] {
  if (!readAssessment(classId, assessmentId)) return [];
  const heard = new Set<SoundPartId>();
  return toGrade.filter(id => {
    const recording = readRecordingShown(classId, id, assessmentId)?.id;
    if (!recording || heard.has(recording)) return false;
    heard.add(recording);
    return true;
  });
}
