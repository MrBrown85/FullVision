// The words of a recording: the ones its students sent, and the teacher's own, made on this computer and shown to nobody
// else (transcriptMaker.ts).
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf } from './check.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import './layer.ts';
import { inDemoMode } from '../shared/data-demo.ts';
import { _safeLSSet, _safeParseLS } from '../shared/data-local-copies.ts';
import { RecordingDataLive } from '../shared/data-recordings-live.ts';
import { RecordingData } from '../shared/data-recordings.ts';
import { getViewPref } from '../shared/data-term-ratings.ts';
import type { Cell } from './marks.ts';
import { rawRecording } from './recordings.ts';
import type { Language, TranscriptLine, TranscriptMade, Transcripts } from './transcriptMaker.ts';
import { LANGUAGES, linesOf, sayWhy, TranscriptMaker } from './transcriptMaker.ts';

export type {
  Language,
  Making,
  TranscriptLine,
  TranscriptMade,
  TranscriptMaking,
  Transcripts,
} from './transcriptMaker.ts';
export { LANGUAGES } from './transcriptMaker.ts';

const maker = new TranscriptMaker({
  recordingOf: cell => (may(cell.classId, 'edit') ? rawRecording(cell) : null),
  soundOf: async ({ classId }, part) => {
    const opened: { readonly blob?: Blob; readonly release: () => void } = await RecordingData.openPart(classId, part);
    opened.release();
    if (!opened.blob) throw new Error('not_found');
    return opened.blob;
  },
  save: ({ classId, assessmentId, owner }, transcript) =>
    RecordingData.saveTranscript(classId, assessmentId, owner, { ...transcript, lines: [...transcript.lines] }),
});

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
    own:
      maker.madeFor({ classId, assessmentId, owner, isFirst: false }) ??
      linesOf(savedOwn(classId, assessmentId, owner)),
  };
});

/** The first try's. Only the live data layer keeps it apart from the newest's. */
export const readFirstTranscripts = (classId: ClassId, owner: StudentId, assessmentId: AssessmentId): Transcripts =>
  readTranscripts(classId, owner, assessmentId);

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

/** Keeps one an app has made itself, for the student it was begun for. '' once it is saved, or what to say. */
export async function keepTranscript(
  cell: Cell,
  language: Language,
  lines: readonly TranscriptLine[],
): Promise<string> {
  const { classId, assessmentId } = cell;
  const raw = rawRecording(cell);
  if (!raw || !may(classId, 'edit')) return sayWhy('failed');
  return maker.keep(
    { classId, assessmentId, owner: raw.owner, isFirst: false },
    { by: 'teacher', lang: language, lines },
  );
}

/** Why one couldn't be made: `code` is shared/transcribe.ts's. */
export const transcriptFailed = (code: string): string => sayWhy(code);

export const readMaking = maker.now;
/** Makes the teacher's own, in place of any made before. Here a first try's is the newest's too. */
export const makeTranscript = (cell: Cell, language: Language, _isFirst: boolean): Promise<TranscriptMade> =>
  maker.make(cell, language, false);
export const stopTranscript = maker.stop;
