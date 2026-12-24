// Each student on Class Settings' Student Page: whether they see their overall grade, whether their page is paused, and
// what they have done on it. What they have opened is not here, until Colin decides that a teacher sees it.
import { may } from './access.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, numberOf, oneOf, textOf } from './check.ts';
import type { ClassId, StudentId } from './ids.ts';
import { toStudentId } from './ids.ts';
import './layer.ts';
import { getAssessments } from '../shared/data-assessments.ts';
import {
  effectiveShowOverallGrade,
  getQuestionsWaiting,
  getStudentPageOptions,
  loadStudentPageOptions,
  setStudentPageOptions,
  studentPageOptionsOffered,
} from '../shared/data-reflect.ts';
import { getStudents } from '../shared/data-roster.ts';
import { sortStudents } from '../shared/data-shape-upgrades.ts';
import { getCourseSubmissions } from '../shared/data-student-work.ts';
import { Questionnaires } from '../shared/questionnaires.ts';

/** A student's own overall grade setting, over the class's. */
export type OwnGrade = 'class' | 'show' | 'hide';

export interface WaitingQuestion {
  readonly words: string;
  /** The piece it is about, or ''. */
  readonly piece: string;
  /** The moment it was sent. */
  readonly sent: string;
}

interface AnsweredCount {
  readonly answered: number;
  readonly of: number;
}

export interface PageStudent {
  readonly id: StudentId;
  readonly firstName: string;
  /** "Rowan Fairweather" */
  readonly name: string;
  readonly lastName: string;
  readonly grade: OwnGrade;
  /** Whether they see it, all told. */
  readonly seesGrade: boolean;
  readonly isPaused: boolean;
  /** Pieces sent, a revision counted once, and how many of them late. */
  readonly sent: number;
  readonly late: number;
  readonly questions: readonly WaitingQuestion[];
  /** Of the reflections students see now. Null until they have been read. */
  readonly reflections: AnsweredCount | null;
}

/** Each student's newest version of each piece they sent. */
function newestSent(classId: ClassId): readonly Readonly<Record<string, unknown>>[] {
  const newest = new Map<string, Readonly<Record<string, unknown>>>();
  for (const sent of listOf(fieldsOf(getCourseSubmissions(classId))['submissions']).map(fieldsOf)) {
    const key = `${textOf(sent['enrollment_id'])}|${textOf(sent['assessment_id'])}`;
    const version = (each: Readonly<Record<string, unknown>> | undefined) => numberOf(each?.['version']) ?? 1;
    if (!newest.has(key) || version(sent) > version(newest.get(key))) newest.set(key, sent);
  }
  return [...newest.values()];
}

function questionsOf(classId: ClassId, studentId: StudentId): readonly WaitingQuestion[] {
  const pieces = listOf(getAssessments(classId)).map(fieldsOf);
  return listOf(getQuestionsWaiting(classId, studentId))
    .map(fieldsOf)
    .map(row => ({
      words: textOf(row['follow_up'] && !row['follow_up_answer'] ? row['follow_up'] : row['question']),
      piece: textOf(pieces.find(({ id }) => id === row['assessment_id'])?.['title']),
      sent: textOf(row['sent_at']),
    }));
}

/** Whether students see a reflection today. */
const isShown = (asked: Readonly<Record<string, unknown>>): boolean =>
  Questionnaires.visible({
    is_on: Boolean(asked['is_on']),
    opens_on: textOf(asked['opens_on']) || null,
    closes_on: textOf(asked['closes_on']) || null,
  });

/** By last name. */
export const readPageStudents = kept((classId: ClassId): readonly PageStudent[] => {
  const options = fieldsOf(getStudentPageOptions(classId));
  const sent = newestSent(classId);
  const asked = Questionnaires.loaded(classId)
    ? Questionnaires.list(classId)
        .map(fieldsOf)
        .filter(isShown)
        .map(each => listOf(each['answered']))
    : null;
  return sortStudents([...listOf(getStudents(classId))], 'lastName').map(row => {
    const student = fieldsOf(row);
    const id = toStudentId(student['id']);
    const own = fieldsOf(options[id]);
    const [firstName, lastName] = [
      textOf(student['preferred']).trim() || textOf(student['firstName']).trim(),
      textOf(student['lastName']).trim(),
    ];
    const pieces = sent.filter(piece => piece['enrollment_id'] === id);
    return {
      id,
      firstName: firstName || lastName,
      name: `${firstName} ${lastName}`.trim(),
      lastName,
      grade: oneOf(own['show_overall_grade'], ['show', 'hide']) ?? 'class',
      seesGrade: effectiveShowOverallGrade(classId, id),
      isPaused: Boolean(own['paused_at']),
      sent: pieces.length,
      late: pieces.filter(piece => piece['is_late']).length,
      questions: questionsOf(classId, id),
      reflections: asked && { answered: asked.filter(ids => ids.includes(id)).length, of: asked.length },
    };
  });
});

/** Whether the server can keep a student's own settings. False until `askForOptions` has answered. */
export const mayChangeStudents = kept(
  (classId: ClassId): boolean => may(classId, 'manage') && Boolean(studentPageOptionsOffered(classId)),
);

/** Reads the students' own settings and the class's reflections. */
export async function askForOptions(classId: ClassId): Promise<void> {
  await Promise.all([loadStudentPageOptions(classId), Questionnaires.loaded(classId) || Questionnaires.load(classId)]);
  noteChoice();
}

export type StudentChange = { readonly grade: OwnGrade } | { readonly isPaused: boolean };

/** Shows at once. One the server refuses goes back, and only the sync dot says so. */
export function changeStudents(classId: ClassId, ids: readonly StudentId[], change: StudentChange): void {
  if (!ids.length || !may(classId, 'manage')) return;
  const asked = 'grade' in change ? { show_overall_grade: change.grade } : { paused: change.isPaused };
  setStudentPageOptions(classId, [...ids], asked, crypto.randomUUID()).then(noteChoice, noteChoice);
  noteChoice();
}
