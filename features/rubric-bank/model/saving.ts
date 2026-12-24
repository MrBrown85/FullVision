// Saving a rubric that may have scores on it, here and in the classes with a copy. A change that moves grades asks first,
// with how many students', and can be undone (docs/decisions/2026-12-23-how-the-other-pages-work.md, Assignments 5 to 7).
import { may } from '../../../data-api/access.ts';
import type { ChangeId, ClassId, RowId } from '../../../data-api/ids.ts';
import type { LinkedRubricChange } from '../../../data-api/linkedRubrics.ts';
import { makeRubricChange } from '../../../data-api/linkedRubrics.ts';
import { movesGrades } from '../../../data-api/rubricMoves.ts';
import { copyRubric, saveRubricBehind } from '../../../data-api/rubricSave.ts';
import { isSame } from '../../../data-api/same.ts';
import { remember } from '../../../data-api/undo.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import {
  freeName,
  readRowsScored,
  readRubricUses,
  readStudentsScored,
  readWholeRubric,
} from '../../../data-api/wholeRubric.ts';
import { counted, listed } from './labels.ts';

/** What the page says of it, with the way back where there is one. */
export interface RubricTold {
  readonly words: string;
  readonly change: ChangeId | null;
}

export interface RubricQuestion {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
}

/** Before the levels of a scored rubric change. The answer can also be a copy, for new work. */
export function askLevels(classId: ClassId, was: WholeRubric, now: WholeRubric): RubricQuestion | null {
  const students = isSame(was.levels, now.levels) ? 0 : readStudentsScored(classId, was.id);
  if (!students) return null;
  const who = `${counted(students, 'student')} ${students === 1 ? 'is' : 'are'}`;
  return {
    title: 'Change the Levels?',
    message: `${who} scored on “${was.name}”. Their scores show under the nearest level. To keep this one as it is, save a copy for new work.`,
    yes: 'Change the Levels',
  };
}

/** Before a change that moves grades already given. Null for none. */
export function askGrades(classId: ClassId, was: WholeRubric, now: WholeRubric): RubricQuestion | null {
  const students = movesGrades(was, now) ? readStudentsScored(classId, was.id) : 0;
  if (!students) return null;
  const work = counted(readRubricUses(classId, was.id).length, 'assessment');
  const canUndo = dropsScores(classId, was, now) ? '' : ' You can undo it.';
  return {
    title: 'Change How This Counts?',
    message: `“${was.name}” has scores for ${counted(students, 'student')} on ${work}. This changes students’ grades.${canUndo}`,
    yes: 'Save Changes',
  };
}

/** A row students are scored on is gone, and its scores with it. */
function dropsScores(classId: ClassId, was: WholeRubric, now: WholeRubric): boolean {
  const scored = readRowsScored(classId, was.id);
  return was.rows.some(row => scored[row.id] && !now.rows.some(({ id }) => id === row.id));
}

/** Saves it, new or changed. Undo is offered where grades moved, unless scores went with a row. */
export function rubricSaved(classId: ClassId, now: WholeRubric): RubricTold | null {
  const was = readWholeRubric(classId, now.id);
  if (!may(classId, 'edit')) return null;
  const moves = was !== null && askGrades(classId, was, now) !== null && !dropsScores(classId, was, now);
  saveRubricBehind(classId, now);
  if (!moves) return null;
  const change = remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => readWholeRubric(classId, was.id) !== null,
    takeBack: () => {
      saveRubricBehind(classId, was);
      return () => {
        saveRubricBehind(classId, now);
        return true;
      };
    },
  });
  return { words: `Changed how “${now.name}” counts.`, change };
}

/** Leaves the scored one as it was, and saves what was written as another. */
export function savedAsCopy(classId: ClassId, now: WholeRubric): WholeRubric {
  const { rubric } = copyRubric(now, freeName(classId, now.name));
  saveRubricBehind(classId, rubric);
  return rubric;
}

/** A new name. False for an empty one, or one another rubric has. */
export function renamed(classId: ClassId, rubric: WholeRubric, name: string): boolean {
  const next = name.trim();
  if (next === rubric.name) return true;
  const isTaken = freeName(classId, next) !== next && next.toLowerCase() !== rubric.name.trim().toLowerCase();
  if (!next || isTaken || !may(classId, 'edit')) return false;
  saveRubricBehind(classId, { ...rubric, name: next });
  return true;
}

/** Under a class's changes. */
export const linkedNotes = ({ keeps, moved }: LinkedRubricChange): readonly string[] => [
  ...(keeps.length ? [`Its own ${listed(keeps)} stays as it is.`] : []),
  ...(moved ? [`This changes the grades of ${counted(moved, 'student')} there.`] : []),
];

export const removalWords = (name: string, students: number): string =>
  `Also remove “${name}” and drop its scores from ${counted(students, 'student')}`;

export interface ChosenChange {
  readonly change: LinkedRubricChange;
  /** Scored rows the teacher ticked to go too. */
  readonly removed: readonly RowId[];
}

/** Makes the same change in each class chosen. */
export function updatedElsewhere(classId: ClassId, chosen: readonly ChosenChange[]): RubricTold | null {
  if (!chosen.length) return null;
  const backs = chosen.map(({ change, removed }) => makeRubricChange(change, removed));
  const words = `Updated the rubric in ${listed(chosen.map(({ change }) => change.copy.className))}.`;
  if (backs.includes(null)) return { words, change: null };
  const change = remember({
    classId,
    cell: null,
    isApart: true,
    stands: () => true,
    takeBack: () => {
      for (const back of backs) back?.();
      return () => false;
    },
  });
  return { words, change };
}
