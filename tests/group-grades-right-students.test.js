/**
 * Whom a group's grade reaches, on Demo Mode's class: those in the group as it is now and nobody else, through Change
 * Groups, a group's OK or No, and one student graded on their own and back again.
 */
import { CID, useDemoClass } from './helpers/demo-class.js';
import { expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readTeamWork, saveTeams } from '../data-api/changeGroups.ts';
import { backToGroup, backToGroupOnRow, gradeRowSeparately, gradeSeparately } from '../data-api/groupRows.ts';
import { gradedWith, readGradeUnits } from '../data-api/groups.ts';
import { answerGroup, findGroupsAsking } from '../data-api/groupsAsking.ts';
import { giveRowComment, giveRowLevel, readMarked, readMarking } from '../data-api/marking.ts';
import { readMark } from '../data-api/marks.ts';
import { readRevision } from '../data-api/revisions.ts';
import { redoLast, undoLast } from '../data-api/undo.ts';
import { readWall } from '../features/work-wall/model/wall.ts';

useDemoClass();
const PAIRS = 'sci8a21';
const GROUPS = 'sci8a23';
const cell = (studentId, assessmentId) => ({ classId: CID, studentId, assessmentId });
const rowIn = (assessmentId, at = 0) => readMarking(CID, assessmentId).rows[at].id;
const levelOf = (studentId, assessmentId, row) => readMark(cell(studentId, assessmentId)).levels[row]?.level ?? null;
const give = (studentId, assessmentId, row, level) =>
  giveRowLevel(cell(studentId, assessmentId), row, { level, plusMinus: 0 });

it('a level reaches the group as Change Groups left it, and a graded student stays where they were (E8 E9)', async () => {
  const { teams } = readTeamWork(CID, PAIRS);
  const apart = teams.map(team => team.filter(id => !['st2', 'st3', 'st4'].includes(id)));
  expect(await saveTeams(CID, PAIRS, [...apart, ['st2', 'st5'], ['st3']])).toBe(true);
  expect(readTeamWork(CID, PAIRS).teams).toContainEqual(['st2', 'st5']);
  expect(readTeamWork(CID, PAIRS).teams.flat()).not.toContain('st3');
  const row = rowIn(PAIRS);
  const everyone = getStudents(CID).map(({ id }) => id);
  const before = everyone.map(id => levelOf(id, PAIRS, row));
  give('st2', PAIRS, row, 4);
  expect(everyone.filter((id, at) => levelOf(id, PAIRS, row) !== before[at]).sort()).toEqual(['st2', 'st5']);
  expect(readTeamWork(CID, PAIRS).own.st5.isGraded).toBe(true);
  await saveTeams(CID, PAIRS, [['st2', 'st3']]);
  noteChoice();
  expect(gradedWith(cell('st2', PAIRS))).toEqual(['st2', 'st5']);
  expect(levelOf('st3', PAIRS, row)).toBeNull();
});

it('OK keeps the group that was pressed, No takes that one off, and the others still ask (E5 E6)', async () => {
  const [first, second, third] = await findGroupsAsking(CID, PAIRS);
  expect(await answerGroup(CID, PAIRS, first, 'ok')).toBe('saved');
  expect(await answerGroup(CID, PAIRS, second, 'no')).toBe('saved');
  expect((await findGroupsAsking(CID, PAIRS)).map(({ team }) => team)).toEqual([third.team]);
  expect([...gradedWith(cell(first.studentIds[0], PAIRS))].sort()).toEqual([...first.studentIds].sort());
  for (const id of second.studentIds) expect(gradedWith(cell(id, PAIRS))).toEqual([id]);
  expect(await answerGroup(CID, PAIRS, { ...third, askedAt: '2026-01-01T00:00:00Z' }, 'ok')).not.toBe('saved');
});

