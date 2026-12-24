// What is set on each competency for one student: the teacher's goal, and what the student says of themselves in it.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import { holdSave } from './heldSave.ts';
import type { ClassId, CompetencyId, StudentId } from './ids.ts';
import { competencyIdNow, studentIdNow, toCompetencyId } from './ids.ts';
import './layer.ts';
import { getSections } from '../shared/data-learning-map.ts';
import {
  getGoalDates,
  getGoals,
  getReflections,
  saveGoals,
  saveReflections,
  setGoalDate,
} from '../shared/data-student-records.ts';
import { readStudents } from './students.ts';

/** A goal, and the moment it was set. */
export interface Goal {
  readonly text: string;
  /** '' when it isn't known. */
  readonly at: string;
}

export interface CompetencyGoal {
  readonly id: CompetencyId;
  /** Null with none. */
  readonly goal: Goal | null;
  /** The student's own words, '' for none, and how confident they are: 1 Beginning to 4 Leading, 0 for not said. */
  readonly words: string;
  readonly confidence: number;
  readonly reflectedAt: string;
}

/** The goal just taken off. No read has it, and Undo can still bring it back, with its date. */
let taken: { readonly student: StudentId; readonly competency: CompetencyId; readonly drop: () => boolean } | null =
  null;

const isTaken = (studentId: StudentId, id: string): boolean =>
  taken !== null && studentIdNow(taken.student) === studentId && competencyIdNow(taken.competency) === id;

/** Each of the class's competencies, in its order. */
export const readGoals = kept((classId: ClassId, studentId: StudentId): readonly CompetencyGoal[] => {
  const goals = fieldsOf(fieldsOf(getGoals(classId))[studentId]);
  const dates = fieldsOf(fieldsOf(getGoalDates(classId))[studentId]);
  const said = fieldsOf(fieldsOf(getReflections(classId))[studentId]);
  return listOf(getSections(classId)).map(section => {
    const id = textOf(fieldsOf(section)['id']);
    const { text, confidence, date } = fieldsOf(said[id]);
    const goal = textOf(goals[id]);
    return {
      id: toCompetencyId(id),
      goal: goal.trim() && !isTaken(studentId, id) ? { text: goal, at: textOf(dates[id]) } : null,
      words: textOf(text),
      confidence: numberOf(confidence) ?? 0,
      reflectedAt: textOf(date),
    };
  });
});

/** The data layer has these two saves only on `window.v2` (shared/data-rpc-wrappers.ts). The outbox sends them, and the
 * sync dot says if it can't. */
function send(save: 'saveGoal' | 'saveReflection', ...said: readonly unknown[]): void {
  const how = fieldsOf(Reflect.get(window, 'v2'))[save];
  if (typeof how !== 'function') return;
  const sent: unknown = Reflect.apply(how, undefined, said);
  Promise.resolve(sent).catch(() => {});
}

/** The ids they go by now. Null when the student or the competency is gone, or the teacher may not change them. */
function placeOf(classId: ClassId, studentId: StudentId, id: CompetencyId) {
  const [student, competency] = [studentIdNow(studentId), competencyIdNow(id)];
  const isKnown =
    readStudents(classId, 'lastName').some(each => each.id === student) &&
    listOf(getSections(classId)).some(section => fieldsOf(section)['id'] === competency);
  return may(classId, 'edit') && isKnown ? { student, competency } : null;
}

/** Sets the goal, or with null takes it off. False when it can't be. */
export function setGoal(classId: ClassId, studentId: StudentId, id: CompetencyId, goal: Goal | null): boolean {
  const place = placeOf(classId, studentId, id);
  if (!place) return false;
  const { student, competency } = place;
  if (isTaken(student, competency)) {
    taken?.drop(); // this one is newer
    taken = null;
  }
  const all = fieldsOf(getGoals(classId));
  const text = goal?.text.trim() ?? '';
  saveGoals(classId, { ...all, [student]: { ...fieldsOf(all[student]), [competency]: text } });
  setGoalDate(classId, student, competency, text ? goal?.at || new Date().toISOString() : null);
  send('saveGoal', student, competency, text);
  return true;
}

/** Takes a goal off every screen. It is saved when its message goes (heldSave.ts, `sendHeld`). Answers with the way to put
 * it back as it was, or null when it can't be taken off. */
export function takeOffGoal(classId: ClassId, studentId: StudentId, id: CompetencyId): (() => void) | null {
  const place = placeOf(classId, studentId, id);
  if (!place) return null;
  const drop = holdSave(() => {
    setGoal(classId, studentId, id, null);
    taken = null;
    noteChoice();
  });
  taken = { ...place, drop };
  noteChoice();
  return () => {
    if (!drop()) return;
    taken = null;
    noteChoice();
  };
}

/** The student's own words on a competency, as the teacher enters them, with how confident they are: 0 for not said. */
export function setReflection(
  classId: ClassId,
  studentId: StudentId,
  id: CompetencyId,
  { words, confidence }: Pick<CompetencyGoal, 'words' | 'confidence'>,
): boolean {
  const place = placeOf(classId, studentId, id);
  if (!place) return false;
  const { student, competency } = place;
  const all = fieldsOf(getReflections(classId));
  const said = { confidence, text: words.trim(), date: new Date().toISOString() };
  saveReflections(classId, { ...all, [student]: { ...fieldsOf(all[student]), [competency]: said } });
  send('saveReflection', student, competency, said.text, confidence || null);
  return true;
}
