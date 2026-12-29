// A piece of work's rubric in the shape its shared rules read (shared/rubric-scale.ts, shared/rubric-checks.ts).
import type { CheckId } from './ids.ts';
import { toCheckId, toRowId } from './ids.ts';
import { kept } from './changes.ts';
import type { AssessmentId, ClassId, RowId, RubricId } from './ids.ts';
import { layer } from './parts.ts';

interface Check {
  readonly id: CheckId;
  readonly level: number;
  readonly label: string;
  readonly displayOrder: number;
}

interface RubricRow {
  readonly id: RowId;
  readonly name: string;
  /** What each level says. */
  readonly words: Readonly<Record<number, string>>;
  readonly competencies: readonly string[];
  readonly checks: Check[];
  readonly comments: readonly { readonly level: number; readonly text: string }[];
}

export interface WorkRubric {
  readonly id: RubricId;
  readonly name: string;
  readonly style: 'standard' | 'advanced' | 'single_point';
  /** Its own levels. Empty: the four every class has. */
  readonly scale: { k: number; name: string; level: number; mod: number }[];
  readonly rows: readonly RubricRow[];
  readonly comments: readonly string[];
}

/** Null when it is not in the class. */
export const readRubric = kept((classId: ClassId, id: RubricId): WorkRubric | null => {
  const rubric = layer().rubrics.read(classId, id);
  if (!rubric) return null;
  return {
    id: rubric.id,
    name: rubric.name,
    style: rubric.style,
    scale: (rubric.levels ?? []).map(({ k, name, level, sign }) => ({ k, name, level, mod: sign })),
    rows: rubric.rows.map(row => ({
      id: toRowId(row.origin),
      name: row.name || 'Criterion',
      words: row.words,
      competencies: row.competencies,
      checks: row.boxes.map(({ origin, level, label }, displayOrder) => ({
        id: toCheckId(origin),
        level,
        label,
        displayOrder,
      })),
      comments: row.comments,
    })),
    comments: rubric.comments,
  };
});

/** The rubric a piece of work is on. Null: it has none, or none with a row. */
export const rubricOf = kept((classId: ClassId, assessmentId: AssessmentId): WorkRubric | null => {
  const id = layer().work.read(classId, assessmentId)?.rubric;
  const rubric = id ? readRubric(classId, id) : null;
  return rubric?.rows.length ? rubric : null;
});