it('Back to Group Grade takes the group’s, and its Undo gives the student theirs without touching the group (P11 P26)', () => {
  const row = rowIn(GROUPS);
  const [lead, one, ...rest] = gradedWith(cell('st9', GROUPS));
  give(lead, GROUPS, row, 3);
  const levels = () => [lead, one, ...rest].map(id => levelOf(id, GROUPS, row));
  const group = [3, ...rest.map(() => 3)];
  for (const [leave, join] of [
    [() => gradeSeparately(cell(one, GROUPS)), () => backToGroup(cell(one, GROUPS))],
    [() => gradeRowSeparately(cell(one, GROUPS), row), () => backToGroupOnRow(cell(one, GROUPS), row)],
  ]) {
    expect(leave()).toBe(true);
    give(one, GROUPS, row, 1);
    const own = [3, 1, ...rest.map(() => 3)];
    expect(levels()).toEqual(own);
    expect(join()).toBe(true);
    expect(levels()).toEqual([3, ...group]);
    expect(undoLast(CID)).not.toBeNull();
    expect(levels()).toEqual(own);
    expect(redoLast(CID)).not.toBeNull();
    expect(levels()).toEqual([3, ...group]);
  }
});

it('a line written for one student of a group is on nobody else’s sheet (N6 P15)', () => {
  const row = rowIn(GROUPS);
  const [, one, ...rest] = gradedWith(cell('st9', GROUPS));
  gradeRowSeparately(cell(one, GROUPS), row);
  expect(giveRowComment(cell(one, GROUPS), row, 'own', 'Speak up more.').saved).toBe(true);
  const holds = id => JSON.stringify(getScores(CID)[id].filter(e => e.assessmentId === GROUPS)).includes('Speak up');
  expect([one, ...rest].filter(holds)).toEqual([one]);
  noteChoice();
  expect(readMarked(CID, one, GROUPS).comments[row]).toMatchObject({ own: 'Speak up more.', comment: '' });
});

it('with the first member graded separately on a row, the group’s level there reaches all the others (P23 P24)', () => {
  const row = rowIn(GROUPS);
  const [lead, ...others] = gradedWith(cell('st9', GROUPS));
  give(lead, GROUPS, row, 1);
  gradeRowSeparately(cell(lead, GROUPS), row);
  noteChoice();
  const { studentId } = readGradeUnits(CID, GROUPS).find(({ members }) => members.includes(lead));
  give(studentId, GROUPS, row, 4);
  expect(levelOf(lead, GROUPS, row)).toBe(1);
  expect(others.map(id => levelOf(id, GROUPS, row))).toEqual(others.map(() => 4));
});

it('a second try shows the level each was given, the first one’s as it was returned (R12 R14)', async () => {
  const [work, student] = ['sci8a1', 'st1'];
  const sent = getCourseSubmissions(CID);
  sent.course.send_work = true;
  saveDemoStudentWork(CID, sent);
  const row = rowIn(work);
  give(student, work, row, 2);
  Grader.returnGrades(CID, work, [student]);
  const asks = { what_to_fix: 'Add a reason.', revise_by: '2099-06-01', criterion_ids: [] };
  expect((await Grader.returnForRevision(CID, student, work, asks, 'ask')).result).toBe('made');
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
  try {
    sendStudentRevision(CID, student, work, [{ path: 'a.jpg', thumb_path: 'a-thumb.jpg' }], 'Done.', student);
    give(student, work, row, 4);
  } finally {
    vi.useRealTimers();
  }
  noteChoice();
  const { rows, result } = readRevision(CID, student, work);
  expect(rows.find(({ rowId }) => rowId === row)).toMatchObject({ before: 'Developing', after: 'Extending' });
  expect(result.isDraft).toBe(true);
});

it('the Work Wall gives each student’s own mark, none for work still to grade, and says a draft is one (W3 W6)', () => {
  Grader.setOverallComment(CID, 'st1', 'sci8a1', 'Seen.');
  noteChoice();
  const cards = readWall(CID, 'sci8a1', 'name', 'all', '').groups.flatMap(group => group.cards);
  const piece = getAssessments(CID).find(({ id }) => id === 'sci8a1');
  expect(new Set(cards.map(({ mark }) => mark)).size).toBeGreaterThan(3);
  for (const { studentId, name, mark, isDraft, isToGrade } of cards) {
    const { firstName, preferred, lastName } = getStudents(CID).find(({ id }) => id === studentId);
    expect(name).toBe(`${preferred || firstName} ${lastName}`);
    const own = assessmentCellValue(CID, studentId, piece);
    if (!isToGrade) expect(mark).toBe(own.kind === 'none' ? '' : own.text);
    else expect(mark).toBe('To Grade');
    expect(isDraft).toBe(studentId === 'st1');
  }
});
