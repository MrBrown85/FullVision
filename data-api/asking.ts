// What students ask of the teacher: a question on their feedback, in any of the teacher's classes, and to work together.
import { oldestFirst } from '../layer/when.ts';
import { readAssessments } from './assessments.ts';
import { kept } from './changes.ts';
import { readClass } from './classes.ts';
import { asking, lookForAsking } from './groupsAsking.ts';
import type { AssessmentId, ClassId, StudentId } from './ids.ts';
import { layer } from './parts.ts';
import { readStudents } from './students.ts';
import { shortDay } from './waiting.ts';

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

/** The oldest first. A follow-up after an answer waits again, in its own words. */
export const questionsIn = kept((classId: ClassId): readonly StudentQuestion[] => {
  const its = layer().things.read(classId, 'class', classId);
  if (!its?.studentPage || !its.reflect) return [];
  const students = new Map(readStudents(classId, 'lastName').map(student => [student.id, student]));
  const titles = new Map(readAssessments(classId).map(({ id, title }) => [id, title]));
  return layer()
    .feedback.list(classId)
    .flatMap(({ isWaiting, student: by, work, question, sentAt, followUp, followUpAnswer, followUpAt }) => {
      const student = by && students.get(by);
      const title = work ? titles.get(work) : undefined;
      const isFollowUp = Boolean(followUp) && !followUpAnswer;
      const words = (isFollowUp ? followUp : question) ?? '';
      if (!isWaiting || !student || !work || title === undefined || !words) return [];
      return [{ student, work, title, words, at: (isFollowUp && followUpAt) || sentAt }];
    })
    .sort((one, other) => oldestFirst(one.at, other.at))
    .map(({ student, work, title, words, at }) => ({
      classId,
      className: readClass(classId)?.name ?? '',
      studentId: student.id,
      student: student.name,
      initials: student.initials,
      assessmentId: work,
      title,
      words,
      day: shortDay(classId, at),
    }));
});

/** This class's first, then those of the teacher's other classes in use. */
export const readEveryQuestion = kept((classId: ClassId): readonly StudentQuestion[] => {
  const others = layer()
    .classes.read()
    .filter(({ id, isArchived }) => id !== classId && !isArchived);
  return [classId, ...others.map(({ id }) => id)].flatMap(questionsIn);
});

export const readGroupsAsking = kept((classId: ClassId): readonly GroupsAsking[] => {
  const students = new Map(readStudents(classId, 'lastName').map(student => [student.id, student]));
  const all = asking(classId);
  return [...new Set(all.map(({ work }) => work))].flatMap((id: AssessmentId) => {
    const title = layer().work.read(classId, id)?.title;
    const groups = all.filter(({ work }) => work === id);
    if (title === undefined) return [];
    const members = (groups[0]?.members ?? []).flatMap(member => students.get(member) ?? []);
    const shown = members.slice(0, 3).map(({ initials, colour }) => ({ initials, colour }));
    return [{ assessmentId: id, title, count: groups.length, members: shown }];
  });
});

/** Asks the server who is waiting. A read that fails leaves the last. */
export const lookForGroupsAsking = lookForAsking;
