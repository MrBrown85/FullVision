/**
 * A comment written for one student alone stays with that student, also when Individual work is made pair or group work
 * again, and never reaches the others or goes home to them. The group's next grade still reaches everyone, and so does a
 * comment written for the group: that student has the group's and then theirs, as a new paragraph (Colin, Dec 29, 2026:
 * "Yes, keep both"; docs/decisions/2026-12-29-a-comment-for-one-student-stays-theirs.md).
 */
import { beforeAll, expect, it } from 'vitest';
import { openOnDoor, studentNamed, useDoor } from './helpers/class-on-door.js';

const [ID, LAB] = ['pairs', 'lab'];
let edit,
  typed,
  marks,
  marking,
  groupRows,
  undo,
  blanks,
  grader,
  graderAct,
  block,
  blockAct,
  offers,
  backup,
  changes,
  phone,
  assessments,
  fills,
  groups,
  blankCells,
  rowsOf,
  blocks,
  parts;
beforeAll(async () => {
  useDoor();
  edit = await import('../data-api/assessmentEdit.ts');
  typed = await import('../data-api/typed.ts');
  marks = await import('../data-api/marks.ts');
  marking = await import('../data-api/marking.ts');
  groupRows = await import('../data-api/groupRows.ts');
  undo = await import('../data-api/undo.ts');
  blanks = await import('../door/fill.ts');
  grader = await import('../features/grader/model/grader.ts');
  graderAct = await import('../features/grader/model/act.ts');
  offers = await import('../features/grader/model/offers.ts');
  block = await import('../features/assignments/model/grading.ts');
  blockAct = await import('../features/assignments/model/act.ts');
  backup = await import('../layer/backup.ts');
  changes = await import('../door/changes.ts');
  phone = await import('../teacher-mobile/grade-units.ts');
  assessments = await import('../data-api/assessments.ts');
  fills = await import('../data-api/fills.ts');
  groups = await import('../data-api/groups.ts');
  blankCells = await import('../data-api/blanks.ts');
  rowsOf = await import('../features/grader/model/members.ts');
  blocks = await import('../data-api/blocks.ts');
});

const cell = studentId => ({ classId: ID, studentId, assessmentId: LAB });
const ANA = cell('ana');
const BEN = cell('ben');
const CAL = cell('cal');
const open = fields =>
  openOnDoor({
    id: ID,
    fields: { name: 'Science 8', grade: '8', gradingStyle: 'both', studentPage: true, returns: 'on_return' },
    things: [
      ['competency', 'plan', { name: 'Planning', code: 'PC1', heading: 'Planning' }],
      ['competency', 'ask', { name: 'Asking', code: 'QP1', heading: 'Asking' }],
      ...studentNamed('ana', 'Ana', 'Birch'),
      ...studentNamed('ben', 'Ben', 'Cedar'),
      ...studentNamed('cal', 'Cal', 'Dogwood'),
      ['rubric', 'talks', { name: 'Talks', style: 'standard' }],
      ['criterion', 'crit', { rubric: 'talks', name: 'Plan It', competencies: ['plan'] }],
      ['assessment', LAB, { title: 'Lab', scoring: 'levels', assigned: '2026-10-05', ...fields }],
    ],
  });
const LEVELS = { competencies: ['plan', 'ask'] };

/** The form's Student Work or Scoring, changed and saved. */
function save({ together, ...fields }) {
  const { work } = edit.readOpened(ID, LAB);
  const now = { ...work, ...fields, together: { ...work.together, ...together } };
  expect(edit.saveEdit(ID, { id: LAB, was: work, now })).toBe('saved');
}
const inPairs = () => save({ together: { way: 'pair', pairs: [['ana', 'ben']] } });
const alone = () => save({ together: { way: 'individual' } });
const comments = () => [ANA, BEN].map(each => marks.readMark(each).comment);
const lines = () => [ANA, BEN].map(at => marking.readMarked(ID, at.studentId, LAB).comments.plan?.comment ?? '');
const both = (...paragraphs) => paragraphs.join('\n\n');
const levels = row => [ANA, BEN].map(each => marks.readMark(each).levels[row]?.level ?? null);
const apart = () => groupRows.readGroupOf(ID, 'ana', LAB).separate;

it('written while the work was Individual, on the whole work and on a row', async () => {
  parts = await open(LEVELS);
  typed.typeComment(ANA, 'See me, Ana.');
  marking.giveRowComment(ANA, 'plan', 'comment', 'Ana, plan first.');
  typed.typeRowLevel(ANA, 'plan', 4);
  inPairs();
  typed.typeRowLevel(ANA, 'ask', 3);
  expect(levels('ask')).toEqual([3, 3]);
  expect(comments()).toEqual(['See me, Ana.', '']);
  expect(lines()).toEqual(['Ana, plan first.', '']);
  // What goes home.
  parts.changes.add(
    ID,
    ['ana', 'ben'].map(student => ({ student, work: LAB, part: 'return', put: true })),
  );
  const given = student => JSON.stringify(parts.changes.read(ID, `${student}/${LAB}`).returned.given);
  expect(given('ana')).toContain('See me, Ana.');
  expect(given('ben')).toContain('"level":3');
  expect(given('ben')).not.toContain('Ana');
  // From Ben's side it is the same.
  typed.typeRowLevel(BEN, 'ask', 2);
  expect([levels('ask'), comments(), apart()]).toEqual([[2, 2], ['See me, Ana.', ''], []]);
  // Written for the pair now, both have it, and Ana hers after it. Undo leaves her with hers.
  typed.typeComment(BEN, 'Good pair work.');
  marking.giveRowComment(BEN, 'plan', 'comment', 'Both of you plan well.');
  expect(comments()).toEqual([both('Good pair work.', 'See me, Ana.'), 'Good pair work.']);
  expect(lines()).toEqual([both('Both of you plan well.', 'Ana, plan first.'), 'Both of you plan well.']);
  undo.undoLast(ID);
  undo.undoLast(ID);
  expect([comments(), lines()]).toEqual([
    ['See me, Ana.', ''],
    ['Ana, plan first.', ''],
  ]);
  typed.typeRowLevel(BEN, 'ask', 4);
  expect(comments()).toEqual(['See me, Ana.', '']);
});

