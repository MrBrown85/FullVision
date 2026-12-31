// A class as it would be with some edits made. The same edits then save it (`layer().changes.add`), so what a teacher is
// told of a change and what the change does can't differ. Nothing is saved, sent or told.
import { openAssessments } from '../layer/assessments.ts';
import type { MarkState, ThingEdit } from '../layer/change.ts';
import { partKey, placeKey } from '../layer/change.ts';
import type { Changes } from '../layer/changes.ts';
import type { Fields } from '../layer/fields.ts';
import { openProgress } from '../layer/progress.ts';
import { openRubrics } from '../layer/rubrics.ts';
import { openTeams } from '../layer/teams.ts';
import { editsOf, openThings } from '../layer/things.ts';
import { may } from './access.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';

export type Edits = readonly ThingEdit[];
type Layer = ReturnType<typeof layer>;

/** Edits to the class's own settings. */
export const classEdits = (classId: ClassId, puts: Partial<Fields<'class'>>): Edits => editsOf('class', classId, puts);

/** Saves them as one change. False when the class isn't theirs to change. */
export function saveEdits(classId: ClassId, edits: Edits): boolean {
  if (!may(classId, 'manage')) return false;
  if (edits.length) layer().changes.add(classId, edits);
  return true;
}

const refuse = (): never => {
  throw new Error('A class as it would be is only read.');
};

function laidOver(changes: Changes, classId: ClassId, edits: Edits): Changes {
  const laid = new Map<string, MarkState>();
  for (const edit of edits) {
    const key = placeKey(edit);
    const was = laid.get(key) ?? changes.read(classId, key);
    laid.set(key, { ...was, parts: { ...was.parts, [partKey(edit)]: edit } });
  }
  const isIt = (id: ClassId): boolean => id === classId;
  return {
    ...changes,
    read: (id, key) => (isIt(id) && laid.get(key)) || changes.read(id, key),
    keys: id => (isIt(id) ? [...new Set([...changes.keys(id), ...laid.keys()])] : changes.keys(id)),
    add: refuse,
    undo: refuse,
  };
}

export function asIf(classId: ClassId, edits: Edits): Layer {
  const now = layer();
  const changes = laidOver(now.changes, classId, edits);
  const newId = (): string => crypto.randomUUID();
  const things = openThings(changes);
  const rubrics = openRubrics({ changes, things, newId });
  const teams = openTeams({ changes, things });
  return {
    ...now,
    changes,
    things,
    rubrics,
    teams,
    work: openAssessments({ changes, things, rubrics, teams, newId, today: now.today }),
    progress: openProgress({ changes, things, now: () => new Date() }),
  };
}
