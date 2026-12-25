// The Core Competencies in a student's own words, by reporting term: the step they choose, what they say and their goal.
// It is the student's self-assessment and never a grade. What the teacher enters for them stands over what they sent.
import { may } from './access.ts';
import { kept } from './changes.ts';
import { fieldsOf, listOf, numberOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { studentIdNow } from './ids.ts';
import './layer.ts';
import { coreSelfTerm } from '../shared/core-self.ts';
import { CORE_COMPETENCIES } from '../shared/constants.ts';
import { getAssignedAssessments } from '../shared/data-assessments.ts';
import { getScores } from '../shared/data-shape-upgrades.ts';
import { getCoreSelf, saveCoreSelfAssessment } from '../shared/data-student-records.ts';
import { StudentVoice } from '../shared/student-voice.ts';
import { readStudents } from './students.ts';

/** What is chosen and written, without when. */
export interface SelfSaid {
  /** 1 Beginning to 4 Leading, 0 for none. */
  readonly step: number;
  readonly words: string;
  readonly goal: string;
}

export interface SelfAssessment extends SelfSaid {
  readonly at: string;
}

export interface CoreSelf {
  /** "COM". */
  readonly id: string;
  readonly name: string;
  /** "Communication". */
  readonly group: string;
  /** As the teacher entered it. */
  readonly entered: SelfAssessment | null;
  /** As the student sent it. */
  readonly sent: SelfAssessment | null;
  /** The scored assessments tagged with it. */
  readonly tagged: number;
}

export interface CoreTerm {
  readonly number: number;
  readonly name: string;
}

export interface CoreSelves {
  /** The term shown: null in a class with none. */
  readonly term: { readonly number: number; readonly name: string; readonly ends: string } | null;
  readonly terms: readonly CoreTerm[];
  readonly cores: readonly CoreSelf[];
}

function assessmentIn(value: unknown): SelfAssessment | null {
  if (!value) return null;
  const { level, text, goal, at, date } = fieldsOf(value);
  const made = {
    step: numberOf(level) ?? 0,
    words: textOf(text),
    goal: textOf(goal),
    at: textOf(at) || textOf(date),
  };
  return made.step || made.words || made.goal ? made : null;
}

/** `chosen`: a term's number, or null for today's. */
function termOf(classId: ClassId, chosen: number | null) {
  const found = coreSelfTerm(classId, chosen, null);
  const named = (value: unknown) => {
    const { ordinal, label, ends_on: ends } = fieldsOf(value);
    const number = numberOf(ordinal) ?? 0;
    return { number, name: textOf(label) || `Term ${number}`, ends: textOf(ends) };
  };
  return { key: found.key, term: found.pick ? named(found.pick) : null, terms: listOf(found.terms).map(named) };
}

function taggedWith(classId: ClassId, studentId: StudentId, core: string): number {
  const scores = listOf(fieldsOf(getScores(classId))[studentId]).map(fieldsOf);
  const scored = new Set(scores.filter(({ score }) => (numberOf(score) ?? 0) > 0).map(each => each['assessmentId']));
  return listOf(getAssignedAssessments(classId))
    .map(fieldsOf)
    .filter(piece => scored.has(piece['id']) && listOf(piece['coreCompetencyIds']).includes(core)).length;
}

/** `term`: its number, or '' for today's. */
export const readCoreSelves = kept((classId: ClassId, studentId: StudentId, chosen: string): CoreSelves => {
  const { key, term, terms } = termOf(classId, numberOf(chosen));
  const entered = fieldsOf(fieldsOf(fieldsOf(getCoreSelf(classId))[studentId])[key]);
  const sent =
    term && StudentVoice.loaded(classId)
      ? fieldsOf(StudentVoice.coreSelf(StudentVoice.entries(classId, studentId), term.number))
      : {};
  return {
    term,
    terms,
    cores: CORE_COMPETENCIES.map(({ id, label, group }) => ({
      id,
      name: label,
      group,
      entered: assessmentIn(entered[id]),
      sent: assessmentIn(sent[id]),
      tagged: taggedWith(classId, studentId, id),
    })),
  };
});

/** Saves what the teacher entered for one term, or with null takes it off, and what the student sent stands again. False
 * when it can't be. */
export function setSelfAssessment(
  classId: ClassId,
  studentId: StudentId,
  at: { readonly term: number | null; readonly core: string },
  entered: SelfSaid | null,
): boolean {
  const student = studentIdNow(studentId);
  const isKnown =
    readStudents(classId, 'lastName').some(({ id }) => id === student) &&
    CORE_COMPETENCIES.some(({ id }) => id === at.core);
  if (!may(classId, 'edit') || !isKnown) return false;
  const { key } = termOf(classId, at.term);
  const entry = entered && { level: entered.step || null, text: entered.words, goal: entered.goal };
  saveCoreSelfAssessment(classId, student, key, at.core, entry);
  return true;
}