it('a student who joins a pair that has a comment takes it with the next grade', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeComment(ANA, 'Good pair work.');
  typed.typeComment(CAL, 'Cal, start here.');
  save({ together: { way: 'group', groups: [['ana', 'ben', 'cal']] } });
  typed.typeRowLevel(ANA, 'plan', 3);
  expect(marks.readMark(CAL)).toMatchObject({
    comment: both('Good pair work.', 'Cal, start here.'),
    levels: { plan: { level: 3 } },
  });
  expect(comments()).toEqual(['Good pair work.', 'Good pair work.']);
  typed.typeComment(CAL, '');
  marks.setComment(BEN, 'All three of you.');
  save({ together: { way: 'group', groups: [['ana', 'ben']] } });
  typed.clearScore(CAL);
  marks.setComment(CAL, '');
  save({ together: { way: 'group', groups: [['ana', 'ben', 'cal']] } });
  typed.typeRowLevel(ANA, 'plan', 2);
  expect(marks.readMark(CAL)).toMatchObject({ comment: 'All three of you.', levels: { plan: { level: 2 } } });
});

it('what the pair both have is still the pair’s once they are back together', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeComment(ANA, 'Good pair work.');
  marking.giveRowComment(ANA, 'plan', 'comment', 'Plan together.');
  alone();
  marking.giveRowComment(BEN, 'plan', 'comment', 'Ben, plan first.');
  inPairs();
  typed.typeRowLevel(ANA, 'plan', 3);
  expect([levels('plan'), apart()]).toEqual([[3, 3], []]);
  expect([comments(), lines()]).toEqual([
    ['Good pair work.', 'Good pair work.'],
    ['Plan together.', 'Ben, plan first.'],
  ]);
});

it('Missing or Excused, off and on, and with the pair’s own comment there', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeRowLevel(ANA, 'plan', 3);
  typed.typeComment(ANA, 'Good pair work.');
  for (const [status, words] of [
    ['missing', 'See me, Ana.'],
    ['excused', 'Get well, Ana.'],
  ]) {
    marks.setStatus(ANA, status);
    marks.setComment(ANA, words);
    marks.setStatus(ANA, null);
    expect([levels('plan'), comments()]).toEqual([
      [3, 3],
      [both('Good pair work.', words), 'Good pair work.'],
    ]);
  }
  typed.typeRowLevel(BEN, 'plan', 2);
  expect([levels('plan'), comments(), apart()]).toEqual([
    [2, 2],
    [both('Good pair work.', 'Get well, Ana.'), 'Good pair work.'],
    [],
  ]);
  // With both out, Ana is the last to hold the pair's grade, and its comment. Ben takes that, and not hers.
  marks.setStatus(BEN, 'missing');
  marks.setStatus(ANA, 'missing');
  marks.setStatus(BEN, null);
  expect(levels('plan')[1]).toBe(2);
  expect(comments()).toEqual([both('Good pair work.', 'Get well, Ana.'), 'Good pair work.']);
});

it('Mark Blank Cells passes over the one it was written for, with their partner Missing too', async () => {
  await open(LEVELS);
  typed.typeComment(ANA, 'See me, Ana.');
  inPairs();
  expect([ANA, BEN].map(blanks.kindOf)).toEqual([null, 'blank']);
  marks.setStatus(BEN, 'missing');
  expect(blanks.kindOf(ANA)).toBeNull();
});

/* The boxes of a pair, in the Grader and on the Assignments page, each filled from one member's mark. */
const PLACE = {
  classId: ID,
  assessmentId: LAB,
  order: ['ana', 'ben'],
  byGroup: false,
  opened: null,
  run: null,
  isFirst: false,
};
const inGrader = () => {
  const shown = grader.readGrader({ ...PLACE, studentId: 'ana' });
  return [shown.comment.text, shown.cards.find(({ rowId }) => rowId === 'plan').comments[0].text];
};
const inAssignments = () => {
  const { comment, rows } = block.readBlock(ID, LAB, 'ana', '');
  return [comment, rows.find(({ rowId }) => rowId === 'plan').line.comments[0].text];
};
const boxes = [
  ['the Grader', inGrader, () => graderAct],
  ['Assignments', inAssignments, () => blockAct],
];

it.each(boxes)(
  'a pair’s boxes in %s hold only what is the pair’s, and an untouched one saves nothing',
  async (_, shown, act) => {
    await open(LEVELS);
    typed.typeComment(ANA, 'See me, Ana.');
    marking.giveRowComment(ANA, 'plan', 'comment', 'Ana, plan first.');
    inPairs();
    expect(shown()).toEqual(['', '']);
    // Left as they are, with nothing in them, they take nothing from Ana.
    act().commentLeft(ANA, '');
    act().rowCommentLeft(ANA, 'plan', 'comment', '');
    expect([comments(), lines()]).toEqual([
      ['See me, Ana.', ''],
      ['Ana, plan first.', ''],
    ]);
    // One written for the pair is in them, and hers is not.
    act().commentLeft(ANA, 'Good pair work.');
    act().rowCommentLeft(ANA, 'plan', 'comment', 'Plan together.');
    expect(shown()).toEqual(['Good pair work.', 'Plan together.']);
    expect([comments(), lines()]).toEqual([
      [both('Good pair work.', 'See me, Ana.'), 'Good pair work.'],
      [both('Plan together.', 'Ana, plan first.'), 'Plan together.'],
    ]);
    undo.undoLast(ID);
    undo.undoLast(ID);
    expect(shown()).toEqual(['', '']);
    expect([comments(), lines()]).toEqual([
      ['See me, Ana.', ''],
      ['Ana, plan first.', ''],
    ]);
    // The same words as hers, written for the pair, are the pair's.
    act().commentLeft(ANA, 'See me, Ana.');
    expect([shown()[0], comments()]).toEqual(['See me, Ana.', ['See me, Ana.', 'See me, Ana.']]);
  },
);

