/**
 * What a student is given by the new Grader and when, whose work still counts as waiting, and what Unsubmit offers, on
 * Demo Mode's class (docs/plans/grader-parity.md: returning, revisions, quizzes and the counts).
 */
import { CID, useDemoClass } from './helpers/demo-class.js';
import { expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { openPage } from '../data-api/pageMarks.ts';
import { openPins } from '../data-api/pins.ts';
import { confirmQuiz } from '../data-api/quizConfirm.ts';
import { keepReflection, readReflection, setReportNote } from '../data-api/reflection.ts';
import { readReturnLists } from '../data-api/returns.ts';
import { askForRevision, mayRevise } from '../data-api/revisions.ts';
import { boxTicked, commentLeft, levelPicked, scoreLeft, statusPicked } from '../features/grader/model/act.ts';
import { readGrader } from '../features/grader/model/grader.ts';
import { openOn } from '../features/grader/model/queue.ts';
import { returnAgreed, returnChose } from '../features/grader/model/returning.ts';

useDemoClass();
const LAB = 'sci8a4'; // Fatima's writing, ticks
const PHOTOS = 'sci8a1'; // the cell lab
const PAIRS = 'sci8a21';
const cell = (studentId, assessmentId) => ({ classId: CID, studentId, assessmentId });
const place = (studentId, assessmentId, more = {}) => ({
  ...openOn({ ...cell(studentId, assessmentId), order: [], byGroup: false, opened: null, isFirst: false }, studentId),
  ...more,
});
const page = (...at) => readGrader(place(...at));
const row = (studentId, assessmentId, n = 0) => page(studentId, assessmentId).cards[n].rowId;
const sees = choice => {
  setStudentPageSwitch(CID, true, choice);
  setCourseSendWork(CID, { send_work: true });
  noteChoice();
};
/** The levels a student has been given on a piece, and its comment. */
const given = (studentId, assessmentId) => {
  const list = (getReturnedScores(CID)[studentId] ?? []).filter(each => each.assessmentId === assessmentId);
  return { levels: list.map(({ score }) => score).filter(Boolean), note: list.map(({ note }) => note).join('') };
};
const work = more => {
  const sent = getCourseSubmissions(CID);
  saveDemoStudentWork(CID, { ...sent, ...more(sent) });
  noteChoice();
};
const settings = (assessmentId, more) =>
  work(({ assessments }) => ({
    assessments: [
      ...assessments.filter(({ id }) => id !== assessmentId),
      { ...getAssessmentStudentWork(CID, assessmentId), id: assessmentId, ...more },
    ],
  }));
const waits = assessmentId => GraderWork.workCounts(CID, assessmentId).ids.tograde;
/** Each student is graded alone on it. */
const single = assessmentId => {
  const alone = each => ({ ...each, collaboration: 'none', pairs: [] });
  saveAssessments(
    CID,
    getAssessments(CID).map(each => (each.id === assessmentId ? alone(each) : each)),
  );
  noteChoice();
};
/** The student sends a second try. */
const sendAgain = async (studentId, assessmentId) => {
  const { files } = getStudentSubmission(CID, studentId, assessmentId);
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 60_000 });
  try {
    expect(sendStudentRevision(CID, studentId, assessmentId, files, 'Done.', studentId).ok).toBe(true);
  } finally {
    vi.useRealTimers();
  }
  noteChoice();
};
const askAgain = async (studentId, assessmentId, { isIn = true } = {}) => {
  const ask = { whatToFix: 'Label it.', reviseBy: '', rowId: null };
  expect(await askForRevision(cell(studentId, assessmentId), ask)).toBe('');
  if (isIn) await sendAgain(studentId, assessmentId);
};
const TICK = { id: 't1', type: 'tick', color: 'green', at: { x: 0.5, y: 0.5 } };

/** What the student's own page is given of a grade, by the rule it uses. */
const studentHas = (studentId, assessmentId) =>
  GradeState.studentCopy(
    getGradeReturn(CID, studentId, assessmentId),
    null,
    getAssignmentStatus(CID, studentId, assessmentId),
  );

it('in a class where students see each save there is no Return, but for a grade left waiting from before (Q3)', () => {
  sees('on_return');
  levelPicked(cell('st1', PHOTOS), row('st1', PHOTOS), 1);
  expect(given('st1', PHOTOS).levels).not.toContain(1);
  const left = structuredClone(getGradeReturns(CID));
  sees('on_save');
  levelPicked(cell('st2', PHOTOS), row('st2', PHOTOS), 1);
  expect(given('st2', PHOTOS).levels).toContain(1);
  expect(page('st2', PHOTOS).returning.button.action).toBe('revise');
  // The switch gives what waits. This one the server still has as waiting.
  _loadGradeReturns(CID, left);
  noteChoice();
  expect(page('st1', PHOTOS).returning).toMatchObject({ mark: 'Draft', button: { action: 'returnNext' } });
});

