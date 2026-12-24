// Saving a whole rubric, copying one, and moving an assessment's scores to a copy.
import { may } from './access.ts';
import { noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import type { AssessmentId, ChangeId, ClassId } from './ids.ts';
import { toRubricId } from './ids.ts';
import './layer.ts';
import { getRubrics, saveRubrics } from '../shared/data-rubrics.ts';
import { _writesEnabled } from '../shared/data-server-calls.ts';
import { _isUuid } from '../shared/data-utilities.ts';
import { Grader } from '../shared/grader.ts';
import { learnFrom } from './levelWording.ts';
import type { WholeRubric } from './wholeRubric.ts';
import { lastChange, remember } from './undo.ts';
import { readRowsScored, newBoxId, newRowId, newRubricId, toStored, toWhole } from './wholeRubric.ts';

/** Which part of the first each part of a copy came from, by the copy's own ids. */
export interface CopiedFrom {
  readonly rows: Readonly<Record<string, string>>;
  readonly boxes: Readonly<Record<string, string>>;
}

export interface RubricCopy {
  readonly rubric: WholeRubric;
  readonly from: CopiedFrom;
}

/** A copy with ids of its own, linked to nothing. */
export function copyRubric(rubric: WholeRubric, name: string): RubricCopy {
  const rows: Record<string, string> = {};
  const boxes: Record<string, string> = {};
  const copied = rubric.rows.map(row => {
    const id = newRowId();
    rows[id] = row.id;
    const ownBoxes = row.boxes.map(box => {
      const boxId = newBoxId();
      boxes[boxId] = box.id;
      return { ...box, id: boxId };
    });
    return { ...row, id, boxes: ownBoxes };
  });
  return { rubric: { ...rubric, id: newRubricId(), name, copyGroup: '', rows: copied }, from: { rows, boxes } };
}

/** Saves it, new or in place of the one with its id. It shows at once. Answers with what the server made of it, once it
    has: its ids. */
export async function saveRubric(classId: ClassId, rubric: WholeRubric): Promise<WholeRubric> {
  if (!may(classId, 'edit')) return rubric;
  const stored = toStored(rubric);
  const list = listOf(getRubrics(classId)).map(each => structuredClone(fieldsOf(each)));
  const isThere = list.some(each => each['id'] === rubric.id);
  const next = isThere
    ? list.map(each => (each['id'] === rubric.id ? { ...each, ...stored } : each))
    : [...list, stored];
  learnFrom(classId, rubric);
  const saving = saveRubrics(classId, next);
  noteChoice();
  const { rubrics, idMap } = await saving;
  const id = textOf(fieldsOf(idMap)[rubric.id]) || rubric.id;
  const saved = listOf(rubrics).find(each => fieldsOf(each)['id'] === id);
  return saved ? toWhole(saved) : { ...rubric, id: toRubricId(id) };
}

/** Moves an assessment's levels, comments and ticks from the rubric it was on to the copy now saved as `saved`. `copy` is
    the copy as it was sent, whose parts lead back to the first's. Nothing moves unless every row has the server's id:
    a save that failed leaves the scores where the server has them. */
export function moveScoresTo(classId: ClassId, id: AssessmentId, copy: RubricCopy, saved: WholeRubric): void {
  const isNamed = _isUuid(saved.id) && saved.rows.every(row => _isUuid(row.id));
  if (saved.rows.length !== copy.rubric.rows.length || (_writesEnabled() && !isNamed)) return;
  const criteria: Record<string, string> = {};
  const checks: Record<string, string> = {};
  copy.rubric.rows.forEach((row, at) => {
    const to = saved.rows[at];
    const from = copy.from.rows[row.id];
    if (!to || !from) return;
    criteria[from] = to.id;
    // Two boxes with the same words at a level are told apart by their order.
    const left = [...to.boxes];
    for (const box of row.boxes) {
      const place = left.findIndex(({ level, label }) => level === box.level && label === box.label);
      const [match] = place < 0 ? [] : left.splice(place, 1);
      const first = copy.from.boxes[box.id];
      if (match && first) checks[first] = match.id;
    }
  });
  if (Object.keys(criteria).length) Grader.moveToRubric(classId, id, { rubricId: String(saved.id), criteria, checks });
}

/** The same, with nothing waiting for the server: what uses it takes its lasting id when that comes. */
export const saveRubricBehind = (classId: ClassId, rubric: WholeRubric): void =>
  void saveRubric(classId, rubric).catch(() => {}); // the sync dot says so

/** Keeps a change to a rubric to take back, once it is saved. Not after a row added since has been scored: that score
    would go with it. */
export function undoRubric(classId: ClassId, was: WholeRubric): ChangeId | null {
  const stands = () => {
    const kept = was.rows.map(({ id }) => String(id));
    const scored = Object.entries(readRowsScored(classId, was.id));
    return scored.length > 0 && scored.every(([id, count]) => !count || kept.includes(id));
  };
  const takeBack = () => {
    saveRubricBehind(classId, was);
    return () => false;
  };
  remember({ classId, cell: null, stands, takeBack });
  return lastChange(classId);
}