it.each(boxes)('a pair’s comment emptied in %s is off for the pair, and hers stays', async (_, shown, act) => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeRowLevel(ANA, 'plan', 3);
  typed.typeComment(ANA, 'Good pair work.');
  marks.setStatus(ANA, 'missing');
  marks.setComment(ANA, 'See me, Ana.');
  marks.setStatus(ANA, null);
  expect(shown()[0]).toBe('Good pair work.');
  act().commentLeft(ANA, '');
  expect([shown()[0], comments()]).toEqual(['', ['See me, Ana.', '']]);
});

it.each(boxes)(
  'with both out, what is typed in the pair’s box in %s is the pair’s: it stays there, and Ben has it when back',
  async (_, shown, act) => {
    await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
    marks.setStatus(ANA, 'missing');
    marks.setStatus(BEN, 'missing');
    act().commentLeft(ANA, 'Good pair work.');
    expect(shown()[0]).toBe('Good pair work.');
    marks.setStatus(BEN, null);
    expect(comments()[1]).toBe('Good pair work.');
  },
);

it('a comment on a row is not offered to others as the group’s when it is one student’s', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  marks.setStatus(ANA, null);
  save({ together: { way: 'individual' } });
  marking.giveRowComment(ANA, 'plan', 'comment', 'Plan first.');
  inPairs();
  expect(offers.sameAs(CAL, 'plan')).toEqual([]);
  marking.giveRowComment(BEN, 'plan', 'comment', 'Plan together.');
  expect(offers.sameAs(CAL, 'plan')).toMatchObject([{ text: 'Plan together.' }]);
});

it.each([
  ['the whole work', () => groupRows.gradeSeparately(ANA), () => groupRows.backToGroup(ANA)],
  ['a row', () => groupRows.gradeRowSeparately(ANA, 'plan'), () => groupRows.backToGroupOnRow(ANA, 'plan')],
])('Back to Group Grade on %s while the partner is out: what stays hers never reaches them', async (_, apart, back) => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  apart();
  typed.typeRowLevel(ANA, 'plan', 3);
  marking.giveRowComment(ANA, 'plan', 'comment', 'Ana, plan first.');
  marks.setStatus(BEN, 'missing');
  back();
  expect(lines()[0]).toBe('Ana, plan first.');
  marks.setStatus(BEN, null);
  expect([levels('plan'), lines()]).toEqual([
    [3, 3],
    ['Ana, plan first.', ''],
  ]);
});

it('a comment typed to a Missing student and deleted again is none of hers: she has the pair’s', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeRowLevel(ANA, 'plan', 3);
  typed.typeComment(ANA, 'Good pair work.');
  marks.setStatus(ANA, 'missing');
  marks.setComment(ANA, 'See me, Ana.');
  marks.setComment(ANA, '');
  marks.setStatus(ANA, null);
  expect(comments()).toEqual(['Good pair work.', 'Good pair work.']);
  // The last of them out keeps the pair's.
  marks.setStatus(BEN, 'missing');
  marks.setStatus(ANA, 'missing');
  marks.setComment(ANA, 'See me, Ana.');
  marks.setComment(ANA, '');
  marks.setStatus(BEN, null);
  expect(comments()[1]).toBe('Good pair work.');
});

it('a class restored from its backup keeps whose each comment is, and no quiz’s', async () => {
  const first = await open(LEVELS);
  typed.typeComment(ANA, 'See me, Ana.');
  first.changes.add(ID, [{ student: 'ana', work: LAB, part: 'wrote', put: { 'level/plan': { put: 3 } } }]);
  inPairs();
  const file = JSON.parse(JSON.stringify(backup.classFile(first.changes, ID)));
  expect(JSON.stringify(file)).not.toContain('level/plan');
  parts = await openOnDoor({ id: ID, fields: { name: 'Science 8', grade: '8' }, things: [] });
  const again = backup.editsFromFile(file, { classId: ID, name: 'Science 8', isKnown: () => true, newId: () => 'new' });
  parts.changes.add(ID, again);
  changes.noteChoice();
  typed.typeRowLevel(ANA, 'plan', 3);
  expect([levels('plan'), comments()]).toEqual([
    [3, 3],
    ['See me, Ana.', ''],
  ]);
});

it('Graded Separately and back takes the pair’s in place of hers, and Undo gives hers back', async () => {
  await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  typed.typeRowLevel(ANA, 'plan', 3);
  groupRows.gradeSeparately(ANA);
  typed.typeComment(ANA, 'See me, Ana.');
  typed.typeRowLevel(BEN, 'plan', 2);
  expect(comments()).toEqual(['See me, Ana.', '']);
  groupRows.backToGroup(ANA);
  expect([levels('plan'), comments()]).toEqual([
    [2, 2],
    ['', ''],
  ]);
  undo.undoLast(ID);
  expect([levels('plan'), comments()]).toEqual([
    [3, 2],
    ['See me, Ana.', ''],
  ]);
});

/* A score from before the scoring changed doesn't show, so it is no grade of the student's own
   (docs/decisions/2026-12-29-scores-when-the-scoring-changes.md). */
it('an Incomplete that no longer shows doesn’t keep a student out of the pair’s score', async () => {
  await open({ scoring: 'complete' });
  typed.typeComplete(ANA, true);
  typed.typeComplete(BEN, false);
  save({ scoring: 'points', outOf: 80 });
  inPairs();
  const read = what => [ANA, BEN].map(each => marks.readMark(each)[what]);
  expect(read('points')).toEqual([null, null]);
  // Undone, or not graded, the first marks come back with the scoring.
  typed.typePoints(ANA, 60);
  expect([read('points'), apart()]).toEqual([[60, 60], []]);
  undo.undoLast(ID);
  save({ scoring: 'complete', outOf: null });
  expect(read('complete')).toEqual([true, false]);
});

