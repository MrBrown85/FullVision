/**
 * What a family is given, on Demo Mode's class: the grade Write Comments and the list show is the one that prints, from
 * returned work only; and every comment, total, observation and kept copy is that student's own, for that report.
 */
import { CID, setStyle, useDemoClass } from './helpers/demo-class.js';
import { createFakeIndexedDB } from './helpers/fake-indexeddb.js';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { loadCommentEngine } from '../data-api/commentEngine.ts';
import { readFacts, readHeadGrade } from '../data-api/commentFacts.ts';
import { readAnswers } from '../data-api/commentVoice.ts';
import { readAttendance, readSavedComment, saveAttendance, saveCommentChange } from '../data-api/commentSaved.ts';
import { readReportCard } from '../data-api/reportCard.ts';
import { keepCopy, markOfPages, openCopy, readCopies, readPrinted } from '../data-api/reportCopies.ts';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { draftsLeftOut, returnDrafts } from '../data-api/reportPrint.ts';
import { readReportBadges } from '../data-api/reportRoster.ts';
import { readReportSaid } from '../data-api/reportSaid.ts';
import { readStudentReport } from '../features/print-reports/model/report.ts';
import { attendance, ownWords } from '../features/print-reports/model/said.ts';
import { choose, setRowsOff, switchPart } from '../features/print-reports/model/setup.ts';
import { madeSetup } from '../features/print-reports/tests/made.ts';

useDemoClass();
beforeAll(() => {
  vi.stubGlobal('indexedDB', createFakeIndexedDB().indexedDB); // where a printed copy is kept
  return loadCommentEngine();
});
afterAll(() => vi.unstubAllGlobals());
const REPORT = 2;
const ids = () => getStudents(CID).map(({ id }) => id);
const placeOf = (studentId, report = REPORT) => ({ classId: CID, studentId, report });
const LAB = 'sci8a3';

/** One student's grade as it prints, as Write Comments heads it, and as the list has it. */
function grades(id) {
  noteChoice();
  const badges = readReportBadges(CID, id, REPORT);
  return {
    printed: readReportCard(CID, id, REPORT).card.courseGrade,
    head: readHeadGrade(placeOf(id), readFacts(placeOf(id))).grade,
    listed: badges.map(({ text, title }) => title || text).join(' · '),
  };
}

it.each(['proficiency', 'letter', 'both'])(
  'prints the grade Write Comments and the list show, and no draft moves it, in a %s class (B8 R1)',
  style => {
    setStyle(style);
    const before = ids().map(grades);
    expect(new Set(before.map(({ printed }) => printed)).size).toBeGreaterThan(2);
    for (const { printed, head, listed } of before) {
      expect(listed).toBe(printed);
      // The heading has the level as a figure, where paper has its word.
      if (style !== 'proficiency') expect(head.replaceAll(' · ', ' ')).toContain(printed.split(' · ').at(-1));
    }
    const now = getOverallProficiency(CID, 'st2');
    for (const piece of getAssessments(CID).filter(({ scoreMode }) => scoreMode === 'points'))
      setPointsScore(CID, 'st2', piece.id, 1);
    expect(getOverallProficiency(CID, 'st2')).not.toBe(now);
    expect(ids().map(grades)).toEqual(before);
  },
);

it('prints a student’s own feedback once it is returned, and never a Concern or another student’s (Y1 Y9 Z1)', () => {
  const told = () => {
    noteChoice();
    return ids().map(id => JSON.stringify(readReportFeedback(CID, id, REPORT)));
  };
  addQuickOb(CID, 'st1', 'Tired all week', [], 'concern', null, null, null, null);
  addQuickOb(CID, 'st1', 'Helped a friend', [], 'strength', null, null, null, null);
  Grader.setOverallComment(CID, 'st1', LAB, 'Name every source.');
  const holding = (pages, words) => ids().filter((_, at) => pages[at].includes(words));
  expect(holding(told(), 'Helped a friend')).toEqual(['st1']);
  expect(holding(told(), 'Tired all week')).toEqual([]);
  expect(holding(told(), 'Name every source.')).toEqual([]);
  Grader.returnGrades(CID, LAB, ['st1']);
  expect(holding(told(), 'Name every source.')).toEqual(['st1']);
});

