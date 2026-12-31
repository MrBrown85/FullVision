// What a teacher notices about a student: what an observation can say of itself, and adding one. A class's own tags, and
// the teacher's sentence starters, are added here too.
import { CONTEXTS, toTag, TYPES } from '../data-api/observationKinds.ts';
import { oneOf } from '../data-api/check.ts';
import { CORE_COMPETENCIES, LEARNING_DIMS, RELATIONAL_DIMS } from '../shared/constants.ts';
import { may } from './access.ts';
import { readAssessment } from './assessments.ts';
import { kept } from './changes.ts';
import { headingOf } from './competencyNames.ts';
import type { AssessmentId, ClassId, ObservationId, StarterId, StudentId, TagId, RowId } from './ids.ts';
import { toCompetencyId, toRowId, toTagId } from './ids.ts';
import { layer } from './parts.ts';
import { noteUse, usesOf } from './starterUse.ts';

export { CONTEXTS, toTag, TYPES } from '../data-api/observationKinds.ts';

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

/** One already added. */
export interface Observation {
  readonly id: ObservationId;
  readonly studentId: StudentId;
  readonly text: string;
  readonly type: ObservationType | null;
  readonly isFromReflection: boolean;
}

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

export type Changed = 'changed' | 'not allowed' | 'not found' | 'no words' | 'no room';

const ownTags = (classId: ClassId): readonly string[] => layer().things.read(classId, 'class', classId)?.tags ?? [];

/** What the class can tag with. A group with nothing in it is left out. */
export const readTags = kept((classId: ClassId): readonly TagGroup[] => {
  const groups = [
    { name: 'Learning dispositions', keys: LEARNING_DIMS },
    { name: 'Relational and identity', keys: RELATIONAL_DIMS },
    { name: 'Core competencies', keys: CORE_COMPETENCIES.map(({ id }) => `cc:${id}`) },
    { name: 'Custom tags', keys: ownTags(classId).map(name => `tag:${name}`) },
  ];
  return groups.filter(({ keys }) => keys.length).map(({ name, keys }) => ({ name, tags: keys.map(toTag) }));
});

type Own = NonNullable<ReturnType<typeof layer>['own']>;

export const shownStarter = ({ id, words, type, context, tags }: ReturnType<Own['starters']>[number]): Starter => ({
  id,
  text: words,
  type,
  context: oneOf(context, CONTEXTS),
  tags: tags.map(toTag),
});

/** The most used first. */
export const readStarters = kept((): readonly Starter[] =>
  [...(layer().own?.starters() ?? [])].sort((one, other) => usesOf(other.id) - usesOf(one.id)).map(shownStarter),
);

/** The class's learning map, for linking an observation to one line of it. */
export const readMap = kept((classId: ClassId): readonly MapSection[] =>
  layer()
    .things.list(classId, 'competency')
    .map(each => ({
      name: headingOf(each) || 'Competencies',
      lines: [{ id: toRowId(each.id), name: each.name || each.words || each.code || each.id }],
    })),
);

/** Those about a piece of work, the newest first. */
export const readObservationsOn = kept((classId: ClassId, assessmentId: AssessmentId): readonly Observation[] =>
  layer()
    .observations.list(classId)
    .flatMap(({ id, student, work, words, type, context }) =>
      student && work === assessmentId
        ? [{ id, studentId: student, text: words, type, isFromReflection: context === 'reflection' }]
        : [],
    ),
);

export function addObservation(classId: ClassId, observation: NewObservation): Added {
  const { studentId, assessmentId, mapLineId, type, context, tagIds, starterId } = observation;
  const { observations, things, today } = layer();
  const words = observation.text.trim();
  if (!may(classId, 'edit')) return 'not allowed';
  if (!things.read(classId, 'student', studentId)) return 'not found';
  if (assessmentId && !readAssessment(classId, assessmentId)) return 'not found';
  if (!words) return 'no words';
  observations.add(classId, [studentId], {
    words,
    type,
    context,
    tags: [...tagIds],
    day: today(classId),
    work: assessmentId,
    competency: mapLineId && toCompetencyId(mapLineId),
    starter: starterId,
  });
  if (starterId) noteUse(starterId);
  return 'added';
}

/** Changes its words, type, context and tags. One from a reflection keeps its context, which is what keeps it out of every
    report. */
export function changeObservation(
  classId: ClassId,
  _studentId: StudentId,
  id: ObservationId,
  { text, type, context, tagIds }: NewStarter,
): Changed {
  const words = text.trim();
  if (!may(classId, 'edit')) return 'not allowed';
  if (!words) return 'no words';
  const now = layer().things.read(classId, 'observation', id);
  if (!now) return 'not found';
  const its = now.context === 'reflection' ? now.context : context;
  layer().observations.set(classId, id, { words, type, context: its, tags: [...tagIds] });
  return 'changed';
}

/** Adds a tag of the class's own. One it already has is used again. */
export function addTag(classId: ClassId, name: string): TagId | null {
  const tag = name.trim();
  if (!may(classId, 'edit') || !tag) return null;
  const had = ownTags(classId);
  if (!had.includes(tag)) {
    const tags = [...had, tag].sort((one, other) => one.localeCompare(other));
    layer().things.set(classId, 'class', classId, { tags });
  }
  return toTagId(`tag:${tag}`);
}

/** What is kept of a starter. A class's own tags stay with the class. */
export const keptStarter = ({ text, type, context, tagIds }: NewStarter) => ({
  words: text.trim(),
  type,
  context,
  tags: tagIds.filter(id => !id.startsWith('tag:')),
});

/** Adds a sentence starter, for all the teacher's classes. Null when it says nothing. */
export const addStarter = (starter: NewStarter): StarterId | null =>
  layer().own?.addStarter(keptStarter(starter))?.id ?? null;
