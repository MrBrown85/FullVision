// The box whole, for a screen in another engine (the Mac's): what it offers, in the web's words and order, and what is
// picked from it by id.
import { readAssessments } from '../../../data-api/assessments.ts';
import type { AssessmentId, StarterId } from '../../../data-api/ids.ts';
import type {
  MapSection,
  ObservationContext,
  ObservationType,
  Starter,
  TagGroup,
} from '../../../data-api/observations.ts';
import { readMap } from '../../../data-api/observations.ts';
import type { Student } from '../../../data-api/students.ts';
import type { Draft, Written } from './draft.ts';
import { DOOR as DRAFT_DOOR, draftTook, namedFor, tagsFor } from './draft.ts';
import { CONTEXTS, TYPES } from './kinds.ts';
import { aboutWords, newestWork } from './note.ts';
import { tokenAt } from './shorthand.ts';
import { setsWords } from './starters.ts';
import type { Suggestion } from './suggestions.ts';
import { lineOf, suggestedFor } from './suggestions.ts';

const DOOR = { ...DRAFT_DOOR, readAssessments, readMap };
export type BoxDoor = typeof DOOR;

export interface TypeNamed {
  readonly id: ObservationType;
  readonly name: string;
}

export interface ContextNamed {
  readonly id: ObservationContext;
  readonly name: string;
}

interface WorkNamed {
  readonly id: AssessmentId;
  readonly name: string;
}

export interface NoteShown {
  readonly about: string;
  /** Everyone in the class. */
  readonly everyone: readonly Student[];
  readonly types: readonly TypeNamed[];
  readonly contexts: readonly ContextNamed[];
  readonly tags: readonly TagGroup[];
  readonly starters: readonly Starter[];
  readonly work: readonly WorkNamed[];
  readonly map: readonly MapSection[];
}

/** What the box shows round the words, for the class as it is now. */
export function noteShown(draft: Draft, door: BoxDoor = DOOR): NoteShown {
  const { classId, workId, canChange } = draft.about;
  const everyone = door.readStudents(classId, 'lastName');
  const work = newestWork(door.readAssessments(classId)).map(({ id, title }) => ({ id, name: title || 'Untitled' }));
  const students = everyone.filter(({ id }) => draft.about.studentIds.includes(id));
  return {
    about: aboutWords(students, work.find(({ id }) => id === workId)?.name ?? null, canChange),
    everyone,
    types: TYPES,
    contexts: CONTEXTS,
    tags: door.readTags(classId),
    starters: door.readStarters(),
    work,
    map: door.readMap(classId),
  };
}

/** A line offered while shorthand is typed. */
interface Offer {
  readonly id: string;
  readonly name: string;
  /** A starter's type, and what else it sets. */
  readonly type: ObservationType | null;
  readonly sets: string;
  /** A tag's. */
  readonly colour: string;
}

export interface Offers {
  readonly heading: string;
  readonly note: string;
  readonly lines: readonly Offer[];
  /** Whether Return picks the first line. If not, it adds the observation. */
  readonly isReady: boolean;
}

function offeredAt(draft: Draft, caret: number, door: BoxDoor) {
  const at = tokenAt(draft.text, caret);
  const offered = at && suggestedFor(at, tagsFor(draft, door), door.readStarters(), namedFor(draft, door));
  return offered && { ...offered, at };
}

function toOffer(line: Suggestion): Offer {
  const starter = line.does === 'starter' ? line.starter : null;
  const colour = line.does === 'tag' ? line.tag.colour : '';
  const { id, name } = lineOf(line);
  return { id, name, type: starter?.type ?? null, sets: starter ? setsWords(starter) : '', colour };
}

/** What is offered for the shorthand the caret is at the end of. */
export function offersAt(draft: Draft, caret: number, door: BoxDoor = DOOR): Offers | null {
  const offered = offeredAt(draft, caret, door);
  if (!offered) return null;
  const { heading, note, lines, isReady } = offered;
  return { heading: heading ?? '', note: note ?? '', lines: lines.map(toOffer), isReady };
}

/** Picks one of them, by its id. */
export function offerTook(draft: Draft, caret: number, id: string, door: BoxDoor = DOOR): Written {
  const offered = offeredAt(draft, caret, door);
  const line = offered?.lines.find(each => lineOf(each).id === id);
  return offered && line ? draftTook(draft, line, offered.at, door) : { draft, caret: null };
}

/** Puts a starter's sentence in place of what is selected. */
export function starterTook(draft: Draft, id: StarterId, start: number, end: number, door: BoxDoor = DOOR): Written {
  const starter = door.readStarters().find(each => each.id === id);
  return starter ? draftTook(draft, { does: 'starter', starter }, { start, end }, door) : { draft, caret: null };
}
