// What a teacher notices about a student: what an observation can say of itself, and adding one. A class's own tags, and
// the teacher's sentence starters, are added here too.
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import { isDeleted } from './deletedObservation.ts';
import type { AssessmentId, ClassId, ObservationId, RowId, StarterId, StudentId, TagId } from './ids.ts';
import { observationIdNow, toObservationId, toRowId, toStarterId, toStudentId, toTagId } from './ids.ts';
import './layer.ts';
import {
  CORE_COMPETENCIES,
  isReflectionObservation,
  LEARNING_DIMS,
  obsTagColor,
  RELATIONAL_DIMS,
} from '../shared/constants.ts';
import { getSections } from '../shared/data-learning-map.ts';
import {
  addCustomTag,
  addObservationTemplate,
  addQuickOb,
  getAllQuickObs,
  getCustomTags,
  getObservationTemplatesByUse,
  getQuickObs,
  resolveTag,
  updateQuickOb,
} from '../shared/data-observations.ts';
import { cssColor } from '../shared/data-utilities.ts';
import { readStudents } from './students.ts';

/** Concerns and notes are private: they never print or go home. */
export const TYPES = ['strength', 'growth', 'concern', 'note'] as const;
export const CONTEXTS = ['whole-class', 'small-group', 'independent', 'presentation', 'discussion'] as const;
export type ObservationType = (typeof TYPES)[number];
export type ObservationContext = (typeof CONTEXTS)[number];

export interface Tag {
  readonly id: TagId;
  readonly name: string;
  readonly colour: string;
}

export interface TagGroup {
  readonly name: string;
  readonly tags: readonly Tag[];
}

/** One of the teacher's own sentences, and what it sets with it. The same in every class. */
export interface Starter {
  readonly id: StarterId;
  readonly text: string;
  readonly type: ObservationType | null;
  readonly context: ObservationContext | null;
  readonly tags: readonly Tag[];
}

/** One thing on the learning map. */
interface MapLine {
  readonly id: RowId;
  readonly name: string;
}

export interface MapSection {
  readonly name: string;
  readonly lines: readonly MapLine[];
}

export const toTag = (key: string): Tag => ({
  id: toTagId(key),
  name: textOf(fieldsOf(resolveTag(key))['label']),
  colour: textOf(cssColor(obsTagColor(key))),
});

/** What the class can tag with. A group with nothing in it is left out. */
export const readTags = kept((classId: ClassId): readonly TagGroup[] => {
  const groups = [
    { name: 'Learning dispositions', keys: LEARNING_DIMS },
    { name: 'Relational and identity', keys: RELATIONAL_DIMS },
    { name: 'Core competencies', keys: CORE_COMPETENCIES.map(({ id }) => `cc:${id}`) },
    { name: 'Custom tags', keys: getCustomTags(classId).map(name => `tag:${name}`) },
  ];
  return groups.filter(({ keys }) => keys.length).map(({ name, keys }) => ({ name, tags: keys.map(toTag) }));
});

export function toStarter(row: unknown): Starter {
  const { id, text, sentiment, context, dims } = fieldsOf(row);
  return {
    id: toStarterId(id),
    text: textOf(text),
    type: oneOf(sentiment, TYPES),
    context: oneOf(context, CONTEXTS),
    tags: listOf(dims).map(textOf).filter(Boolean).map(toTag),
  };
}

/** The most used first. */
export const readStarters = kept((): readonly Starter[] =>
  listOf(getObservationTemplatesByUse())
    .filter(row => fieldsOf(row)['text'])
    .map(toStarter),
);

/** The class's learning map, for linking an observation to one line of it. */
export const readMap = kept((classId: ClassId): readonly MapSection[] =>
  listOf(getSections(classId)).flatMap(row => {
    const { name, shortName, tags, outcome } = fieldsOf(row);
    const lines = (Array.isArray(tags) ? listOf(tags) : listOf(outcome && [outcome])).map(line => {
      const { id, label, text, code } = fieldsOf(line);
      return { id: toRowId(id), name: textOf(label) || textOf(text) || textOf(code) || textOf(id) };
    });
    return lines.length ? [{ name: textOf(name) || textOf(shortName) || 'Competencies', lines }] : [];
  }),
);

