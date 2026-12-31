// The words of a recording: the ones its students sent, and the teacher's own, made on this computer and shown to nobody
// else (data-api/transcriptMaker.ts).
import type { Cell } from '../data-api/marks.ts';
import type {
  Language,
  RecordingAt,
  TranscriptLine,
  TranscriptMade,
  Transcripts,
} from '../data-api/transcriptMaker.ts';
import { LANGUAGES, linesOf, sayWhy, TranscriptMaker } from '../data-api/transcriptMaker.ts';
import { fieldsOf } from '../data-api/check.ts';
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { keepHere, readHere } from './device.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import type { Raw } from './recorded.ts';
import { rawRecording, soundFile } from './recorded.ts';

export type {
  Language,
  Making,
  TranscriptLine,
  TranscriptMade,
  TranscriptMaking,
  Transcripts,
} from '../data-api/transcriptMaker.ts';
export { LANGUAGES } from '../data-api/transcriptMaker.ts';

const rawAt = ({ classId, assessmentId, owner, isFirst }: RecordingAt): Raw | null =>
  rawRecording({ classId, assessmentId, studentId: owner }, isFirst);

function sentAt(at: RecordingAt): Raw['sent'] {
  const raw = rawAt(at);
  if (!raw) throw new Error('not_found');
  return raw.sent;
}

const maker = new TranscriptMaker({
  recordingOf: (cell, isFirst) => (may(cell.classId, 'edit') ? rawRecording(cell, isFirst) : null),
  soundOf: async (at, part) => soundFile(at.classId, sentAt(at), part.id),
  save: async (at, { lang, lines }) => {
    const own = linesOf({ lines }) ?? [];
    const { things } = layer();
    const transcript = { lang, lines: own.map(({ at: time, part, text }) => ({ at: time, part, text })) };
    return Promise.resolve(things.set(at.classId, 'handin', sentAt(at).id, { transcript }));
  },
});

function transcriptsAt(at: RecordingAt): Transcripts {
  const sent = rawAt(at)?.sent;
  return {
    students: linesOf(fieldsOf(sent?.recording)['transcript']),
    own: maker.madeFor(at) ?? linesOf(sent?.transcript),
  };
}

export const readTranscripts = kept((classId: ClassId, owner: StudentId, assessmentId: AssessmentId) =>
  transcriptsAt({ classId, assessmentId, owner, isFirst: false }),
);

/** The first try's, while a second is in. */
export const readFirstTranscripts = kept((classId: ClassId, owner: StudentId, assessmentId: AssessmentId) =>
  transcriptsAt({ classId, assessmentId, owner, isFirst: true }),
);

const languageKey = (classId: ClassId): string => `fv-rec-lang-${classId}`;

/** The class's, on this device. */
export const readLanguage = kept((classId: ClassId): Language => {
  const chosen = readHere(languageKey(classId));
  return LANGUAGES.find(({ id }) => id === chosen)?.id ?? 'en';
});

export function keepLanguage(classId: ClassId, language: Language): void {
  keepHere(languageKey(classId), language);
  noteChoice();
}

const OPEN = 'fv-rec-transcript-open';
export const isTranscriptOpen = kept((): boolean => readHere(OPEN) === '1');
export function keepTranscriptOpen(isOpen: boolean): void {
  keepHere(OPEN, isOpen ? '1' : '0');
  noteChoice();
}

/** Keeps one an app has made itself, for the student it was begun for. '' once it is saved, or what to say. */
export function keepTranscript(cell: Cell, lang: Language, lines: readonly TranscriptLine[]): Promise<string> {
  const { classId, assessmentId } = cell;
  const raw = may(classId, 'edit') ? rawRecording(cell) : null;
  if (!raw) return Promise.resolve(sayWhy('failed'));
  return maker.keep({ classId, assessmentId, owner: raw.owner, isFirst: false }, { by: 'teacher', lang, lines });
}

export const transcriptFailed = (code: string): string => sayWhy(code);

export const readMaking = maker.now;
/** Makes the teacher's own, in place of any made before. */
export const makeTranscript = (cell: Cell, language: Language, isFirst: boolean): Promise<TranscriptMade> =>
  maker.make(cell, language, isFirst);
export const stopTranscript = maker.stop;
