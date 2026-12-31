// What an observation can say of itself, and which are private.
import type { Starter, Tag } from './observations.ts';
import type { ClassObservation } from './classObservations.ts';
import type { ObservationId, StudentId } from './ids.ts';
import './layer.ts';
import { toStarterId, toTagId } from './ids.ts';
import { fieldsOf, listOf, oneOf, textOf } from './check.ts';
import { resolveTag } from '../shared/data-observations.ts';
import { cssColor } from '../shared/data-utilities.ts';
import { REFLECTION_OBS_CONTEXT, isPrivateObservation, obsTagColor } from '../shared/constants.ts';

/** Concerns and notes are private: they never print or go home. */
export const TYPES = ['strength', 'growth', 'concern', 'note'] as const;

export const CONTEXTS = ['whole-class', 'small-group', 'independent', 'presentation', 'discussion'] as const;

export const toTag = (key: string): Tag => ({
  id: toTagId(key),
  name: textOf(fieldsOf(resolveTag(key))['label']),
  colour: textOf(cssColor(obsTagColor(key))),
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

/** Never printed or sent home, and never on screen until the teacher asks: they may be sharing it. */
export const isPrivate = ({ type, isFromReflection }: Pick<ClassObservation, 'type' | 'isFromReflection'>): boolean =>
  isPrivateObservation({ sentiment: type, context: isFromReflection ? REFLECTION_OBS_CONTEXT : null });

/** One student's copy of a note. A note for several has one id. */
const noteKey = (note: { readonly id: ObservationId; readonly studentId: StudentId }): string =>
  `${note.studentId}|${note.id}`;

/** What a screen may be given of a note: no words while a private one waits for Show, so no screen can say them.
 * `uncovered`: the ones showing, by key. */
export function coverOf(
  note: Pick<ClassObservation, 'id' | 'studentId' | 'text' | 'type' | 'isFromReflection'>,
  uncovered: ReadonlySet<string>,
) {
  const key = noteKey(note);
  const isCovered = isPrivate(note) && !uncovered.has(key);
  return { key, isCovered, text: isCovered ? '' : note.text };
}
