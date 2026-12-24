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