it('a level that no longer shows is kept under the pair’s score', async () => {
  await open(LEVELS);
  typed.typeRowLevel(BEN, 'plan', 2);
  save({ scoring: 'points', outOf: 20 });
  inPairs();
  typed.typePoints(ANA, 15);
  expect([ANA, BEN].map(each => marks.readMark(each).points)).toEqual([15, 15]);
  alone();
  save({ scoring: 'competencies', outOf: null });
  expect(levels('plan')).toEqual([null, 2]);
});

/* Ana's own line, under her name in the Grader's list of the pair. */
const members = () => grader.readGrader({ ...PLACE, studentId: 'ana' }).group.members;
const herLine = () => members().map(({ line }) => line?.text ?? null);
const type = (at, words) => graderAct.ownLineLeft(at, words);
const pair = () => open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
const giveBoth = () =>
  parts.changes.add(
    ID,
    ['ana', 'ben'].map(student => ({ student, work: LAB, part: 'return', put: true })),
  );
const givenTo = student =>
  parts.changes.read(ID, `${student}/${LAB}`).returned.given.find(({ part }) => part === 'comment')?.put ?? null;

it('a line typed for one of a pair in the Grader is hers alone, beside the pair’s box, and goes home with the next Return', async () => {
  parts = await pair();
  typed.typeRowLevel(ANA, 'plan', 3);
  graderAct.commentLeft(ANA, 'Good pair work.');
  type(ANA, 'See me, Ana.');
  expect([inGrader()[0], inAssignments()[0], herLine()]).toEqual([
    'Good pair work.',
    'Good pair work.',
    ['See me, Ana.', ''],
  ]);
  giveBoth();
  expect([givenTo('ana'), givenTo('ben')]).toEqual([both('Good pair work.', 'See me, Ana.'), 'Good pair work.']);
  // Changed after it, and the pair's too: what they have stays until the next Return.
  type(ANA, both('Come at lunch.', 'Bring the graph.'));
  blockAct.commentLeft(ANA, 'Well measured, both.');
  expect(herLine()).toEqual([both('Come at lunch.', 'Bring the graph.'), '']);
  expect([givenTo('ana'), givenTo('ben')]).toEqual([both('Good pair work.', 'See me, Ana.'), 'Good pair work.']);
  giveBoth();
  expect([givenTo('ana'), givenTo('ben')]).toEqual([
    both('Well measured, both.', 'Come at lunch.', 'Bring the graph.'),
    'Well measured, both.',
  ]);
  // A box left as it was saves nothing. Emptied, hers is off and the pair's stays; Undo gives it back.
  type(ANA, both('Come at lunch.', 'Bring the graph.'));
  type(ANA, '');
  expect(comments()).toEqual(['Well measured, both.', 'Well measured, both.']);
  undo.undoLast(ID);
  expect([herLine()[0], inGrader()[0]]).toEqual([both('Come at lunch.', 'Bring the graph.'), 'Well measured, both.']);
  expect(apart()).toEqual([]);
});

it('a line can be written to one who is Missing, and none to one graded separately, who has one comment', async () => {
  await pair();
  graderAct.commentLeft(ANA, 'Good pair work.');
  marks.setStatus(BEN, 'missing');
  type(BEN, 'Hand in your half, Ben.');
  expect(herLine()).toEqual(['', 'Hand in your half, Ben.']);
  expect(comments()).toEqual(['Good pair work.', 'Hand in your half, Ben.']);
  marks.setStatus(BEN, null);
  expect(comments()[1]).toBe(both('Good pair work.', 'Hand in your half, Ben.'));
  groupRows.gradeSeparately(BEN);
  expect(herLine()).toEqual(['', null]);
  expect(grader.readGrader({ ...PLACE, studentId: 'ben' }).comment.text).toBe(
    both('Good pair work.', 'Hand in your half, Ben.'),
  );
});

it('made Individual and a pair again, the pair’s comment is the pair’s and her line is hers, changed meanwhile or not', async () => {
  for (const [now, hers] of [
    [null, 'See me, Ana.'],
    [both('Good pair work.', 'See me at lunch, Ana.'), 'See me at lunch, Ana.'],
  ]) {
    await pair();
    graderAct.commentLeft(ANA, 'Good pair work.');
    type(ANA, 'See me, Ana.');
    alone();
    expect(comments()).toEqual([both('Good pair work.', 'See me, Ana.'), 'Good pair work.']);
    if (now) typed.typeComment(ANA, now);
    inPairs();
    typed.typeRowLevel(BEN, 'plan', 3);
    expect([inGrader()[0], herLine(), levels('plan'), apart()]).toEqual(['Good pair work.', [hers, ''], [3, 3], []]);
    expect(comments()).toEqual([both('Good pair work.', hers), 'Good pair work.']);
  }
});

it('a restored backup keeps the pair’s comment and her line apart', async () => {
  const first = await pair();
  typed.typeRowLevel(ANA, 'plan', 3);
  graderAct.commentLeft(ANA, 'Good pair work.');
  type(ANA, 'See me, Ana.');
  const file = JSON.parse(JSON.stringify(backup.classFile(first.changes, ID)));
  parts = await openOnDoor({ id: ID, fields: { name: 'Science 8', grade: '8' }, things: [] });
  const again = backup.editsFromFile(file, { classId: ID, name: 'Science 8', isKnown: () => true, newId: () => 'new' });
  parts.changes.add(ID, again);
  changes.noteChoice();
  expect([inGrader()[0], herLine()]).toEqual(['Good pair work.', ['See me, Ana.', '']]);
  graderAct.commentLeft(ANA, 'Well measured.');
  expect(comments()).toEqual([both('Well measured.', 'See me, Ana.'), 'Well measured.']);
});