/** One already added. */
export interface Observation {
  readonly id: ObservationId;
  readonly studentId: StudentId;
  readonly text: string;
  readonly type: ObservationType | null;
  readonly isFromReflection: boolean;
}

/** Those about a piece of work, the newest first. */
export const readObservationsOn = kept((classId: ClassId, assessmentId: AssessmentId): readonly Observation[] =>
  listOf(getAllQuickObs(classId))
    .map(fieldsOf)
    .filter(
      row =>
        fieldsOf(row['assignmentContext'])['assessmentId'] === assessmentId &&
        !isDeleted(toStudentId(row['studentId']), toObservationId(row['id'])),
    )
    .map(row => ({
      id: toObservationId(row['id']),
      studentId: toStudentId(row['studentId']),
      text: textOf(row['text']),
      type: oneOf(row['sentiment'], TYPES),
      isFromReflection: isReflectionObservation({ context: textOf(row['context']) }),
    })),
);

/** A sentence, and what goes with it. */
export interface NewStarter {
  readonly text: string;
  readonly type: ObservationType | null;
  readonly context: ObservationContext | null;
  readonly tagIds: readonly TagId[];
}

export interface NewObservation extends NewStarter {
  readonly studentId: StudentId;
  readonly assessmentId: AssessmentId | null;
  /** The line of the learning map it is about. */
  readonly mapLineId: RowId | null;
  /** The starter its words came from, which counts how often each is used. */
  readonly starterId: StarterId | null;
}

/** no room: this device is full, so it may be lost when FullVision closes. failed: it wasn't kept. */
export type Added = 'added' | 'not allowed' | 'not found' | 'no words' | 'no room' | 'failed';

export function addObservation(classId: ClassId, observation: NewObservation): Added {
  const { studentId, assessmentId, mapLineId, type, context, tagIds, starterId } = observation;
  if (!may(classId, 'edit')) return 'not allowed';
  const piece = assessmentId && readAssessment(classId, assessmentId);
  const isKnown = readStudents(classId, 'lastName').some(({ id }) => id === studentId);
  if (!isKnown || (assessmentId && !piece)) return 'not found';
  if (!observation.text.trim()) return 'no words';
  const work = piece ? { assessmentId: piece.id, assessmentTitle: piece.title } : null;
  const link = mapLineId && { competencyId: mapLineId };
  try {
    const isKept = addQuickOb(classId, studentId, observation.text, [...tagIds], type, context, work, link, starterId);
    return isKept === false ? 'no room' : 'added';
  } catch (error) {
    reportError(error); // the others it is for still get theirs
    return 'failed';
  }
}

export type Changed = 'changed' | 'not allowed' | 'not found' | 'no words' | 'no room';

/** Changes one student's copy: its words, type, context and tags. One from a reflection keeps its context, which is what
 * keeps it out of every report. */
export function changeObservation(
  classId: ClassId,
  studentId: StudentId,
  id: ObservationId,
  words: NewStarter,
): Changed {
  const { text, type, context, tagIds } = words;
  if (!may(classId, 'edit')) return 'not allowed';
  if (!text.trim()) return 'no words';
  const now = observationIdNow(id);
  if (!listOf(fieldsOf(getQuickObs(classId))[studentId]).some(each => fieldsOf(each)['id'] === now)) return 'not found';
  const isKept: unknown = updateQuickOb(classId, studentId, now, { text, sentiment: type, context, dims: [...tagIds] });
  return isKept === false ? 'no room' : 'changed';
}

/** Adds a tag of the class's own. One it already has is used again. */
export function addTag(classId: ClassId, name: string): TagId | null {
  if (!may(classId, 'edit') || !name.trim()) return null;
  return toTagId(`tag:${addCustomTag(classId, name)}`);
}

/** Adds a sentence starter, for all the teacher's classes. A class's own tags stay with the class. Null when the device
 * is full, or it says nothing. */
export function addStarter(starter: NewStarter): StarterId | null {
  const { text, type, context, tagIds } = starter;
  const dims = tagIds.filter(id => !id.startsWith('tag:'));
  const { id } = fieldsOf(addObservationTemplate(null, { text, sentiment: type, context, dims }));
  return id ? toStarterId(id) : null;
}
