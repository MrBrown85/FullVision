// The parts of a class's printed report, for the sheet that says where each comes from.
import { fieldsOf, listOf, textOf } from '../data-api/check.ts';
import type { ReportParts } from '../data-api/reportParts.ts';
import { kept } from './changes.ts';
import { engine } from './commentEngine.ts';
import type { ClassId } from './ids.ts';
import { layer } from './parts.ts';
import { keptSetup } from './reportSetup.ts';

export type { ReportParts } from '../data-api/reportParts.ts';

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