it('what each of them reads, on their page, their report and a printed sheet: both for her, the pair’s for him, no label', async () => {
  const [feedback, sheets] = await Promise.all([
    import('../data-api/pieceFeedback.ts'),
    import('../data-api/reportFeedback.ts'),
  ]);
  parts = await pair();
  typed.typeRowLevel(ANA, 'plan', 3);
  graderAct.commentLeft(ANA, 'Good pair work.');
  type(ANA, 'See me, Ana.');
  giveBoth();
  const read = id => [
    feedback.readPieceFeedback(ID, id, LAB).comment,
    sheets.readReportFeedback(ID, id, 0).pieces[0].comment.join('\n\n'),
  ];
  expect(read('ana')).toEqual(Array(2).fill(both('Good pair work.', 'See me, Ana.')));
  expect(read('ben')).toEqual(Array(2).fill('Good pair work.'));
});

it('Mark Blank Cells: a pair with only its comment is blank but for the one with a line', async () => {
  await pair();
  graderAct.commentLeft(ANA, 'Good pair work.');
  expect([ANA, BEN].map(blanks.kindOf)).toEqual(['blank', 'blank']);
  type(ANA, 'See me, Ana.');
  expect([ANA, BEN].map(blanks.kindOf)).toEqual([null, 'blank']);
});

/* On a row, in Assignments: the line for one student holds what was hers there before the row was the pair's. */
const rowLines = row => {
  const { line } = block.readBlock(ID, LAB, 'ana', '').rows.find(({ rowId }) => rowId === row);
  return line.alone.map(({ first, comment }) => [first, comment.text]);
};
const partsOn = (at, row) =>
  Object.fromEntries(
    Object.values(parts.changes.read(ID, `${at.studentId}/${LAB}`).parts)
      .filter(({ criterion, competency }) => (criterion ?? competency) === row)
      .map(({ part, put }) => [part, put]),
  );

it('hers on a rubric’s row is on her line there, and changed there leaves the pair’s comment', async () => {
  parts = await open({ rubric: 'talks' });
  marking.giveRowComment(ANA, 'crit', 'comment', 'Ana, plan first.');
  inPairs();
  blockAct.rowCommentLeft(ANA, 'crit', 'comment', 'Plan together.');
  expect(rowLines('crit')).toEqual([
    ['Ana Only:', 'Ana, plan first.'],
    ['Ben Only:', ''],
  ]);
  blockAct.rowCommentLeft(ANA, 'crit', 'own', 'Ana, plan aloud.');
  expect([partsOn(ANA, 'crit'), partsOn(BEN, 'crit')]).toEqual([
    { line: 'Plan together.', own: 'Ana, plan aloud.' },
    { line: 'Plan together.' },
  ]);
  undo.undoLast(ID);
  expect(rowLines('crit')[0]).toEqual(['Ana Only:', 'Ana, plan first.']);
  expect(partsOn(ANA, 'crit').line).toBe(both('Plan together.', 'Ana, plan first.'));
});

it('hers on a competency is on her line there too, to change or take off', async () => {
  parts = await open(LEVELS);
  marking.giveRowComment(ANA, 'plan', 'comment', 'Ana, plan first.');
  inPairs();
  blockAct.rowCommentLeft(ANA, 'plan', 'comment', 'Plan together.');
  expect(rowLines('plan')).toEqual([['Ana Only:', 'Ana, plan first.']]);
  blockAct.rowCommentLeft(ANA, 'plan', 'own', 'Ana, plan aloud.');
  expect(lines()).toEqual([both('Plan together.', 'Ana, plan aloud.'), 'Plan together.']);
  blockAct.rowCommentLeft(ANA, 'plan', 'own', '');
  expect([lines(), rowLines('plan')]).toEqual([['Plan together.', 'Plan together.'], []]);
});

it('scored on a rubric in the same save as it is made a pair’s, or after, what is hers on a row doesn’t reach him', async () => {
  for (const isAtOnce of [true, false]) {
    parts = await open(LEVELS);
    typed.typeRowLevel(ANA, 'plan', 3);
    marking.giveRowComment(ANA, 'plan', 'comment', 'Ana, plan first.');
    const onRubric = { scoring: 'rubric', rubricId: 'talks' };
    if (isAtOnce) save({ ...onRubric, together: { way: 'pair', pairs: [['ana', 'ben']] } });
    else {
      inPairs();
      save(onRubric);
    }
    typed.typeRowLevel(ANA, 'crit', 2);
    expect(partsOn(ANA, 'crit')).toMatchObject({ level: { level: 2 }, line: 'Ana, plan first.' });
    expect(partsOn(BEN, 'crit')).toEqual({ level: { level: 2, sign: 0 } });
  }
});

it('a row graded for each student, given back to the pair, gives him her level, and not what is hers alone', async () => {
  const each = await import('../data-api/eachStudent.ts');
  parts = await open(LEVELS);
  typed.typeRowLevel(ANA, 'ask', 3);
  marking.giveRowComment(ANA, 'ask', 'comment', 'Ana, ask more.');
  inPairs();
  for (const isEach of [true, false]) each.setEachRows(ID, LAB, [{ rowId: 'ask', isEach }]);
  expect(levels('ask')).toEqual([3, 3]);
  expect(partsOn(BEN, 'ask')).toEqual({ level: { level: 3, sign: 0 } });
});

/* What Undo and going back to the group do with words, when others came or went in between. */
it('Undo of the pair’s comment gives one who is back from Missing the pair’s words from before, and never his partner’s', async () => {
  await pair();
  marks.setStatus(BEN, 'missing');
  type(ANA, 'See me, Ana.');
  graderAct.commentLeft(ANA, 'Good pair work.');
  marks.setStatus(BEN, null);
  expect(comments()).toEqual([both('Good pair work.', 'See me, Ana.'), 'Good pair work.']);
  undo.undoLast(ID);
  expect(comments()).toEqual(['See me, Ana.', '']);
  undo.redoLast(ID);
  expect(comments()).toEqual([both('Good pair work.', 'See me, Ana.'), 'Good pair work.']);
});