it('Missing shows the student no grade, and Excused the one that came back (Q15)', () => {
  sees('on_return');
  const first = row('st1', PHOTOS);
  levelPicked(cell('st1', PHOTOS), first, 2);
  returnAgreed(place('st1', PHOTOS), 'return');
  levelPicked(cell('st1', PHOTOS), first, 4);
  const level = () => studentHas('st1', PHOTOS)?.criteria[first].value ?? null;
  expect(level()).toBe(2);
  statusPicked(cell('st1', PHOTOS), 'missing');
  expect(level()).toBe(null);
  statusPicked(cell('st1', PHOTOS), 'excused');
  expect(level()).toBe(2);
});

it('marks on a page wait for a first grade to go with, a Note for the Report is no draft, and the photo stays as sent (Q9 H19)', async () => {
  sees('on_return');
  settings(PAIRS, { students_send: 'photos' });
  single(PAIRS);
  const [student] = waits(PAIRS);
  const photo = () => JSON.stringify(getStudentSubmission(CID, student, PAIRS).files);
  const [{ id }] = JSON.parse(photo());
  const before = photo();
  expect((await openPage(CID, id).save([TICK])).result).toBe('saved');
  expect(photo()).toBe(before);
  expect(page(student, PAIRS).returning.button).toMatchObject({ action: 'return', isOff: true });

  levelPicked(cell(student, PAIRS), row(student, PAIRS), 3);
  expect(getStudentMarkup(CID, student, PAIRS).files).toEqual([]);
  returnAgreed(place(student, PAIRS), 'return');
  expect(getStudentMarkup(CID, student, PAIRS).files).toMatchObject([{ file_id: id }]);
  expect(setReportNote(cell(student, PAIRS), 'Compared two lenses.').saved).toBe(true);
  expect(page(student, PAIRS).returning.mark).toBe('');
  await openPage(CID, id).save([TICK, { ...TICK, id: 't2' }]);
  expect(page(student, PAIRS).returning).toMatchObject({
    mark: 'Draft',
    button: { action: 'returnNext', isOff: false },
  });
});

it('comments on writing go to the student as each is saved where grades aren’t held (G12)', async () => {
  const pinned = async () => {
    const pins = await openPins(cell('st8', LAB), 'demo-sub-st8-sci8a4', 4000);
    const one = { id: crypto.randomUUID(), start: 0, end: 4, text: 'Which one?' };
    await pins.change(all => [...all, one]);
    const { given: has } = await getWritingComments(CID, { id: 'demo-sub-st8-sci8a4' });
    return (has ?? []).some(({ id }) => id === one.id);
  };
  sees('on_return');
  expect(await pinned()).toBe(false);
  sees('on_save');
  expect(await pinned()).toBe(true);
});

it('takes a student out of To Grade for a tick or a comment, for a mark only on a revision, and never for Late (C9)', async () => {
  sees('on_return');
  single(PAIRS);
  const [ticked, said, late, drawn] = waits(PAIRS);
  const [{ id: box }] = page(ticked, PAIRS).cards[0].levels.flatMap(({ checks }) => checks);
  const mark = async id => openPage(CID, getStudentSubmission(CID, id, PAIRS).files[0].id).save([TICK]);
  boxTicked(cell(ticked, PAIRS), row(ticked, PAIRS), box, true);
  commentLeft(cell(said, PAIRS), 'Label the ray.');
  statusPicked(cell(late, PAIRS), 'late');
  expect((await mark(drawn)).result).toBe('saved');
  const left = waits(PAIRS);
  expect([ticked, said, late, drawn].map(id => left.includes(id))).toEqual([false, false, true, true]);

  await askAgain(said, PAIRS);
  expect(waits(PAIRS)).toContain(said);
  // Looking back at the first try, Unsubmit isn't offered: it would put back the second (B17).
  expect(page(said, PAIRS).unsubmit).not.toBe(null);
  expect(page(said, PAIRS, { isFirst: true }).unsubmit).toBe(null);
  await mark(said);
  expect(waits(PAIRS)).not.toContain(said);
});

