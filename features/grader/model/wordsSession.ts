// The transcript under the recording that is open, as an app shows it. The app makes one itself (keepTranscript). The web
// page's own is web/audio/Transcript.tsx.
import type { RecordingPart } from '../../../data-api/recordings.ts';
import type { Language } from '../../../data-api/transcripts.ts';
import { isTranscriptOpen, LANGUAGES, readLanguage, readTranscripts } from '../../../data-api/transcripts.ts';
import { LABELS } from './labels.ts';
import { openSession } from './listenSession.ts';
import type { MakingShown, TranscriptKind, TranscriptShown } from './transcript.ts';
import { makingShown, transcriptShown } from './transcript.ts';

interface LanguageChoice {
  readonly id: Language;
  readonly name: string;
}

export interface WordsShown {
  readonly isOpen: boolean;
  /** "Made on Your Computer · Not Checked by the Students". */
  readonly from: string;
  readonly language: Language;
  readonly languages: readonly LanguageChoice[];
  readonly transcript: TranscriptShown;
}

const DOOR = { isTranscriptOpen, readLanguage, readTranscripts };

/** `picked`: the one chosen, where the students' and the teacher's are both there. Null with no recording open. */
export function readWords(picked: TranscriptKind | null, door: typeof DOOR = DOOR): WordsShown | null {
  const session = openSession();
  if (!session?.card) return null;
  const { cell, recording, card, moments } = session;
  const transcripts = door.readTranscripts(cell.classId, recording.owner, cell.assessmentId);
  const transcript = transcriptShown(transcripts, picked, card.parts, recording.people, moments);
  return {
    isOpen: door.isTranscriptOpen(),
    from: transcript.kind === 'own' ? `${transcript.from} · ${LABELS.notChecked}` : transcript.from,
    language: door.readLanguage(cell.classId),
    languages: LANGUAGES,
    transcript,
  };
}

/** What is said while an app writes out part `number` of the recording's `parts`. 0 while it gets ready. */
export const writingOut = (parts: readonly RecordingPart[], number: number): MakingShown =>
  makingShown(number ? { stage: 'part', number, of: parts.length } : { stage: 'ready', loaded: 0, total: 0 }, parts);
