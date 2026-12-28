// What the comment engine asks of a class (shared/comment-source.ts), answered from the new data layer.
import { fieldsOf, textOf } from '../data-api/check.ts';
import { levelText } from '../layer/grades/words.ts';
import type { CommentSource } from '../shared/comment-source.ts';
import { classGrades } from './classGrades.ts';
import { readToday } from './classObservations.ts';
import { toClassId, toStudentId } from './ids.ts';
import { layer } from './parts.ts';
import { keptSetup } from './reportSetup.ts';
import { readSheet } from './reviewSheet.ts';
import { storedTerms } from './storedTerms.ts';
import { studentRead } from './studentFacts.ts';

const reportIn = (termId: string): number | null => Number(/^term-(\d+)$/.exec(termId)?.[1]) || null;

export const source: CommentSource = {
  read: (cid, { id }, termId) => studentRead(toClassId(cid), toStudentId(id), reportIn(termId)),
  course(cid) {
    const classId = toClassId(cid);
    const row = layer().things.read(classId, 'class', classId);
    return {
      name: row?.name ?? '',
      mode: row?.gradingStyle ?? 'proficiency',
      gradeLevel: row?.grade ?? '',
      subject: row?.courses[0] ?? '',
      lateWorkPolicy: row?.lateWork ?? '',
      settings: fieldsOf(keptSetup(classId)['commentSettings']),
    };
  },
  pieces: cid =>
    layer()
      .work.list(toClassId(cid))
      .filter(({ isDraft }) => !isDraft)
      .map(({ id, title, scoring }) => ({ id, title, hasPoints: scoring === 'points' || scoring === 'complete' })),
  terms: cid => storedTerms(toClassId(cid)),
  today: cid => readToday(toClassId(cid)),
  levelText(cid, value) {
    const grades = classGrades(toClassId(cid));
    return grades ? levelText(grades.of, value) : '';
  },
  classmates: cid =>
    layer()
      .students.list(toClassId(cid))
      .map(({ id, firstName, lastName, preferred }) => ({ id, firstName, lastName, preferred })),
  ownSentences: () =>
    (layer().own?.sentences() ?? []).map(({ id, words, slots, condition, uses }) => ({
      id,
      text: words,
      slots: slots.map(textOf),
      condition: { ...condition },
      uses,
    })),
  reviewSheet: (cid, termId) => readSheet(toClassId(cid), termId),
};
