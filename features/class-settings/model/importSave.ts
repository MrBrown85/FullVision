// Import Roster: saving what is ticked, and what it did, for the panel after it.
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { saveImport } from '../../../data-api/importRoster.ts';
import { nameSaid } from './importMatch.ts';
import type { Counts, ImportPlan } from './importPlan.ts';
import { blanksIn, countPlan, wantedOf } from './importPlan.ts';
import type { Blank } from './importWords.ts';

export interface Imported {
  readonly counts: Counts;
  readonly added: readonly { readonly id: StudentId; readonly name: string }[];
  readonly blanks: readonly (Blank & { readonly id: StudentId })[];
}

/** Null when it couldn't be saved. */
export function planSaved(classId: ClassId, plan: ImportPlan): Imported | null {
  const wanted = wantedOf(plan);
  const ids = saveImport(classId, wanted);
  if (!ids) return null;
  const added = wanted.added.flatMap((student, at) => {
    const id = ids[at];
    return id ? [{ id, name: nameSaid(student) }] : [];
  });
  const lines = plan.added.filter(({ isOn }) => isOn).map(({ student }) => student.line);
  const blanks = blanksIn(plan).flatMap(({ line, what, student }) => {
    const id = ids[lines.indexOf(line)];
    const missing: Blank['what'] = what === 'number' ? 'student number' : 'birthday';
    return id ? [{ id, name: nameSaid(student), what: missing }] : [];
  });
  return { counts: countPlan(plan), added, blanks };
}
