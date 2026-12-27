// Saving things that are edited together: a rubric with its rows and boxes, a quiz with its questions. Only what differs
// is sent, so two devices that changed different rows both keep their change.
import { isSame, placeKey } from './change.ts';
import type { Json, ThingEdit } from './change.ts';
import type { Changes } from './changes.ts';
import type { ThingName } from './fields.ts';
import type { ClassId } from './ids.ts';
import { editsOf, fieldsIn, isHere } from './things.ts';
import type { Making } from './things.ts';

type Named = Pick<Making<ThingName>, 'thing' | 'id'>;

/** The edits that leave the class with these as they are here, and without those of `had` that are not among them. */
export function editsTo(
  changes: Changes,
  classId: ClassId,
  wanted: readonly Making<ThingName>[],
  had: readonly Named[],
): readonly ThingEdit[] {
  const isWanted = ({ thing, id }: Named): boolean => wanted.some(each => each.thing === thing && each.id === id);
  const put = wanted.flatMap(({ thing, id, fields }) => {
    const kept = changes.read(classId, placeKey({ thing, id, part: 'here', put: true }));
    const now: Readonly<Record<string, unknown>> = fieldsIn(thing, kept);
    const isNew = !Object.keys(kept.parts).length;
    const differs = Object.entries(fields).filter(([field, value]) =>
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- both are a field's own value
      isNew ? value !== null : !isSame(now[field] as Json, value as Json),
    );
    return editsOf(thing, id, { ...(!isHere(kept) && { here: true }), ...Object.fromEntries(differs) });
  });
  const gone = had.filter(each => !isWanted(each)).flatMap(({ thing, id }) => editsOf(thing, id, { here: false }));
  return [...put, ...gone];
}
