// Makes a recording's words on this computer, for the teacher alone. Neither the sound nor the words go anywhere to be made
// (shared/transcribe.ts). Which recording, and where the words are kept, is its maker's to say.
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { AssessmentId, ClassId, SoundPartId, StudentId } from './ids.ts';
import { toPartId } from './ids.ts';
import './layer.ts';
import '../shared/transcribe.ts';
import type { Cell } from './marks.ts';
import { kept, noteChoice } from './news.ts';
import type { RawPart } from './soundParts.ts';

/** shared/transcribe.ts, which is only on the page's own window. */
function ask(what: 'run' | 'cancel' | 'message', ...given: readonly unknown[]): unknown {
  const does = fieldsOf(Reflect.get(window, 'Transcriber'))[what];
  return typeof does === 'function' ? Reflect.apply(does, null, given) : undefined;
}
/** Why one couldn't be made: `code` is shared/transcribe.ts's. */
export const sayWhy = (code: string): string => textOf(ask('message', code));

export interface TranscriptLine {
  /** From the start of the whole recording, in milliseconds. */
  readonly at: number;
  readonly part: SoundPartId;
  readonly text: string;
}
export type Lines = readonly TranscriptLine[];

export interface Transcripts {
  /** Null where there is none. */
  readonly students: Lines | null;
  readonly own: Lines | null;
}

export function linesOf(transcript: unknown): Lines | null {
  const { lines } = fieldsOf(transcript);
  if (!Array.isArray(lines)) return null;
  return listOf(lines).map(line => {
    const { at, part, text } = fieldsOf(line);
    return { at: numberOf(at) ?? 0, part: toPartId(part), text: textOf(text) };
  });
}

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

/** ready: its tools are coming, the first time on this computer. part: it writes out this one of so many. */
export type Making =
  | { readonly stage: 'ready'; readonly loaded: number; readonly total: number }
  | { readonly stage: 'part'; readonly number: number; readonly of: number };

export interface TranscriptMaking {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  readonly owner: StudentId;
  /** The first try's, while a second is in. */
  readonly isFirst: boolean;
  readonly now: Making;
}

/** Whose recording it is of. */
export type RecordingAt = Omit<TranscriptMaking, 'now'>;

const NOT_SAVED = 'We couldn’t save the transcript. It shows here until you leave this student.';

/** As it is kept. */
export interface OwnTranscript {
  readonly by: 'teacher';
  readonly lang: Language;
  readonly lines: readonly unknown[];
}

interface Needs {
  /** The recording a student is graded on, or was the first time. Null when it is gone, or this teacher can't write. */
  readonly recordingOf: (
    cell: Cell,
    isFirst: boolean,
  ) => { readonly owner: StudentId; readonly parts: readonly RawPart[] } | null;
  /** A part's sound. Rejects when it doesn't come. */
  readonly soundOf: (at: RecordingAt, part: RawPart) => Promise<Blob>;
  /** Rejects when it couldn't be kept. */
  readonly save: (at: RecordingAt, transcript: OwnTranscript) => Promise<unknown>;
}

const keyOf = ({ classId, assessmentId, owner, isFirst }: RecordingAt): string =>
  [classId, assessmentId, owner, isFirst].join('|');
const failure = (code: string, words: string) => Object.assign(new Error(words), { code });

/** One is made at a time, whoever's page is open. */
export class TranscriptMaker {
  readonly #needs: Needs;
  /** Made since the page loaded: one that couldn't be saved is only here. */
  readonly #madeHere = new Map<string, Lines>();
  #making: TranscriptMaking | null = null;
  #isStopped = false;

  constructor(needs: Needs) {
    this.#needs = needs;
  }

  readonly now = kept((): TranscriptMaking | null => this.#making);

  madeFor = (at: RecordingAt): Lines | null => this.#madeHere.get(keyOf(at)) ?? null;

  stop = (): void => {
    this.#isStopped = true;
    ask('cancel');
  };

  /** Shown from now on, and saved with the recording. '' once it is, or that it isn't. */
  async keep(at: RecordingAt, transcript: OwnTranscript): Promise<string> {
    this.#madeHere.set(keyOf(at), linesOf(transcript) ?? []);
    const isSaved = await this.#needs.save(at, transcript).then(
      () => true,
      () => false,
    );
    noteChoice();
    return isSaved ? '' : NOT_SAVED;
  }

  /** In place of any made before. It goes on while the teacher plays, grades and moves to another student, and is kept for
      the one it was begun for. */
  async make(cell: Cell, language: Language, isFirst: boolean): Promise<TranscriptMade> {
    const recording = this.#needs.recordingOf(cell, isFirst);
    if (this.#making) return { result: 'busy', words: '' };
    if (!recording) return { result: 'failed', words: sayWhy('failed') };
    const at = { classId: cell.classId, assessmentId: cell.assessmentId, owner: recording.owner, isFirst };
    this.#isStopped = false;
    this.#set({ ...at, now: { stage: 'ready', loaded: 0, total: 0 } });
    try {
      return { result: 'made', words: await this.keep(at, await this.#write(at, recording.parts, language)) };
    } catch (failed) {
      const { code } = fieldsOf(failed);
      if (code === 'cancelled') return { result: 'stopped', words: '' };
      return { result: 'failed', words: failed instanceof Error ? failed.message : '' };
    } finally {
      this.#set(null);
    }
  }

  async #write(at: RecordingAt, parts: readonly RawPart[], lang: Language): Promise<OwnTranscript> {
    const sounds = await Promise.all(
      parts.map(async part => {
        const blob = await this.#needs.soundOf(at, part).catch(() => null);
        if (!blob) throw failure('audio', sayWhy('audio'));
        return { id: part.id, name: part.name, blob, keep: part.keep, ms: part.ms };
      }),
    );
    // Stopped while the sound came: there was nothing to cancel yet.
    if (this.#isStopped) throw failure('cancelled', 'stopped');
    const onProgress = (report: unknown) => this.#set({ ...at, now: stageOf(report) });
    const made: unknown = await ask('run', sounds, { lang, by: 'teacher', onProgress });
    return { ...fieldsOf(made), by: 'teacher', lang, lines: listOf(fieldsOf(made)['lines']) };
  }

  #set(next: TranscriptMaking | null): void {
    this.#making = next;
    noteChoice();
  }
}

function stageOf(report: unknown): Making {
  const { stage, loaded, total, index, count } = fieldsOf(report);
  if (stage === 'part') return { stage, number: numberOf(index) ?? 1, of: numberOf(count) ?? 1 };
  return { stage: 'ready', loaded: numberOf(loaded) ?? 0, total: numberOf(total) ?? 0 };
}

/** made: `words` is '', or why it shows only until the page moves on. stopped: the teacher stopped it, and nothing is kept.
    failed: why. busy: one is being made. */
export interface TranscriptMade {
  readonly result: 'made' | 'stopped' | 'failed' | 'busy';
  readonly words: string;
}