it('asks for one try at a time, and leaves it out of To Return while it is out and until it is graded (R6 Q20)', async () => {
  sees('on_return');
  single(PAIRS);
  const [out, other] = waits(PAIRS);
  commentLeft(cell(out, PAIRS), 'Label the ray.');
  expect(mayRevise(CID, out, PAIRS)).toBe(true);
  await askAgain(out, PAIRS, { isIn: false });
  expect(mayRevise(CID, out, PAIRS)).toBe(false);
  expect(await askForRevision(cell(out, PAIRS), { whatToFix: 'Again.', reviseBy: '', rowId: null })).not.toBe('');
  expect(getRevisionRequest(CID, out, PAIRS).what_to_fix).toBe('Label it.');
  commentLeft(cell(other, PAIRS), 'Good.');
  const waiting = () => readReturnLists(CID, PAIRS).toReturn;
  expect(waiting()).toEqual([other]);
  await sendAgain(out, PAIRS);
  expect(waiting()).toEqual([other]);
  expect(page(out, PAIRS).returning.button.isOff).toBe(true);
  levelPicked(cell(out, PAIRS), row(out, PAIRS), 4);
  expect(waiting().toSorted()).toEqual([out, other].toSorted());
});

it('compares only the Result on points (R14)', async () => {
  sees('on_return');
  const POINTS = 'sci8q1';
  settings(POINTS, { students_send: 'photos' });
  const [photo] = getCourseSubmissions(CID).submissions.filter(({ files }) => files.length === 1);
  work(({ submissions }) => ({
    submissions: [...submissions, { ...photo, id: 'quiz-1', assessment_id: POINTS, enrollment_id: 'st1' }],
  }));
  scoreLeft(cell('st1', POINTS), '6');
  await askAgain('st1', POINTS);
  scoreLeft(cell('st1', POINTS), '9');
  const { rows, result } = page('st1', POINTS).revision;
  expect(rows).toEqual([]);
  expect(result).toEqual({ before: '6', after: '9', isDraft: true });
});

it('names the partner a search is hiding in what it returns (Q19)', () => {
  sees('on_return');
  const [mine, partner] = getAssessments(CID)
    .find(({ id }) => id === PAIRS)
    .pairs.find(pair => pair.includes('st16'));
  levelPicked(cell(mine, PAIRS), row(mine, PAIRS), 3);
  const { question } = returnChose(place('st1', PAIRS, { order: ['st1', mine] }), 'returnAll');
  expect(question).toMatchObject({ title: 'Return 2 Grades Now?', yes: 'Return 2 Graded' });
  expect(question.message).toMatch(/Aiden and Olivia/);
  returnAgreed(place('st1', PAIRS, { order: ['st1', mine] }), 'returnAll');
  expect(given(partner, PAIRS).levels).toContain(3);
});

it('still counts a quiz to grade after a level given in the Grader, until Confirm (S4)', async () => {
  sees('on_return');
  const QUIZ = 'sci8-quiz-plant-growth';
  const [unassessed] = Object.keys(QuizPiece.assessing(CID, QUIZ));
  const assessed = waits(QUIZ).find(id => !(id in QuizPiece.assessing(CID, QUIZ)));
  for (const id of [assessed, unassessed])
    for (const { rowId } of page(id, QUIZ).cards) levelPicked(cell(id, QUIZ), rowId, 3);
  expect(waits(QUIZ)).toEqual(expect.arrayContaining([assessed, unassessed]));
  confirmQuiz(CID, QUIZ, []);
  await null; // the counts are kept until the page is idle
  expect(waits(QUIZ)).toContain(unassessed);
  expect(waits(QUIZ)).not.toContain(assessed);
});

it('keeps a plan and what went well as one observation, however often it is pressed (N32)', () => {
  sees('on_return');
  setCourseFeedbackOptions(CID, { reflect_on_feedback: true }, crypto.randomUUID());
  commentLeft(cell('st1', PHOTOS), 'Good.');
  returnAgreed(place('st1', PHOTOS), 'return');
  const says = { makes_sense: 'yes', plan: 'Label the parts.', went_well: 'My drawing.' };
  expect(sendStudentReflection(CID, 'st1', PHOTOS, says, 'st1').ok).toBe(true);
  noteChoice();
  const kept = () => (getQuickObs(CID).st1 ?? []).filter(({ text }) => text.includes('Label the parts.'));
  expect([keepReflection(cell('st1', PHOTOS)), keepReflection(cell('st1', PHOTOS))]).toEqual([true, true]);
  noteChoice();
  expect(kept().map(({ text }) => text)).toEqual([
    expect.stringMatching(/“Label the parts.” Went well: “My drawing.”/),
  ]);
  expect(readReflection(CID, 'st1', PHOTOS).isKept).toBe(true);
});
