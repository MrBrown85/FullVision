// The words of a recording: the ones its students sent, and the teacher's own, made on this computer and shown to nobody
// else. Neither the sound nor the words go anywhere to be made (shared/transcribe.ts).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, SoundPartId, StudentId } from './ids.ts';
import { toPartId } from './ids.ts';
import './layer.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { RecordingDataLive } from '../shared/data-recordings-live.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import '../shared/transcribe.ts';
import type { Cell } from './marks.ts';
import type { RawPart } from './recordings.ts';
import { rawRecording } from './recordings.ts';

/** shared/transcribe.ts, which is only on the page's own window. */
function ask(what: 'run' | 'cancel' | 'message', ...given: readonly unknown[]): unknown {
  const does = fieldsOf(Reflect.get(window, 'Transcriber'))[what];
  return typeof does === 'function' ? Reflect.apply(does, null, given) : undefined;
}
const sayWhy = (code: string): string => textOf(ask('message', code));

export interface TranscriptLine {
  /** From the start of the whole recording, in milliseconds. */
  readonly at: number;
  readonly part: SoundPartId;
  readonly text: string;
}
type Lines = readonly TranscriptLine[];

export interface Transcripts {
  /** Null where there is none. */
  readonly students: Lines | null;
  readonly own: Lines | null;
}

/** The teacher's own, made since the page loaded: one that couldn't be saved is only here. */
const madeHere = new Map<string, Lines>();
const keyOf = (classId: ClassId, assessmentId: AssessmentId, owner: StudentId) =>
  [classId, assessmentId, owner].join('|');

function linesOf(transcript: unknown): Lines | null {
  const { lines } = fieldsOf(transcript);
  if (!Array.isArray(lines)) return null;
  return listOf(lines).map(line => {
    const { at, part, text } = fieldsOf(line);
    return { at: numberOf(at) ?? 0, part: toPartId(part), text: textOf(text) };
  });
}

/** The teacher's own, as it is saved. */
function savedOwn(classId: ClassId, assessmentId: AssessmentId, owner: StudentId): unknown {
  if (!inDemoMode()) return RecordingDataLive.ownTranscript(classId, assessmentId, owner);
  const store: unknown = _safeParseLS(`gb-student-recordings-${classId}`, null);
  const all = listOf(fieldsOf(store)['items']).map(fieldsOf);
  return all.find(({ aid, sid }) => aid === assessmentId && sid === owner)?.['transcript'];
}

export const readTranscripts = kept((classId: ClassId, owner: StudentId, assessmentId: AssessmentId): Transcripts => {
  // Each from its own place, never told apart by what it says of itself.
  const sent: unknown = RecordingData.of(classId, assessmentId, owner);
  return {
    students: linesOf(fieldsOf(sent)['transcript']),
    own: madeHere.get(keyOf(classId, assessmentId, owner)) ?? linesOf(savedOwn(classId, assessmentId, owner)),
  };
});

export type Language = 'en' | 'fr' | 'pa' | 'zh' | 'es' | 'hi';

/** What it is made in, as the class's recordings are spoken. */
export const LANGUAGES: readonly { readonly id: Language; readonly name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'fr', name: 'French' },
  { id: 'pa', name: 'Punjabi' },
  { id: 'zh', name: 'Mandarin' },
  { id: 'es', name: 'Spanish' },
  { id: 'hi', name: 'Hindi' },
];

/** The class's, on this device. */
export const readLanguage = kept((classId: ClassId): Language => {
  const chosen: unknown = getViewPref(`fv-rec-lang-${classId}`);
  return LANGUAGES.find(({ id }) => id === chosen)?.id ?? 'en';
});

export function keepLanguage(classId: ClassId, language: Language): void {
  _safeLSSet(`fv-rec-lang-${classId}`, language);
  noteChoice();
}

const OPEN = 'fv-rec-transcript-open';
export const isTranscriptOpen = kept((): boolean => getViewPref(OPEN) === '1');
export function keepTranscriptOpen(isOpen: boolean): void {
  _safeLSSet(OPEN, isOpen ? '1' : '0');
  noteChoice();
}

/* ── Making one ───────────────────────────────────────────────── */

/** ready: its tools are coming, the first time on this computer. part: it writes out this one of so many. */
export type Making =
  | { readonly stage: 'ready'; readonly loaded: number; readonly total: number }
  | { readonly stage: 'part'; readonly number: number; readonly of: number };

export interface TranscriptMaking {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly owner: StudentId;
  readonly now: Making;
}

/** One is made at a time, whoever's page is open. */
let making: TranscriptMaking | null = null;
let isStopped = false;
export const readMaking = kept((): TranscriptMaking | null => making);

