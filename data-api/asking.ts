// What students ask of the teacher: a question on their feedback, in any of the teacher's classes, and to work together.
import { readAssessments } from './assessments.ts';
import { kept, noteChoice } from './changes.ts';
import { fieldsOf, listOf, textOf } from './check.ts';
import { readClass } from './classes.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { toAssessmentId, toClassId, toStudentId } from './ids.ts';
import './layer.ts';
import { getQuiz } from '../shared/data-quizzes.ts';
import { getQuestionsWaiting, getReflectOnFeedback } from '../shared/data-reflect.ts';
import { readTeamsAsking } from '../shared/data-teams.ts';
import '../shared/data-teams-live.ts';
import '../shared/team-groups.ts';
import '../shared/data-teams-demo.ts';
import { formatShortDate } from '../shared/data-utilities.ts';
import { COURSES, courseDayOf } from '../shared/data.ts';
import { colourOf, readStudents } from './students.ts';

/** A question with no answer yet, in the student's own words. */
export interface StudentQuestion {
  readonly classId: ClassId;
  readonly className: string;
  readonly studentId: StudentId;
  readonly student: string;
  readonly initials: string;
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly words: string;
  /** "Nov 3", by the class's own day. */
  readonly day: string;
}

/** The oldest first. A follow-up after an answer waits again, in its own words. */
const questionsIn = kept((classId: ClassId): readonly StudentQuestion[] => {
  if (!getReflectOnFeedback(classId)) return [];
  const students = new Map<string, { id: StudentId; name: string; initials: string }>(
    readStudents(classId, 'lastName').map(({ id, name, initials }) => [id, { id, name, initials }]),
  );
  const titles = new Map<string, string>(readAssessments(classId).map(({ id, title }) => [id, title]));
  return listOf(getQuestionsWaiting(classId))
    .flatMap(row => {
      const asked = fieldsOf(row);
      const isFollowUp = Boolean(asked['follow_up']) && !asked['follow_up_answer'];
      const words = textOf(asked[isFollowUp ? 'follow_up' : 'question']);
      const at = (isFollowUp && textOf(asked['sense_now_at'])) || textOf(asked['sent_at']);
      const student = students.get(textOf(asked['enrollment_id']));
      const title = titles.get(textOf(asked['assessment_id']));
      if (!student || title === undefined || !words) return [];
      const own = {
        classId,
        className: readClass(classId)?.name ?? '',
        studentId: student.id,
        student: student.name,
        initials: student.initials,
        assessmentId: toAssessmentId(asked['assessment_id']),
        title,
        words,
        day: at && textOf(formatShortDate(courseDayOf(classId, at))),
      };
      return [{ own, at }];
    })
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(({ own }) => own);
});

/** This class's first, then those of the teacher's other classes in use. */
export const readEveryQuestion = kept((classId: ClassId): readonly StudentQuestion[] => {
  const others = Object.keys(COURSES)
    .map(toClassId)
    .filter(id => id !== classId && !readClass(id)?.archived);
  return [classId, ...others].flatMap(questionsIn);
});

/** Groups that students made themselves, waiting for the teacher's OK. */
/** One of a group that is asking, as the class list draws them. */
interface AskingMember {
  readonly initials: string;
  readonly colour: string;
}

export interface GroupsAsking {
  readonly assessmentId: AssessmentId;
  readonly title: string;
  readonly count: number;
  /** Up to three of the first group's members. */
  readonly members: readonly AskingMember[];
}

const asking = new Map<ClassId, readonly GroupsAsking[]>();

/** What was last read. */
export const readGroupsAsking = kept((classId: ClassId): readonly GroupsAsking[] => asking.get(classId) ?? []);

/** Asks the server who is waiting. A read that fails leaves the last. */
export async function lookForGroupsAsking(classId: ClassId): Promise<void> {
  const rows = listOf(await readTeamsAsking(classId)).map(fieldsOf);
  const found = rows.flatMap(({ assessmentId, title, groups }) => {
    const [first] = listOf(groups).map(fieldsOf);
    // A quiz is done alone.
    if (!first || fieldsOf(getQuiz(classId, textOf(assessmentId)))['quiz']) return [];
    const members = listOf(first['members'])
      .map(fieldsOf)
      .map(({ id, initials }) => ({ initials: textOf(initials), colour: colourOf(toStudentId(id)) }));
    const count = listOf(groups).length;
    return [{ assessmentId: toAssessmentId(assessmentId), title: textOf(title), count, members: members.slice(0, 3) }];
  });
  asking.set(classId, found);
  noteChoice();
}
