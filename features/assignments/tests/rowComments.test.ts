import { beforeAll, expect, it } from 'vitest';
import { readBlocks } from '../../../data-api/blocks.ts';
import { fieldsOf, listOf } from '../../../data-api/check.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toRowId, toStudentId } from '../../../data-api/ids.ts';
import { setStatus } from '../../../data-api/marks.ts';
import { rowCommentLeft } from '../model/act.ts';
import { rowsOf } from '../model/lines.ts';
import { madePieceOfWork, openMade } from './made.ts';

let classId: ClassId;
beforeAll(async () => {
  const each = { rubricId: 'r1', collaboration: 'pair', pairs: [['s1', 's2']], eachStudent: ['c1'] };
  classId = await openMade(undefined, { work: [madePieceOfWork('each', 'Each', each)] });
});
const talk = toAssessmentId('talk');
const row = toRowId('c1');
const cell = (student: string) => ({ classId, assessmentId: talk, studentId: toStudentId(student) });
/** The group's comment and the student's own, as a reload would find them. */
const kept = (student: string, work = 'talk') => {
  // oxlint-disable-next-line no-restricted-globals -- what is stored, and not what the door says
  const stored = fieldsOf(JSON.parse(localStorage.getItem('gb-scores-made') ?? '{}'));
  const found = listOf(stored[student])
    .map(fieldsOf)
    .find(each => each['assessmentId'] === work && each['tagId'] === row);
  return [found?.['critNote'] ?? '', found?.['critOwn'] ?? ''];
};
const rowIn = (work: AssessmentId) => {
  const [block] = readBlocks(classId, work);
  const rows = block ? rowsOf(classId, work, block, false) : [];
  return rows === 'waiting' ? undefined : rows[0];
};
const lines = () => rowIn(talk)?.line?.alone ?? [];

// Who can see what: "it prints on their sheet and shows on their page, and the group's grade is never copied over it"
// (teacher/crit-comment.ts, Line for One Student).
it('a line for one student is stored for them alone, and the group’s comment leaves it be (G43)', () => {
  expect(lines().map(({ studentId }) => studentId)).toEqual(['s1', 's2']);
  rowCommentLeft(cell('s2'), row, 'own', 'Speak up.');
  rowCommentLeft(cell('s1'), row, 'comment', 'Clear plan.');
  expect([kept('s1'), kept('s2'), kept('s3')]).toEqual([
    ['Clear plan.', ''],
    ['Clear plan.', 'Speak up.'],
    ['', ''],
  ]);
  // A student in no group has only the comment.
  rowCommentLeft(cell('s3'), row, 'own', 'Alone.');
  expect(kept('s3')).toEqual(['', '']);
  setStatus(cell('s2'), 'missing');
  expect(lines().map(({ studentId }) => studentId)).toEqual(['s1']);
  setStatus(cell('s2'), null);
  rowCommentLeft(cell('s2'), row, 'own', '');
  expect(kept('s2')).toEqual(['Clear plan.', '']);
});

// One box is one stored comment on every screen: on a row graded for each student the Grader's box holds their own line
// (features/grader/model/members.ts), so this one does.
it('on a row graded for each student, the comment is stored as that student’s own (G43)', () => {
  const each = toAssessmentId('each');
  const [first] = rowIn(each)?.own ?? [];
  const which = first?.comments[0]?.which;
  if (!first || !which) throw new Error('No line of their own.');
  rowCommentLeft({ classId, assessmentId: each, studentId: first.studentId }, row, which, 'Good question.');
  expect([kept('s1', 'each'), kept('s2', 'each')]).toEqual([
    ['', 'Good question.'],
    ['', ''],
  ]);
  expect(rowIn(each)?.own[0]?.comments[0]?.text).toBe('Good question.');
});
