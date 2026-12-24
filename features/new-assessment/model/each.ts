// Grade Individually: the rows of pair or group work graded for each student, on the form and as it is saved. The words are
// today's (teacher/assign-form-each-save.ts).
import type { Fields } from '../../../data-api/check.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import type { RowSetting, RowsSet } from '../../../data-api/eachStudent.ts';
import { backToGroup, readEachRows } from '../../../data-api/eachStudent.ts';
import type { ClassId, RowId, StudentId } from '../../../data-api/ids.ts';
import { toRowId } from '../../../data-api/ids.ts';
import { readStudents } from '../../../data-api/students.ts';
import type { WholeRubric } from '../../../data-api/wholeRubric.ts';
import type { AssessmentForm } from './form.ts';
import type { SaveQuestion } from './questions.ts';
import { MOVES_GRADES } from './questions.ts';
import { chosenRubric } from './rubricChosen.ts';

export interface EachTick {
  readonly id: RowId;
  readonly name: string;
  readonly isOn: boolean;
  /** As it was before the teacher ticked anything. */
  readonly was: boolean;
}

/** Only pair or group work scored by levels has rows to grade for each student. */
export const hasEach = ({ draft }: AssessmentForm): boolean =>
  draft.together.way !== 'individual' && (draft.scoring === 'rubric' || draft.scoring === 'competencies');

/** The row a copy's row came from, or itself. */
function firstOf({ draft }: AssessmentForm, id: RowId): RowId {
  const from = draft.made?.from?.rows[id];
  return from ? toRowId(from) : id;
}

const savedOf = ({ classId, editing }: AssessmentForm) =>
  editing ? readEachRows(classId, editing.id) : { rows: [], owned: [], isKnown: true };

/** Each row with its tick: the rubric's, or the competencies' with none. A row the work already has keeps the work's own
    setting. Any other starts as its rubric has it. `written` is a rubric still being written on the form. */
export function eachTicks(form: AssessmentForm, written: WholeRubric | null = null): readonly EachTick[] {
  if (!hasEach(form)) return [];
  const { classId, draft } = form;
  const { rows, owned } = savedOf(form);
  const tick = (id: RowId, name: string, was: boolean) => ({ id, name, was, isOn: draft.each[id] ?? was });
  const rubric = draft.scoring === 'rubric' ? (written ?? chosenRubric(classId, draft)) : null;
  if (rubric)
    return rubric.rows.map(({ id, name, isEach }) => {
      const first = firstOf(form, id);
      return tick(id, name, owned.includes(first) ? rows.includes(first) : isEach);
    });
  return readChoosable(classId)
    .filter(({ id }) => draft.competencyIds.includes(id))
    .map(({ storedAs, name, code }) => {
      const id = toRowId(storedAs);
      return tick(id, name || code, rows.includes(id));
    });
}

/** The rows a save writes: each one changed, and each its rubric starts or a copy brings. */
export function eachSettings(form: AssessmentForm): readonly RowSetting[] {
  const { rows } = savedOf(form);
  return eachTicks(form)
    .filter(({ id, isOn }) => id in form.draft.each || (isOn && !rows.includes(id)))
    .map(({ id, isOn, was }) => ({ rowId: id, isEach: isOn, wasEach: was && firstOf(form, id) !== id }));
}

export const NOT_LOADED = 'This assessment’s rubric isn’t loaded yet, so this can’t be changed. Try again in a moment.';

/** Whether a row was ticked that can't be written now: the work's rubric isn't here. */
export function isEachHeld(form: AssessmentForm): boolean {
  const isSameRubric = form.draft.rubricId === form.first.rubricId;
  return hasEach(form) && isSameRubric && !savedOf(form).isKnown && Object.keys(form.draft.each).length > 0;
}

const joined = (list: readonly string[]): string =>
  list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : (list[0] ?? '');

function namesOf(classId: ClassId, ids: readonly StudentId[]): string {
  const students = readStudents(classId, 'lastName');
  const names = ids.map(id => students.find(student => student.id === id)?.name ?? 'A student');
  return joined(names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names);
}

/** Before rows go back to the group and a student's grade moves. `after` is the work as it will be saved, with its new
    groups. Null when no grade would. */
export function eachQuestion(form: AssessmentForm, after: Fields): SaveQuestion | null {
  const { classId, draft, first } = form;
  // Until the save, a copy's marks are on the rows it was copied from.
  const piece = draft.made?.from ? { ...after, rubricId: first.rubricId } : after;
  const back = eachTicks(form).flatMap(({ id, name, isOn }) => {
    if (isOn || !eachSettings(form).some(({ rowId }) => rowId === id)) return [];
    const moves = backToGroup(classId, piece, firstOf(form, id));
    if (!moves?.takes.length) return [];
    const has = moves.takes.length === 1 ? 'has' : 'have';
    const takes = `${namesOf(classId, moves.takes)} ${has} nothing on ${name} yet and will take the group’s ${joined(moves.held)} when you save.`;
    const apart = moves.apart.length
      ? ` ${namesOf(classId, moves.apart)} hold different marks on ${name}, so each keeps their own.`
      : '';
    return { name, words: takes + apart };
  });
  const [only] = back;
  if (!only) return null;
  return {
    title: back.length === 1 ? `Grade ${only.name} as a Group?` : 'Grade These Rows as a Group?',
    message: `On “${draft.title.trim() || first.title}”, ${back.map(({ words }) => words).join(' ')} ${MOVES_GRADES}`,
    yes: 'Grade as a Group',
  };
}

/** After the save. '' when no member's marks moved or were kept apart. */
export function eachWords(classId: ClassId, back: RowsSet['back'], ticks: readonly EachTick[]): string {
  const nameOf = (id: RowId) => ticks.find(tick => tick.id === id)?.name ?? 'this row';
  const taken = back.filter(({ takes }) => takes.length).map(({ rowId }) => nameOf(rowId));
  const again = taken.length ? [`${joined(taken)} ${taken.length > 1 ? 'are' : 'is'} graded as a group again.`] : [];
  const apart = back.flatMap(({ rowId, apart: ids }) => {
    if (!ids.length) return [];
    const keep = ids.length === 1 ? 'keeps their own mark' : 'keep their own marks';
    return `${namesOf(classId, ids)} ${keep} on ${nameOf(rowId)}.`;
  });
  return [...again, ...apart].join(' ');
}