it('saves a comment and the attendance to that student and report alone, and new words need approving again (K19 M7)', () => {
  const all = () =>
    ids().flatMap(id =>
      [1, 2].map(report => [id, report, readSavedComment(placeOf(id, report)), readAttendance(placeOf(id, report))]),
    );
  const isMine = ([id, report]) => id === 'st2' && report === REPORT;
  const others = all().filter(row => !isMine(row));
  saveCommentChange(placeOf('st2'), { words: 'Ready to print.', approvedAt: '2026-12-01T18:00:00Z' });
  expect(readSavedComment(placeOf('st2')).approvedAt).not.toBe('');
  saveCommentChange(placeOf('st2'), { words: 'Changed since.' });
  saveAttendance(placeOf('st2'), 4, 1);
  noteChoice();
  expect(readSavedComment(placeOf('st2'))).toMatchObject({ words: 'Changed since.', approvedAt: '' });
  expect(all().filter(row => !isMine(row))).toEqual(others);
  const { comment, attendance } = readReportSaid(CID, 'st2', REPORT);
  expect(comment.map(({ words }) => words.map(({ text }) => text).join(''))).toEqual(['Changed since.']);
  expect(attendance).toMatchObject({ absent: 4, late: 1 });
  expect(JSON.stringify(readReportSaid(CID, 'st3', REPORT))).not.toContain('Changed since.');
});

it('names and returns only the drafts the reports being printed leave out (Z5 Z6)', () => {
  for (const id of ['st1', 'st2']) Grader.setOverallComment(CID, id, LAB, 'Seen.');
  noteChoice();
  const left = draftsLeftOut(CID, REPORT, ['st1']);
  expect(left).toMatchObject({ count: 1, pieces: [{ assessmentId: LAB, students: ['st1'] }] });
  expect(draftsLeftOut(CID, REPORT, ['st3'])).toBeNull();
  expect(returnDrafts(CID, left)).toBe(true);
  expect(['st1', 'st2'].map(id => GradeState.stateOf(CID, id, LAB))).toEqual([GradeState.RETURNED, GradeState.DRAFT]);
});

it('keeps each student’s own pages in the copy, under the report they were printed for (AA1 AA5)', async () => {
  const students = ['st1', 'st2'].map((studentId, at) => ({
    studentId,
    name: `Student ${at}`,
    sheets: at + 1,
    html: `<p>Pages of ${studentId}</p>`,
  }));
  const id = await keepCopy({ classId: CID, report: 2, reportName: 'Term 2', paper: 'letter', setup: {}, students });
  noteChoice();
  expect((await openCopy(CID, id)).students).toEqual(students);
  expect(readPrinted(CID, '2')).toEqual(
    Object.fromEntries(students.map(({ studentId, html }) => [studentId, markOfPages(html)])),
  );
  expect([readCopies(CID, '2').length, readCopies(CID, '1').length]).toEqual([1, 0]);
});

it('marks what the student wrote to the teacher alone private, so it is never quoted (I2)', () => {
  const profile = vi.spyOn(StudentVoice, 'profile').mockReturnValue({
    about: {
      goodAt: { q: { teacher_only: true }, v: { text: 'Drawing' } },
      hard: { q: {}, v: { text: 'Graphs' } },
      note: { q: {}, v: { text: 'It is loud at home' } },
    },
  });
  noteChoice();
  const answers = readAnswers(CID, 'st1').map(({ text, isPrivate }) => [text, isPrivate]);
  profile.mockRestore();
  expect(answers).toEqual([
    ['Drawing', true],
    ['Graphs', false],
    ['It is loud at home', true],
  ]);
});

