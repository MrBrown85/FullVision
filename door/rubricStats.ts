// How a class has scored on a rubric so far, for the teacher alone. One level a student for each assessment, as its row
// has it. A + or − doesn't move the level, and Drafts and Excused students are left out.
import type { Held } from '../layer/change.ts';
import { number, whole } from '../layer/reads.ts';
import { levelRead } from '../layer/grades/scale.ts';
import { kept, noteChoice } from './changes.ts';
import { onPiece } from './classGrades.ts';
import { keepHere, readHere } from './device.ts';
import type { AssessmentId, ClassId, RowId, RubricId } from './ids.ts';
import { layer } from './parts.ts';
import { markOn } from './separate.ts';
import { everyone } from './students.ts';
import { readRubricUses, readWholeRubric } from './wholeRubric.ts';

/** How many at each level, 1 to 4. */
export type LevelTally = Readonly<Record<string, number>>;

export interface RubricStats {
  readonly scores: number;
  readonly assessments: number;
  readonly byRow: Readonly<Record<RowId, LevelTally>>;
  /** Each student's own level on the whole rubric, for one linked to no competency. Null for the rest. */
  readonly overall: LevelTally | null;
}

function tallied(levels: readonly number[]): LevelTally {
  const count = (level: number): number => levels.filter(each => each === level).length;
  return { 1: count(1), 2: count(2), 3: count(3), 4: count(4) };
}

const levelIn = (parts: readonly Held[], row: RowId): number => {
  const held = parts.find(({ part, criterion }) => part === 'level' && criterion === String(row));
  return number(whole(held?.put ?? null)?.['level']);
};

/** On the assessments given, of those that use the rubric. */
export const readRubricStats = kept(
  (classId: ClassId, rubricId: RubricId, only: readonly AssessmentId[]): RubricStats => {
    const isGiven = (id: AssessmentId): boolean => layer().work.read(classId, id)?.isDraft === false;
    const uses = readRubricUses(classId, rubricId)
      .map(({ id }) => id)
      .filter(id => isGiven(id) && (!only.length || only.includes(id)));
    const marked = uses.flatMap(assessmentId =>
      everyone(classId)
        .map(({ id: studentId }) => ({ classId, studentId, assessmentId }))
        .map(cell => ({ ...cell, parts: markOn(cell).parts }))
        .filter(({ parts }) => parts['status/']?.put !== 'excused'),
    );
    const rows = readWholeRubric(classId, rubricId)?.rows ?? [];
    const byRow = rows.map(({ id }): [RowId, LevelTally] => {
      return [id, tallied(marked.map(({ parts }) => levelIn(Object.values(parts), id)))];
    });
    const isCustom = rows.length > 0 && rows.every(({ tagIds }) => !tagIds.length);
    const overall = (isCustom ? marked : []).flatMap(({ studentId, assessmentId }) => {
      const level = onPiece(classId, assessmentId, null, (grades, piece) => grades.levelOn(studentId, piece));
      return level ? Math.max(1, levelRead(level)) : [];
    });
    return {
      scores: byRow.flatMap(([, tally]) => Object.values(tally)).reduce((sum, count) => sum + count, 0),
      assessments: uses.length,
      byRow: Object.fromEntries(byRow),
      overall: isCustom ? tallied(overall) : null,
    };
  },
);

const SHOWN = 'gb-rubric-bank-stats';

/** Whether the teacher sees them, for every rubric, on this device. */
export const readShowsStats = kept((): boolean => readHere(SHOWN) !== 'false');

export function setShowsStats(isOn: boolean): void {
  keepHere(SHOWN, String(isOn));
  noteChoice();
}

const chosenAt = (classId: ClassId): string => `gb-rubric-bank-chosen-${classId}`;

/** The rubric last looked at in the class, on this device. '' for none. */
export const readLastRubric = (classId: ClassId): string => readHere(chosenAt(classId)) ?? '';

export const keepLastRubric = (classId: ClassId, id: RubricId): void => keepHere(chosenAt(classId), id);
