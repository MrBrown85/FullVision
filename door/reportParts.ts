// The parts of a class's printed report, for the sheet that says where each comes from.
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import { kept } from './changes.ts';
import { engine } from './commentEngine.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { keptSetup } from './reportSetup.ts';

interface ReportPart {
  readonly key: string;
  /** As it prints: the teacher's own name for it, when they gave one. */
  readonly name: string;
}

export interface ReportParts {
  readonly on: readonly ReportPart[];
  readonly off: readonly ReportPart[];
}

const partsOf = (rows: unknown): ReportParts['on'] =>
  listOf(rows)
    .map(fieldsOf)
    .map(({ key, name }) => ({ key: textOf(key), name: textOf(name) }));

export const readReportParts = kept((classId: ClassId): ReportParts => {
  const { on, off } = engine().reportParts(classId, keptSetup(classId));
  return { on: partsOf(on), off: partsOf(off) };
});

/** The questionnaires a report's self-assessment reads, by title. */
export const readReflections = kept((classId: ClassId): readonly string[] => {
  const forms = layer().forms.list(classId);
  const titles = forms
    .flatMap(form => [form, ...(form.checkIn ? [form.checkIn] : [])])
    .map(({ kind, title }) => (kind === 'core_reflection' || kind === 'goal_checkin' ? title : ''));
  return [...new Set(titles.filter(Boolean))];
});
