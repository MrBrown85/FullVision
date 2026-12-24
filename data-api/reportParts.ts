// The parts of a class's printed report, for the sheet that says where each comes from.
import { kept } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { engine } from './commentEngine.ts';
import type { ClassId } from './ids.ts';
import './layer.ts';
import { getReportConfig } from '../shared/data-term-ratings.ts';
import { Questionnaires } from '../shared/questionnaires.ts';

interface ReportPart {
  readonly key: string;
  /** As it prints: the teacher's own name for it, when they gave one. */
  readonly name: string;
}

export interface ReportParts {
  readonly on: readonly ReportPart[];
  readonly off: readonly ReportPart[];
}

const partsOf = (rows: unknown): readonly ReportPart[] =>
  listOf(rows)
    .map(fieldsOf)
    .map(({ key, name }) => ({ key: textOf(key), name: textOf(name) }));

export const readReportParts = kept((classId: ClassId): ReportParts => {
  const { on, off } = engine().reportParts(classId, getReportConfig(classId) ?? {});
  return { on: partsOf(on), off: partsOf(off) };
});

/** The questionnaires a report's self-assessment reads, by title. */
export const readReflections = kept((classId: ClassId): readonly string[] => {
  const titles = listOf(Questionnaires.list(classId))
    .map(fieldsOf)
    .filter(({ kind, archived_at }) => (kind === 'core_reflection' || kind === 'goal_checkin') && !archived_at)
    .map(({ title }) => textOf(title))
    .filter(Boolean);
  return [...new Set(titles)];
});
