/**
 * What is one student's alone in a group's work, in the new Grader, on Demo Mode's class: whose line and whose pages show,
 * and what each keeps and saves on a row that is theirs (docs/plans/grader-parity.md, By a Group and Graded for Each).
 */
import { CID, useDemoClass } from './helpers/demo-class.js';
import { expect, it } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { gradeRowSeparately, gradeSeparately } from '../data-api/groupRows.ts';
import { gradedWith } from '../data-api/groups.ts';
import { readUnsubmit } from '../data-api/handIn.ts';
import { readMarked } from '../data-api/marking.ts';
import { readMark } from '../data-api/marks.ts';
import { boxTicked, cellNow, commentLeft, levelPicked, rowCommentLeft } from '../features/grader/model/act.ts';
import { readGrader } from '../features/grader/model/grader.ts';
import { rowCellNow } from '../features/grader/model/members.ts';
import { openOn } from '../features/grader/model/queue.ts';

useDemoClass();
const WORK = 'sci8a23';
const cell = studentId => ({ classId: CID, studentId, assessmentId: WORK });
const at = studentId =>
  openOn({ classId: CID, assessmentId: WORK, studentId, order: [], byGroup: false, opened: null }, studentId);
const page = place => readGrader(place);
const rowsOf = () => page(at('st9')).cards.map(({ rowId }) => rowId);
const change = more => {
  saveAssessments(
    CID,
    getAssessments(CID).map(each => (each.id === WORK ? { ...each, ...more } : each)),
  );
  noteChoice();
};
/** All that one of them has on a row. */
const holds = (id, row) => {
  const { ticked, comments } = readMarked(CID, id, WORK);
  const { comment = '', wentBeyond = '' } = comments[row] ?? {};
  return { level: readMark(cell(id)).levels[row]?.level ?? null, comment, wentBeyond, ticked };
};

it('a line for one student shows in the group’s view only when the grade is read from them, and to one graded separately (N6)', () => {
  const [row] = rowsOf();
  const [lead, other, own] = gradedWith(cell('st9'));
  const lines = id => page(at(id)).cards[0].ownLine?.text ?? null;
  Grader.setCriterionOwn(CID, other, WORK, row, 'You led this.');
  noteChoice();
  expect([lead, other].map(lines)).toEqual([null, null]);
  Grader.setCriterionOwn(CID, lead, WORK, row, 'Speak up more.');
  Grader.setCriterionOwn(CID, own, WORK, row, 'Cite it.');
  gradeSeparately(cell(own));
  noteChoice();
  expect([lead, other, own].map(lines)).toEqual(['Speak up more.', 'Speak up more.', 'Cite it.']);
});

it('on a row graded for each, a comment there from before is each one’s own, and the Overall Comment is the group’s (P18a P20)', async () => {
  const [row, second] = rowsOf();
  const [lead, one, two] = gradedWith(cell('st9'));
  rowCommentLeft(cell(lead), row, 'comment', 'From the group.');
  change({ eachStudent: [row] });
  const pressed = at(lead);
  const shown = page(pressed);
  const line = (view, id) => view.cards[0].own.lines.find(({ studentId }) => studentId === id);
  const held = line(shown, one).card.comments;
  expect(held.map(({ which, text }) => [which, text])).toEqual([
    ['own', ''],
    ['comment', 'From the group.'],
  ]);

  // Cleared for one, and written for one: nobody else's changes.
  rowCommentLeft(rowCellNow(pressed, row, one), row, 'comment', '');
  rowCommentLeft(rowCellNow(pressed, row, two), row, 'own', 'Slow down.');
  const said = id => readMarked(CID, id, WORK).comments[row] ?? {};
  expect([lead, one, two].map(id => said(id).comment)).toEqual(['From the group.', '', 'From the group.']);
  expect([lead, one, two].map(id => said(id).own ?? '')).toEqual(['', '', 'Slow down.']);

  commentLeft(cellNow(pressed), 'Good teamwork.');
  levelPicked(rowCellNow(pressed, second, null), second, 4);
  for (const id of gradedWith(cell(lead))) {
    expect(readMark(cell(id)).comment).toBe('Good teamwork.');
    expect(holds(id, second).level).toBe(4);
  }
});