it.each([
  [
    'the whole work',
    at => typed.typeComment(at, 'See me, Ana.'),
    act => act.commentLeft(ANA, 'Good pair work.'),
    comments,
  ],
  [
    'a row',
    at => marking.giveRowComment(at, 'plan', 'comment', 'See me, Ana.'),
    act => act.rowCommentLeft(ANA, 'plan', 'comment', 'Good pair work.'),
    lines,
  ],
])(
  'a comment typed for her, then one for the pair in the same box, are two to undo: on %s',
  async (_, first, next, read) => {
    await open(LEVELS);
    first(ANA);
    inPairs();
    next(graderAct);
    expect(read()).toEqual([both('Good pair work.', 'See me, Ana.'), 'Good pair work.']);
    undo.undoLast(ID);
    expect(read()).toEqual(['See me, Ana.', '']);
    // And one for the pair, then one for her once she is graded separately.
    await pair();
    next(graderAct);
    groupRows.gradeSeparately(ANA);
    first(ANA);
    undo.undoLast(ID);
    expect(read()).toEqual(['Good pair work.', 'Good pair work.']);
  },
);

it.each([
  ['the whole work', () => groupRows.gradeSeparately(ANA), () => groupRows.backToGroup(ANA)],
  ['a row', () => groupRows.gradeRowSeparately(ANA, 'plan'), () => groupRows.backToGroupOnRow(ANA, 'plan')],
])(
  'Grade Separately by mistake and back while he is out: the pair’s words are still the pair’s, on %s',
  async (_, go, back) => {
    await pair();
    typed.typeRowLevel(ANA, 'plan', 3);
    graderAct.commentLeft(ANA, 'Good pair work.');
    graderAct.rowCommentLeft(ANA, 'plan', 'comment', 'Plan together.');
    marks.setStatus(BEN, 'missing');
    go();
    back();
    marks.setStatus(BEN, null);
    expect([levels('plan'), comments(), lines()]).toEqual([
      [3, 3],
      ['Good pair work.', 'Good pair work.'],
      ['Plan together.', 'Plan together.'],
    ]);
    expect(herLine()).toEqual(['', '']);
  },
);

it('hers from before they were a pair, emptied and undone, never reaches him, back from Missing since', async () => {
  await open(LEVELS);
  marks.setStatus(BEN, 'missing');
  typed.typeComment(ANA, 'See me, Ana.');
  typed.typeStatus(ANA, 'late');
  typed.typeComment(ANA, '');
  const emptied = undo.lastChange(ID);
  inPairs();
  marks.setStatus(BEN, null);
  undo.undoChange(emptied);
  expect(comments()).toEqual(['See me, Ana.', '']);
});

it('Redo of Back to Group Grade gives the pair’s words and hers as they were, each still their own', async () => {
  await pair();
  graderAct.commentLeft(ANA, 'Good pair work.');
  groupRows.gradeSeparately(ANA);
  graderAct.commentLeft(ANA, 'See me, Ana.');
  groupRows.backToGroup(ANA);
  graderAct.ownLineLeft(ANA, 'Bring your plan.');
  groupRows.gradeSeparately(ANA);
  groupRows.backToGroup(ANA);
  undo.undoLast(ID);
  undo.redoLast(ID);
  expect([comments(), herLine()]).toEqual([
    [both('Good pair work.', 'Bring your plan.'), 'Good pair work.'],
    ['Bring your plan.', ''],
  ]);
  graderAct.commentLeft(BEN, 'Better.');
  expect(comments()).toEqual([both('Better.', 'Bring your plan.'), 'Better.']);
});

it('a comment typed while she is graded separately and undone: the pair’s words are still the pair’s once she is back', async () => {
  await pair();
  graderAct.commentLeft(ANA, 'Good pair work.');
  groupRows.gradeSeparately(ANA);
  marks.setStatus(BEN, 'missing');
  graderAct.commentLeft(ANA, 'See me, Ana.');
  undo.undoLast(ID);
  groupRows.backToGroup(ANA);
  undo.undoLast(ID);
  groupRows.backToGroup(ANA);
  marks.setStatus(BEN, null);
  expect([comments(), herLine()]).toEqual([
    ['Good pair work.', 'Good pair work.'],
    ['', ''],
  ]);
});

/* Groups students make themselves, with a code: nobody saves them, so nothing is noted as they are made. */
const JOINED = '2026-10-06T09:00:00Z';
const team = (id, ...members) => [
  {
    thing: 'team',
    id,
    fields: {
      work: LAB,
      code: 'BCDF',
      startedBy: members[0],
      members: members.map(student => ({ student, joined: JOINED, left: null })),
      needsOk: false,
      askedAt: JOINED,
      answer: null,
    },
  },
];
const makeTeam = (...members) => parts.things.make(ID, team('team', ...members));
const OWN_GROUPS = { ...LEVELS, selfGroups: 'yes' };
/** As it was written before anything was noted. */
const wroteBefore = (student, part, put, more = {}) =>
  parts.changes.add(ID, [{ student, work: LAB, part, put, ...more }]);

it.each([
  [
    'written now',
    () => {
      typed.typeComment(ANA, 'See me, Ana.');
      marking.giveRowComment(ANA, 'plan', 'comment', 'Ana, plan first.');
    },
  ],
  [
    'written before it was noted whose they are',
    () => {
      wroteBefore('ana', 'comment', 'See me, Ana.');
      wroteBefore('ana', 'line', 'Ana, plan first.', { competency: 'plan' });
    },
  ],
])('a comment to one who works alone stays hers when she and another make a group: %s', async (_, write) => {
  parts = await open(OWN_GROUPS);
  write();
  makeTeam('ana', 'ben');
  // The group's boxes don't show it, from the moment they are a group.
  const boxes = marking.readBoxes(ID, 'ana', LAB);
  expect([boxes.comment, boxes.own, boxes.rows.plan.comment]).toEqual(['', 'See me, Ana.', '']);
  typed.typeRowLevel(ANA, 'ask', 3);
  expect([levels('ask'), comments(), lines()]).toEqual([
    [3, 3],
    ['See me, Ana.', ''],
    ['Ana, plan first.', ''],
  ]);
  undo.undoLast(ID);
  undo.redoLast(ID);
  // He is Missing and back, set apart and back, and a third joins: still nobody has it but her.
  marks.setStatus(BEN, 'missing');
  marks.setStatus(BEN, null);
  groupRows.gradeSeparately(BEN);
  groupRows.backToGroup(BEN);
  parts.things.make(ID, team('team', 'ana', 'ben', 'cal'));
  typed.typeRowLevel(BEN, 'ask', 2);
  expect([comments(), marks.readMark(CAL).comment]).toEqual([['See me, Ana.', ''], '']);
  expect(marks.readMark(CAL).levels.ask.level).toBe(2);
  // Written for the group, it reaches all of it.
  graderAct.commentLeft(ANA, 'Good group work.');
  marks.setStatus(CAL, 'missing');
  marks.setStatus(CAL, null);
  expect([comments(), marks.readMark(CAL).comment]).toEqual([
    [both('Good group work.', 'See me, Ana.'), 'Good group work.'],
    'Good group work.',
  ]);
});

