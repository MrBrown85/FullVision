// A rubric to read, for the Mac: its levels across the top and each row's words under them.
import { readChoosable } from '../../../data-api/choosable.ts';
import type { ClassId, RowId } from '../../../data-api/ids.ts';
import { levelsOf } from '../../../data-api/rubricLevels.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import type { EachTick } from '../model/each.ts';
import { LABELS } from '../model/labels.ts';

interface RubricHead {
  readonly key: number;
  readonly name: string;
  /** Its number. '' on Single-Point. */
  readonly number: string;
  /** 1 to 4: its colour. */
  readonly tone: number;
}

interface RubricCell {
  readonly key: number;
  readonly words: string;
  readonly boxes: readonly string[];
}

interface RubricLine {
  readonly id: RowId;
  readonly name: string;
  readonly tags: readonly string[];
  /** Graded for each student. Null where that can't be. */
  readonly each: boolean | null;
  readonly cells: readonly RubricCell[];
}

export interface RubricLook {
  readonly name: string;
  readonly heads: readonly RubricHead[];
  readonly rows: readonly RubricLine[];
}

export function lookOf(classId: ClassId, rubric: WholeRubric, ticks: readonly EachTick[] = []): RubricLook {
  const levels = levelsOf(classId, rubric);
  const isSingle = rubric.style === 'single_point';
  const choosable = readChoosable(classId);
  return {
    name: rubric.name,
    heads: levels.map(({ k, name, tone }) => ({
      key: k,
      name: isSingle ? LABELS.proficientStandard : name,
      number: isSingle ? '' : String(k),
      tone,
    })),
    rows: rubric.rows.map(row => ({
      id: row.id,
      name: row.name,
      tags: choosable.filter(({ storedAs }) => row.tagIds.includes(storedAs)).map(({ name }) => name),
      each: ticks.find(({ id }) => id === row.id)?.isOn ?? null,
      cells: levels.map(({ k }) => ({
        key: k,
        words: row.words[k] ?? '',
        boxes:
          rubric.style === 'advanced' ? row.boxes.filter(({ level }) => level === k).map(({ label }) => label) : [],
      })),
    })),
  };
}