it('asks only about work the report counts, with a partner graded together who isn’t printing, and says when a return failed (Z16 Z17 Z23)', () => {
  const [first, second] = getReportingTerms(CID);
  const inTerm = ({ starts_on: from, ends_on: to }) =>
    getAssessments(CID).find(({ date, rubricId }) => rubricId && date > from && date < to && date <= getTodayStr());
  const [early, late] = [inTerm(first), inTerm(second)];
  Object.assign(late, { collaboration: 'pair', pairs: [['st1', 'st2']] });
  // Still graded together: the one mark on both.
  const marks = getScores(CID);
  const theirs = id => marks[id].filter(({ assessmentId }) => assessmentId === late.id);
  marks.st2 = [...marks.st2.filter(entry => !theirs('st2').includes(entry)), ...structuredClone(theirs('st1'))];
  for (const id of ['st1', 'st2', 'st3']) Grader.setOverallComment(CID, id, late.id, 'Seen.');
  noteChoice();
  expect(draftsLeftOut(CID, 1, ['st1'])).toBeNull();
  const left = draftsLeftOut(CID, 2, ['st1']);
  expect(left.pieces.map(({ assessmentId, students }) => [assessmentId, students])).toEqual([
    [late.id, ['st1', 'st2']],
  ]);
  Grader.setOverallComment(CID, 'st1', early.id, 'Seen.');
  noteChoice();
  expect(draftsLeftOut(CID, 1, ['st1']).pieces.map(({ assessmentId }) => assessmentId)).toEqual([early.id]);

  // The first is returned and the second refused: it says so, and the first stays returned.
  const both = draftsLeftOut(CID, 2, ['st1']);
  expect(both.count).toBe(3);
  const { returnGrades } = Grader;
  const fails = vi.spyOn(Grader, 'returnGrades').mockReturnValue(null).mockImplementationOnce(returnGrades);
  expect(returnDrafts(CID, both)).toBe(false);
  fails.mockRestore();
  noteChoice();
  expect(both.pieces.map(({ assessmentId }) => GradeState.stateOf(CID, 'st1', assessmentId)).sort()).toEqual(
    [GradeState.DRAFT, GradeState.RETURNED].sort(),
  );
  expect(returnDrafts(CID, left)).toBe(true);
  expect(GradeState.stateOf(CID, 'st3', late.id)).toBe(GradeState.DRAFT);
});

it('prints the sentence with an IE deadline only while its date stands, and an approved comment as it was approved (U4)', () => {
  const words = 'Cece is on her way. Her work to clear the IE is due by [date]. She can ask for help.';
  const printed = more => {
    saveCommentChange(placeOf('st1'), { words, ...more });
    noteChoice();
    const { comment } = readReportSaid(CID, 'st1', REPORT);
    return comment.flatMap(({ words: all }) => all.map(({ text }) => text)).join('');
  };
  const dayFrom = days => new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-CA');
  const without = 'Cece is on her way. She can ask for help.';
  expect(printed({})).toBe(without);
  upsertTermRating(CID, 'st1', `term-${REPORT}`, { ieDeadline: dayFrom(3) });
  const named = parseLocalDate(dayFrom(3)).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  expect(printed({})).toBe(words.replace('[date]', named));
  upsertTermRating(CID, 'st1', `term-${REPORT}`, { ieDeadline: dayFrom(-3) });
  expect(printed({})).toBe(without);
  expect(printed({ approvedAt: '2026-12-01T18:00:00Z' })).toBe(words);
});

it('prints the year’s totals for both when one has no earlier number (S48)', () => {
  const setup = madeSetup('conference-pack');
  const printed = () => {
    noteChoice();
    const { counts, when } = attendance(readReportSaid(CID, 'st2', REPORT), setup);
    return [when, ...counts.map(({ count }) => count)];
  };
  saveAttendance(placeOf('st2', 1), 3, 1);
  saveAttendance(placeOf('st2', 2), 8, 5);
  expect(printed()).toEqual(['This Term', '5', '4']);
  saveAttendance(placeOf('st2', 1), 3, null);
  expect(printed()).toEqual(['Year to Date', '8', '5']);
});

