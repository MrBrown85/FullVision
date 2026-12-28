// The lines a teacher writes or ticks once for a class's comments: support, language goals and the closing sentence, kept
// with the class's report settings, and the late work line, which is the class's own.
import type { Fields } from '../data-api/check.ts';
import { fieldsOf } from '../data-api/check.ts';
import type { LineKind } from '../data-api/classLines.ts';
import { lineChanges } from '../data-api/classLines.ts';
import { may } from './access.ts';
import type { ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { keepSetup, keptSetup } from './reportSetup.ts';

export type { LineKind } from '../data-api/classLines.ts';

/** Changes only what `change` gives: the rest of the class's report setup stays. */
function save(classId: ClassId, change: (settings: Fields) => Fields): boolean {
  if (!may(classId, 'edit')) return false;
  const all = keptSetup(classId);
  const settings = fieldsOf(all['commentSettings']);
  keepSetup(classId, { ...all, commentSettings: { ...settings, ...change(settings) } });
  return true;
}

/** Ticks a line for the class, or takes the tick off. */
export const tickLine = (classId: ClassId, kind: LineKind, line: string, isOn: boolean): boolean =>
  save(classId, settings => lineChanges.tick(settings, kind, line, isOn));

/** Adds a line of the teacher's own, ticked. */
export const addLine = (classId: ClassId, kind: LineKind, text: string): boolean =>
  save(classId, settings => lineChanges.add(settings, kind, text));

/** One student's line in one report. 'none' leaves the sentence out for them. */
export const pickLine = (
  classId: ClassId,
  kind: LineKind,
  studentId: StudentId,
  report: number,
  line: string,
): boolean => save(classId, settings => lineChanges.pick(settings, kind, studentId, report, line));

export const saveClosing = (classId: ClassId, closing: string): boolean => save(classId, () => ({ closing }));

export function saveLateLine(classId: ClassId, line: string): boolean {
  if (!may(classId, 'edit')) return false;
  layer().things.set(classId, 'class', classId, { lateWork: line || null });
  return true;
}