function setMaking(next: TranscriptMaking | null): void {
  making = next;
  noteChoice();
}

function stageOf(report: unknown): Making {
  const { stage, loaded, total, index, count } = fieldsOf(report);
  if (stage === 'part') return { stage, number: numberOf(index) ?? 1, of: numberOf(count) ?? 1 };
  return { stage: 'ready', loaded: numberOf(loaded) ?? 0, total: numberOf(total) ?? 0 };
}

/** A part's sound, as a file. Null when it didn't come. */
async function fileOf(classId: ClassId, part: RawPart): Promise<Blob | null> {
  try {
    const opened: { readonly blob?: Blob; readonly release: () => void } = await RecordingData.openPart(classId, part);
    opened.release();
    return opened.blob ?? null;
  } catch {
    return null;
  }
}

/** made: `words` is '', or why it shows only until the page moves on. stopped: the teacher stopped it, and nothing is kept.
    failed: why. busy: one is being made. */
export interface TranscriptMade {
  readonly result: 'made' | 'stopped' | 'failed' | 'busy';
  readonly words: string;
}

const NOT_SAVED = 'We couldn’t save the transcript. It shows here until you leave this student.';

async function write(cell: Cell, raw: NonNullable<ReturnType<typeof rawRecording>>, language: Language) {
  const { classId, assessmentId } = cell;
  const at = { classId, assessmentId, owner: raw.owner };
  const parts = await Promise.all(
    raw.parts.map(async part => {
      const blob = await fileOf(classId, part);
      if (!blob) throw Object.assign(new Error(sayWhy('audio')), { code: 'audio' });
      return { id: part.id, name: part.name, blob, keep: part.keep, ms: part.ms };
    }),
  );
  // Stopped while the sound came: there was nothing to cancel yet.
  if (isStopped) throw Object.assign(new Error('stopped'), { code: 'cancelled' });
  const onProgress = (report: unknown) => setMaking({ ...at, now: stageOf(report) });
  const made: unknown = await ask('run', parts, { lang: language, by: 'teacher', onProgress });
  return { ...fieldsOf(made), by: 'teacher' as const, lang: language, lines: listOf(fieldsOf(made)['lines']) };
}

type MadeTranscript = Awaited<ReturnType<typeof write>>;

/** Shown from now on, and saved with the recording. '' once it is, or that it isn't. */
async function keepMade(at: Pick<TranscriptMaking, 'classId' | 'assessmentId' | 'owner'>, transcript: MadeTranscript) {
  const { classId, assessmentId, owner } = at;
  madeHere.set(keyOf(classId, assessmentId, owner), linesOf(transcript) ?? []);
  const isSaved = await RecordingData.saveTranscript(classId, assessmentId, owner, transcript).then(
    () => true,
    () => false,
  );
  noteChoice();
  return isSaved ? '' : NOT_SAVED;
}

/** Keeps one an app has made itself, for the student it was begun for. '' once it is saved, or what to say. */
export async function keepTranscript(
  cell: Cell,
  language: Language,
  lines: readonly TranscriptLine[],
): Promise<string> {
  const raw = rawRecording(cell);
  if (!raw || !may(cell.classId, 'edit')) return sayWhy('failed');
  const at = { classId: cell.classId, assessmentId: cell.assessmentId, owner: raw.owner };
  return keepMade(at, { by: 'teacher', lang: language, lines: [...lines] });
}

/** Why one couldn't be made: `code` is shared/transcribe.ts's. */
export const transcriptFailed = (code: string): string => sayWhy(code);

/** Makes the teacher's own, in place of any made before. It goes on while the teacher plays, grades and moves to another
    student, and is kept for the one it was begun for. */
export async function makeTranscript(cell: Cell, language: Language): Promise<TranscriptMade> {
  const raw = rawRecording(cell);
  if (making) return { result: 'busy', words: '' };
  if (!raw || !may(cell.classId, 'edit')) return { result: 'failed', words: sayWhy('failed') };
  const at = { classId: cell.classId, assessmentId: cell.assessmentId, owner: raw.owner };
  isStopped = false;
  setMaking({ ...at, now: { stage: 'ready', loaded: 0, total: 0 } });
  try {
    return { result: 'made', words: await keepMade(at, await write(cell, raw, language)) };
  } catch (failed) {
    const { code } = fieldsOf(failed);
    if (code === 'cancelled') return { result: 'stopped', words: '' };
    return { result: 'failed', words: failed instanceof Error ? failed.message : '' };
  } finally {
    setMaking(null);
  }
}

export function stopTranscript(): void {
  isStopped = true;
  ask('cancel');
}