it('beside a row graded for each, one member’s own work shows, and one with none is Not In, never Late (P16)', () => {
  const [work, row] = ['sci8a21', 'crit_sci8_lab_inquiry'];
  const [mine, partner] = getAssessments(CID)
    .find(({ id }) => id === work)
    .pairs.find(pair => pair.includes('st16'));
  const isEach = each => ({ ...each, eachStudent: [row], dueDate: '2020-01-01' });
  saveAssessments(
    CID,
    getAssessments(CID).map(each => (each.id === work ? isEach(each) : each)),
  );
  setCourseSendWork(CID, { send_work: true });
  noteChoice();
  const asked = { classId: CID, assessmentId: work, studentId: mine, order: [], byGroup: false, opened: null };
  const first = openOn(asked, mine);
  /** The page once a member's name is pressed. */
  const see = studentId => {
    const { cell: marks, workCell, work: side, cards } = page({ ...first, studentId });
    const shown = cards[0].own.lines.filter(({ isShown }) => isShown).map(line => line.studentId);
    expect([marks.studentId, workCell.studentId, shown]).toEqual([mine, studentId, [studentId]]);
    return side;
  };
  expect(see(mine)).toMatchObject({ pages: [{}], add: null });
  expect(see(partner)).toMatchObject({
    pages: [],
    chip: { words: 'Not In', line: 'Not In' },
    late: '',
    add: { title: 'Add Work for Olivia', setTo: '' },
  });
});

it('everyone in a group sees all it sent: photos, writing and a file (F15)', () => {
  const work = 'sci8a21';
  const [sender, partner] = getAssessments(CID)
    .find(({ id }) => id === work)
    .pairs.find(pair => pair.includes('st16'));
  const sent = getCourseSubmissions(CID);
  const mine = sent.submissions.find(each => each.enrollment_id === sender && each.assessment_id === work);
  const body = { v: 1, blocks: [{ t: 'p', c: [{ x: 'We saw it bend.' }] }] };
  Object.assign(mine, { writing: { chars: 15, start: 'We saw', body }, kept: { kind: 'pptx', bytes: 9000 } });
  const together = { ...getAssessmentStudentWork(CID, work), id: work, group_work: 'group' };
  saveDemoStudentWork(CID, {
    ...sent,
    course: { ...sent.course, send_work: true },
    assessments: [...sent.assessments.filter(({ id }) => id !== work), together],
  });
  noteChoice();
  const asked = { classId: CID, assessmentId: work, order: [], byGroup: false, opened: null };
  for (const studentId of [sender, partner]) {
    const { pages, writings, files } = readGrader(openOn({ ...asked, studentId }, studentId)).work;
    const seen = [pages.map(({ id }) => id), writings.map(({ id }) => id), files.map(({ app }) => app)];
    expect(seen, studentId).toEqual([mine.files.map(({ id }) => id), [mine.id], ['PowerPoint']]);
  }
});

it('one taken apart on a row keeps all the group gave them there, and what is changed for them is theirs alone (P23a)', () => {
  const lab = getRubrics(CID).find(({ id }) => id === 'rub_sci8_lab');
  change({ rubricId: lab.id });
  const [row] = rowsOf();
  const [box, other] = lab.criteria.find(({ id }) => id === row).checks;
  const [lead, one, ...rest] = gradedWith(cell('st9'));
  boxTicked(cell(lead), row, box.id, true);
  levelPicked(cell(lead), row, 3);
  if (holds(lead, row).level !== 3) levelPicked(cell(lead), row, 3);
  rowCommentLeft(cell(lead), row, 'comment', 'Add dates.');
  Grader.setWentBeyond(CID, lead, WORK, row, 'A second map.'); // from when the rubric was Single-Point
  const group = { level: 3, comment: 'Add dates.', wentBeyond: 'A second map.', ticked: [box.id] };
  gradeRowSeparately(cell(one), row);
  noteChoice();
  expect([lead, one, ...rest].map(id => holds(id, row))).toEqual([lead, one, ...rest].map(() => group));
  const line = page(at(lead)).cards[0].own.lines.find(({ studentId }) => studentId === one);
  expect(line.card.comments.map(({ text }) => text)).toEqual(['Add dates.', 'A second map.']);
  expect(line.card.checklist.text).toBe('1');

  const theirs = rowCellNow(at(lead), row, one);
  levelPicked(theirs, row, 1);
  boxTicked(theirs, row, box.id, false);
  boxTicked(theirs, row, other.id, true);
  if (holds(one, row).level !== 1) levelPicked(theirs, row, 1);
  rowCommentLeft(theirs, row, 'comment', 'Yours.');
  rowCommentLeft(theirs, row, 'wentBeyond', '');
  expect(holds(one, row)).toEqual({ level: 1, comment: 'Yours.', wentBeyond: '', ticked: [other.id] });
  expect([lead, ...rest].map(id => holds(id, row))).toEqual([lead, ...rest].map(() => group));
});

it('Unsubmit is offered for one student’s own work, and not for a group’s (B17)', () => {
  const [lead] = gradedWith(cell('st9'));
  markStudentWorkOnPaper(CID, WORK, [lead]);
  noteChoice();
  expect(readUnsubmit(CID, lead, WORK)).toBe(null);
  expect(page(at(lead)).work?.unsubmit ?? null).toBe(null);
  change({ collaboration: 'none', groups: [] });
  expect(readUnsubmit(CID, lead, WORK)).not.toBe(null);
});