it('a comment for a group students made reaches one who was out, one graded separately and one who joins later', async () => {
  parts = await open(OWN_GROUPS);
  makeTeam('ana', 'ben');
  marks.setStatus(BEN, 'missing');
  graderAct.commentLeft(ANA, 'Good group work.');
  marks.setStatus(BEN, null);
  expect(comments()).toEqual(['Good group work.', 'Good group work.']);
  groupRows.gradeSeparately(BEN);
  graderAct.commentLeft(ANA, 'Even better.');
  graderAct.rowCommentLeft(ANA, 'plan', 'comment', 'Plan together.');
  groupRows.backToGroup(BEN);
  parts.things.make(ID, team('team', 'ana', 'ben', 'cal'));
  typed.typeRowLevel(BEN, 'ask', 2);
  expect([comments(), lines(), marks.readMark(CAL).comment]).toEqual([
    ['Even better.', 'Even better.'],
    ['Plan together.', 'Plan together.'],
    'Even better.',
  ]);
});

it('hers stays hers when the teacher changes the group students made', async () => {
  parts = await open(OWN_GROUPS);
  wroteBefore('ana', 'comment', 'See me, Ana.');
  makeTeam('ana', 'ben');
  parts.teams.regroup(ID, LAB, [['ana', 'ben', 'cal']]);
  typed.typeRowLevel(ANA, 'ask', 2);
  expect(levels('ask')).toEqual([2, 2]);
  expect([comments(), marks.readMark(CAL).comment]).toEqual([['See me, Ana.', ''], '']);
});

it('written to her while her partner is off the roster, it is hers when he is back', async () => {
  parts = await open({ ...LEVELS, way: 'pair', groups: [['ana', 'ben']] });
  parts.things.set(ID, 'student', 'ben', { here: false });
  graderAct.commentLeft(ANA, 'See me, Ana.');
  expect(marking.readBoxes(ID, 'ana', LAB).comment).toBe('See me, Ana.');
  parts.things.set(ID, 'student', 'ben', { here: true });
  typed.typeRowLevel(ANA, 'plan', 3);
  expect([levels('plan'), comments()]).toEqual([
    [3, 3],
    ['See me, Ana.', ''],
  ]);
});

it('hers stays hers when the teacher saves groups in the form, and then says No to the one students made', async () => {
  parts = await open(OWN_GROUPS);
  wroteBefore('ana', 'comment', 'See me, Ana.');
  makeTeam('ana', 'ben');
  parts.work.set(ID, LAB, { way: 'pair', groups: [['ana', 'ben']] });
  parts.teams.answer(ID, 'team', 'no');
  typed.typeRowLevel(ANA, 'ask', 2);
  expect([levels('ask'), comments()]).toEqual([
    [2, 2],
    ['See me, Ana.', ''],
  ]);
});

it('the same words told to two, each alone, don’t reach a third once students may make groups', async () => {
  parts = await open(LEVELS);
  typed.typeComment(ANA, 'See me.');
  typed.typeComment(BEN, 'See me.');
  parts.work.set(ID, LAB, { selfGroups: 'yes' });
  makeTeam('ana', 'ben', 'cal');
  typed.typeRowLevel(ANA, 'ask', 2);
  expect([comments(), marks.readMark(CAL).comment]).toEqual([['See me.', 'See me.'], '']);
});

it('a grade typed on one who has just joined is the group’s, and nobody is set apart; what he was told alone stays his', async () => {
  parts = await open(OWN_GROUPS);
  makeTeam('ana', 'ben');
  typed.typeRowLevel(ANA, 'plan', 3);
  graderAct.commentLeft(ANA, 'Good group work.');
  typed.typeComment(CAL, 'See me, Cal.');
  parts.things.set(ID, 'team', 'team', {
    members: ['ana', 'ben', 'cal'].map(student => ({ student, joined: JOINED, left: null })),
  });
  typed.typeRowLevel(CAL, 'plan', 4);
  expect([levels('plan'), comments(), apart()]).toEqual([[4, 4], ['Good group work.', 'Good group work.'], []]);
  expect(marks.readMark(CAL)).toMatchObject({
    comment: both('Good group work.', 'See me, Cal.'),
    levels: { plan: { level: 4 } },
  });
  undo.undoLast(ID);
  expect([levels('plan'), comments(), marks.readMark(CAL).comment]).toEqual([
    [3, 3],
    ['Good group work.', 'Good group work.'],
    'See me, Cal.',
  ]);
});

/* Words from before it was noted whose they are, in a group students made. */
it('hers stays hers in a class restored from a backup, though nothing was given to the group before it', async () => {
  parts = await open(OWN_GROUPS);
  wroteBefore('ana', 'comment', 'See me, Ana.');
  wroteBefore('ana', 'line', 'Ana, plan first.', { competency: 'plan' });
  makeTeam('ana', 'ben');
  const { marks: saved } = backup.classFile(parts.changes, ID);
  expect(saved.find(({ student }) => student === 'ana').parts.find(({ part }) => part === 'wrote').put).toEqual({
    'comment/': { put: 'See me, Ana.', from: null },
    'line/plan': { put: 'Ana, plan first.', from: null },
  });
});