it('a competency taken off Proficiency is still the one Next Steps and Progress in One Area name (S46)', () => {
  const each = choose(madeSetup('conference-pack'), 'proficiency', 'rows', 'each');
  const setup = switchPart(switchPart(each, 'progress', true, null), 'next-steps', true, null);
  const read = with_ => readStudentReport(CID, 'st1', REPORT, 'Term 2', with_).report.parts;
  const of = (parts, kind) => parts.find(part => part.kind === kind);
  const before = read(setup);
  const { name } = of(before, 'progress').progress;
  const row = of(before, 'standings')
    .table.groups.flatMap(({ rows }) => rows)
    .find(found => found.name === name);
  const after = read(setRowsOff(setup, 'proficiency', [{ id: row.competencyId, name }], null));
  const names = of(after, 'standings').table.groups.flatMap(({ rows }) => rows.map(found => found.name));
  expect(names).not.toContain(name);
  expect(of(after, 'progress')).toEqual(of(before, 'progress'));
  expect(of(after, 'steps')).toEqual(of(before, 'steps'));
  expect(of(after, 'steps').steps[0].name).toBe(name);
});

it('gives the student page no report comment, attendance, work habits or approval (AC3)', () => {
  const page = () => {
    noteChoice();
    return JSON.stringify([StudentView.reply(CID, 'st1'), StudentView.fromCache(CID, 'st1', { learning: true })]);
  };
  const before = page();
  expect(before.length).toBeGreaterThan(1000);
  saveCommentChange(placeOf('st1'), { words: 'Ready to print.', approvedAt: '2026-12-01T18:00:00Z' });
  saveAttendance(placeOf('st1'), 41, 17);
  upsertTermRating(CID, 'st1', `term-${REPORT}`, { habits: { ready: 1, others: 1 }, reportingBasis: 'ie' });
  expect(page()).toBe(before);
});

it('prints the student’s next step for the course goal, else for the Core Competency, and neither with Goal and Check-In off (U10 U24)', async () => {
  const setup = madeSetup('conference-pack');
  const key = `gb-responses-${CID}`;
  const all = JSON.parse(localStorage.getItem(key));
  const [{ answers }] = all['q-demo-goal'].st1;
  const printed = (to = setup) => {
    localStorage.setItem(key, JSON.stringify(all));
    noteChoice();
    return ownWords(readReportSaid(CID, 'st1', 1), 'Cece', to);
  };
  const stepIn = ({ goal }) => goal.find(({ name }) => name === "What I'll do next")?.words;
  answers['q-demo-goal-5'] = { num: null, text: 'Set a timer.', json: null };
  expect(stepIn(printed())).toBe(`“${answers['q-demo-goal-2'].text}”`);
  delete answers['q-demo-goal-2'];
  expect(stepIn(printed())).toBe('“Set a timer.”');
  const { core, goal } = printed(choose(setup, 'self-assessment', 'goal', false));
  expect([core.length, goal]).toEqual([2, []]);
});

it('puts the cards Newest First when the Assessments list is, however it is grouped (Y3)', () => {
  const cards = to => {
    const { pieces } = readStudentReport(CID, 'st1', REPORT, 'Term 2', to).report.feedback;
    return pieces.map(({ id, day }) => `${day} ${id}`);
  };
  const oldest = choose(madeSetup('conference-pack'), 'assessments', 'organize', 'category');
  const withCards = { ...oldest, feedback: { rubrics: true, comments: true, observations: false } };
  const all = cards(withCards);
  expect(all.length).toBeGreaterThan(5);
  expect(all.map(card => card.slice(0, 10))).toEqual(all.map(card => card.slice(0, 10)).sort());
  expect(cards(choose(withCards, 'assessments', 'order', 'newest'))).toEqual(all.toReversed());
});
