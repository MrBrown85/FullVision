// Writing an observation on the iPhone: what its lists hold, a starter posted in one tap, and sending what was written.
import { readAssessments } from '../../../data-api/assessments.ts';
import { readClassObservations } from '../../../data-api/classObservations.ts';
import type { AssessmentId, ClassId, ObservationId, StudentId } from '../../../data-api/ids.ts';
import type { MapSection, NewStarter, ObservationType, Starter, TagGroup } from '../../../data-api/observations.ts';
import { readMap, readStarters } from '../../../data-api/observations.ts';
import { readSuggestedStarters } from '../../../data-api/starters.ts';
import type { Student } from '../../../data-api/students.ts';
import type { ContextNamed, TypeNamed } from './box.ts';
import type { Draft, DraftDoor } from './draft.ts';
import { DOOR, draftAdded, starterKept, starterOf } from './draft.ts';
import { typeName, TYPES } from './kinds.ts';
import { newestWork, refusedWords, withStarter } from './note.ts';
import { noteLists } from './panel.ts';
import { replaced } from './shorthand.ts';

interface PhoneWorkNamed {
  readonly id: AssessmentId;
  readonly name: string;
  /** "Oct 16". */
  readonly day: string;
}

interface PhoneBox {
  readonly types: readonly TypeNamed[];
  readonly contexts: readonly ContextNamed[];
  readonly tags: readonly TagGroup[];
  readonly work: readonly PhoneWorkNamed[];
  readonly map: readonly MapSection[];
}

export function readPhoneBox(classId: ClassId): PhoneBox {
  const { contexts, tags } = noteLists(classId, '');
  return {
    types: TYPES.map(({ id, name }) => ({ id, name })),
    contexts,
    tags,
    work: newestWork(readAssessments(classId)).map(({ id, title, dueShort, assignedShort }) => ({
      id,
      name: title || 'Untitled',
      day: dueShort || assignedShort,
    })),
    map: readMap(classId),
  };
}

interface PhoneStarter {
  readonly starter: Starter;
  /** "Concern", or '' with none. */
  readonly typeName: string;
}

interface PhoneStarters {
  /** The teacher has none of their own yet: these are the six to begin with. */
  readonly areSuggested: boolean;
  readonly starters: readonly PhoneStarter[];
}

/** The most used first, after those of `first`. */
export function readPhoneStarters(first: ObservationType | null): PhoneStarters {
  const own = readStarters();
  const all = own.length ? own : readSuggestedStarters();
  const isFirst = ({ type }: Starter): boolean => first !== null && type === first;
  return {
    areSuggested: !own.length,
    starters: [...all.filter(isFirst), ...all.filter(starter => !isFirst(starter))].map(starter => ({
      starter,
      typeName: starter.type ? typeName(starter.type) : '',
    })),
  };
}

/** With a starter's words after those written, and what it sets. */
export const phoneStarterTook = (draft: Draft, starter: Starter): Draft => {
  const end = draft.text.length;
  const { text } = replaced(draft.text, { start: end, end }, starter.text);
  return { ...draft, text, note: withStarter(draft.note, starter) };
};

interface PhoneSent {
  /** What is left in the box: nothing, or the words for those they weren't kept for. */
  readonly draft: Draft;
  /** They are still to be saved as a starter. */
  readonly keepsStarter: boolean;
  readonly isDone: boolean;
  /** What went wrong. '' for nothing. */
  readonly problem: string;
  /** After a concern, the ones it was kept for who aren't flagged. */
  readonly toFlag: readonly Student[];
}

/** Adds it for each student, and with `keepsStarter` saves its words as a starter first, once. */
export function phoneSent(draft: Draft, keepsStarter: boolean, door: DraftDoor = DOOR): PhoneSent {
  const kept = keepsStarter ? starterKept(draft, starterOf(draft, door), door) : null;
  const { draft: left, added, toFlag } = draftAdded(kept ?? draft, [], door);
  const isDone = added !== null && left.text === '';
  const problem = added ? refusedWords(added) : '';
  return { draft: left, keepsStarter: keepsStarter && !kept && !isDone, isDone, problem, toFlag };
}

interface PhonePosted {
  /** For Undo. Null when it wasn't kept. */
  readonly id: ObservationId | null;
  readonly problem: string;
}

/** One observation for one student, as it stands: a starter's own words, or Sweep's. */
export function phonePosted(
  classId: ClassId,
  studentId: StudentId,
  words: NewStarter,
  door: DraftDoor = DOOR,
): PhonePosted {
  const own = () => readClassObservations(classId).filter(note => note.studentId === studentId);
  const before = new Set(own().map(({ id }) => id));
  const starterId = door.readStarters().find(({ text }) => text === words.text)?.id ?? null;
  const added = door.addObservation(classId, { ...words, studentId, assessmentId: null, mapLineId: null, starterId });
  return { id: own().find(({ id }) => !before.has(id))?.id ?? null, problem: refusedWords(added) };
}