it('hers stays hers when a row graded for each student is made the group’s again', async () => {
  parts = await open(OWN_GROUPS);
  wroteBefore('ana', 'line', 'Ana, plan first.', { competency: 'plan' });
  makeTeam('ana', 'ben');
  for (const isEach of [true, false]) parts.eachStudent.set(ID, LAB, [{ row: 'plan', isEach }]);
  typed.typeRowLevel(BEN, 'plan', 2);
  expect([levels('plan'), lines(), apart()]).toEqual([[2, 2], ['Ana, plan first.', ''], []]);
});

/* A member who came in with nothing, or with a grade of their own, and is the first in the group: its card is the group's all
   the same (docs/decisions/2026-12-29-a-mark-on-one-who-joined-a-group.md). */
const TRIO = { ...LEVELS, way: 'group', groups: [['cal', 'ana', 'ben']] };
const three = row => [...levels(row), marks.readMark(CAL).levels[row]?.level ?? null];
const groupsFirst = async own => {
  parts = await open(TRIO);
  groupRows.gradeSeparately(CAL);
  typed.typeRowLevel(ANA, 'plan', 3);
  if (own) typed.typeRowLevel(CAL, 'plan', own);
  parts.changes.add(ID, [{ student: 'cal', work: LAB, part: 'separate', put: null }]);
  changes.noteChoice();
};

it('the group’s card shows and saves to one who has its grade, in the Grader, on the phone and in Assignments', async () => {
  const cards = [
    () => grader.readGrader({ ...PLACE, studentId: 'cal' }).cell,
    () => ({ ...CAL, studentId: phone._swiperUnits(ID, assessments.readAssessment(ID, LAB))[0].st.id }),
    () => ({ ...CAL, studentId: block.readCardGrading(ID, LAB, ['ana', 'ben', 'cal']).blocks[0].studentId }),
  ];
  for (const card of cards) {
    // Cal's own stays his, and he is graded separately.
    await groupsFirst(1);
    expect(card().studentId).toBe('ana');
    typed.typeRowLevel(card(), 'plan', 4);
    expect([three('plan'), apart()]).toEqual([[4, 4, 1], ['cal']]);
    // With nothing of his own, he has the group's.
    await groupsFirst(null);
    expect(card().studentId).toBe('ana');
    typed.typeRowLevel(card(), 'plan', 4);
    expect([three('plan'), apart()]).toEqual([[4, 4, 4], []]);
  }
});

it('Set Everyone To and Set Unmarked To write over nobody’s: one who joined with nothing takes the group’s grade', async () => {
  await groupsFirst(null);
  fills.setEveryone(ID, LAB, { level: 2, plusMinus: 0 });
  // The row nobody has a level on takes the one pressed.
  expect([three('plan'), three('ask'), apart()]).toEqual([[3, 3, 3], [2, 2, 2], []]);
  undo.undoLast(ID);
  expect([three('plan'), three('ask'), apart()]).toEqual([[3, 3, null], [null, null, null], []]);
  parts = await open({ scoring: 'points', outOf: 10, way: 'group', groups: [['cal', 'ana', 'ben']] });
  groupRows.gradeSeparately(CAL);
  typed.typePoints(ANA, 7);
  parts.changes.add(ID, [{ student: 'cal', work: LAB, part: 'separate', put: null }]);
  changes.noteChoice();
  fills.fillUnmarked(ID, LAB);
  expect([[ANA, BEN, CAL].map(each => marks.readMark(each).points), apart()]).toEqual([[7, 7, 7], []]);
});

it('a mark given on one with a grade of his own goes home to him alone, and Mark Blank Cells marks one who joined with nothing', async () => {
  const isReturned = student => Boolean(parts.changes.read(ID, `${student}/${LAB}`).returned.given);
  await groupsFirst(1);
  typed.typeRowLevel(CAL, 'plan', 2);
  expect([three('plan'), apart(), groups.gradedWith(CAL), groups.gradedWith(ANA)]).toEqual([
    [3, 3, 2],
    ['cal'],
    ['cal'],
    ['ana', 'ben'],
  ]);
  parts.changes.add(
    ID,
    groups.gradedWith(CAL).map(student => ({ student, work: LAB, part: 'return', put: true })),
  );
  expect(['ana', 'ben', 'cal'].map(isReturned)).toEqual([false, false, true]);
  // He has it now, so Undo leaves it.
  undo.undoLast(ID);
  expect([three('plan'), apart()]).toEqual([[3, 3, 2], ['cal']]);
  await groupsFirst(null);
  blankCells.markBlankCells(ID, LAB, ['ana', 'ben', 'cal'], 'missing');
  expect([ANA, BEN, CAL].map(each => marks.readMark(each).status)).toEqual([null, null, 'missing']);
  blankCells.unmarkBlankCells(ID, LAB);
  // No longer Missing, he has the group's, as anyone in it.
  expect([three('plan'), apart()]).toEqual([[3, 3, 3], []]);
});

it('a row that everyone with the group’s grade is apart on saves to nobody, not to the one with a grade of his own', async () => {
  await groupsFirst(1);
  typed.typeRowLevel(ANA, 'ask', 3);
  // Set apart by that, he comes back in with his own.
  parts.changes.add(ID, [{ student: 'cal', work: LAB, part: 'separate', put: null }]);
  changes.noteChoice();
  for (const each of [ANA, BEN]) groupRows.gradeRowSeparately(each, 'plan');
  const place = { ...PLACE, studentId: 'ana' };
  expect(grader.readGrader(place).cards.find(({ rowId }) => rowId === 'plan').own.savesFor).toBe(null);
  expect(rowsOf.rowCellNow(place, 'plan', null)).toBe(null);
  const [group] = blocks.readBlocks(ID, LAB);
  expect(blocks.readRowLines(ID, LAB, group, 'plan').group).toBe(null);
  fills.fillBlock(ID, LAB, group, { level: 4, plusMinus: 0 });
  expect(three('plan')).toEqual([4, 4, 1]);
});
