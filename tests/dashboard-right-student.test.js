/**
 * Who the rebuilt Dashboard names beside a grade, a piece of work or a question, on Demo Mode's class: the student it
 * belongs to, with the grade as the class shows grades.
 */
import { CID, setStyle, useDemoClass } from './helpers/demo-class.js';
import { expect, it } from 'vitest';
import { readEveryQuestion } from '../data-api/asking.ts';
import { noteChoice } from '../data-api/changes.ts';
import { keepClassChoice } from '../data-api/dashboardChoices.ts';
import { readGradeChange } from '../data-api/glance.ts';
import { sendAnswer } from '../data-api/reflection.ts';
import { readCompetenciesTile, readLevelList } from '../features/dashboard/model/competencies.ts';
import { readDashboard } from '../features/dashboard/model/dashboard.ts';
import { readOpenStackShown, readToGradeView, startAt } from '../features/dashboard/model/inbox.ts';
import { shortNameOf } from '../features/dashboard/model/students.ts';
import { readStudents } from '../data-api/students.ts';

useDemoClass();
const students = () => readStudents(CID, 'lastName');

it.each(['proficiency', 'letter', 'both'])(
  'names who has each level, and their grade, in a %s class (C5 R7)',
  style => {
    setStyle(style);
    const everyone = students().map(({ id }) => id);
    const bands = classGradeDistribution(CID, everyone).filter(({ ids }) => ids.length);
    const names = new Map(students().map(({ id, name }) => [id, name]));
    expect(readDashboard(CID).average.bands.map(band => [...band.students])).toEqual(
      bands.map(({ ids }) => ids.map(id => names.get(id)).sort((a, b) => a.localeCompare(b))),
    );
    const listed = getSections(CID).flatMap(({ id }) =>
      ['1', '2', '3', '4'].flatMap(level =>
        (readLevelList(CID, id, level)?.students ?? []).map(({ id: sid, name, text }) => [id, sid, name, text]),
      ),
    );
    expect(listed.length).toBeGreaterThan(20);
    expect(listed.map(([, , name, text]) => [name, text])).toEqual(
      listed.map(([id, sid]) => [
        shortNameOf(students().find(each => each.id === sid)),
        formatLevel(CID, getSectionProficiency(CID, sid, id)),
      ]),
    );
  },
);

it('puts each question beside the student and the work it is about, and none with Reflect on Feedback off (J1 J2)', () => {
  const reflect = isOn => {
    saveCourseConfig(CID, { ...getCourseConfig(CID), reflect_on_feedback: isOn });
    noteChoice();
    return readEveryQuestion(CID);
  };
  const asked = { sense_now: null, answer: null, sent_at: '2026-12-01T18:00:00Z', makes_sense: 'not_sure' };
  const all = JSON.parse(localStorage.getItem('gb-student-feedback-' + CID)) ?? { reflections: {} };
  (all.reflections.sci8a4 ??= {}).st3 = {
    ...asked,
    id: 'mine',
    assessment_id: 'sci8a4',
    enrollment_id: 'st3',
    question: 'What is a phase change?',
  };
  localStorage.setItem('gb-student-feedback-' + CID, JSON.stringify(all));
  const mine = reflect(true).find(({ words }) => words === 'What is a phase change?');
  expect(mine).toMatchObject({
    classId: CID,
    studentId: 'st3',
    assessmentId: 'sci8a4',
    title: 'KMT & States of Matter Lab',
    student: students().find(({ id }) => id === 'st3').name,
  });
  expect(reflect(false)).toEqual([]);
});

it('opens the grader on the student whose page was pressed, under their own name (G2 G5)', () => {
  const work = getCourseSubmissions(CID);
  work.course.send_work = true;
  saveDemoStudentWork(CID, work);
  noteChoice();
  const { assessmentId } = readToGradeView(CID, '0').stacks.find(({ isQuiz, count }) => !isQuiz && count > 2);
  const { pages } = readOpenStackShown(CID, assessmentId);
  expect(pages.length).toBeGreaterThan(2);
  for (const { studentId, name } of pages) {
    expect(name).toContain(students().find(({ id }) => id === studentId).name);
    expect(startAt(CID, assessmentId, studentId).studentId).toBe(studentId);
  }
});

it('says the class’s grade went up only when it did (C3)', () => {
  const day = back => new Date(Date.parse(courseToday(CID)) - back * 86400000).toISOString().slice(0, 10);
  const terms = [
    { ordinal: 1, label: 'Term 1', starts_on: day(300), ends_on: day(20) },
    { ordinal: 2, label: 'Term 2', starts_on: day(19), ends_on: day(-100) },
  ];
  saveCourseConfig(CID, { ...getCourseConfig(CID), reportingTerms: terms });
  const [{ id }] = getAssessments(CID).filter(({ scoreMode }) => scoreMode === 'points');
  const now = score => {
    _cache.assessments[CID] = getAssessments(CID).map(each => (each.id === id ? { ...each, date: day(5) } : each));
    for (const { id: sid } of getStudents(CID)) setPointsScore(CID, sid, id, score);
    noteChoice();
    return readGradeChange(CID);
  };
  setStyle('letter');
  expect(now(0)).toMatchObject({ isUp: false, text: expect.stringMatching(/^▼/) });
  expect(now(getAssessments(CID).find(each => each.id === id).maxPoints)).toMatchObject({
    isUp: true,
    text: expect.stringMatching(/^▲/),
  });
});

const daysAgo = back => new Date(Date.parse(courseToday(CID)) - back * 86400000).toISOString().slice(0, 10);

/** The class with only these pieces, each on one competency, where every student has the one score. */
function onlyScores(terms, pieces, config = {}) {
  saveCourseConfig(CID, { ...getCourseConfig(CID), calcMethod: 'average', reportingTerms: terms, ...config });
  const [section] = getSections(CID);
  const [tag] = section.tags;
  _cache.assessments[CID] = pieces.map(({ back }, i) => ({
    ...{ id: `piece${i}`, title: `Piece ${i}`, type: 'summative', date: daysAgo(back), tagIds: [tag.id], weight: 1 },
    ...(config.maxPoints && {
      ...{ scoreMode: 'points', maxPoints: config.maxPoints, categoryId: getCategories(CID)[0].id },
    }),
  }));
  if (config.maxPoints)
    for (const { id } of students()) pieces.forEach(({ score }, i) => setPointsScore(CID, id, `piece${i}`, score));
  else
    _cache.scores[CID] = Object.fromEntries(
      students().map(({ id }) => [
        id,
        pieces.map(({ score, back }, i) => ({
          ...{ id: `${id}-${i}`, assessmentId: `piece${i}`, tagId: tag.id },
          ...{ score, date: daysAgo(back), type: 'summative' },
        })),
      ]),
    );
  clearProfCache();
  noteChoice();
  return section.id;
}

it('gives the change in levels to one decimal, and in a Letter class in percent, whole only where the class rounds (C4)', () => {
  const terms = [
    { ordinal: 1, label: 'Term 1', starts_on: daysAgo(60), ends_on: daysAgo(20) },
    { ordinal: 2, label: 'Term 2', starts_on: daysAgo(19), ends_on: daysAgo(-60) },
  ];
  setStyle('letter');
  const percents = roundPercent => {
    onlyScores(
      terms,
      [
        { back: 30, score: 50 },
        { back: 5, score: 81 },
      ],
      { maxPoints: 100, roundPercent },
    );
    return readGradeChange(CID).text;
  };
  expect(percents(false)).toBe('▲ 15.5%'); // 50, then the average of 50 and 81
  expect(percents(true)).toBe('▲ 16%');
  setStyle('proficiency');
  onlyScores(terms, [
    { back: 30, score: 2 },
    { back: 5, score: 3 },
  ]);
  expect(readGradeChange(CID).text).toBe('▲ 0.5'); // 2, then the average of 2 and 3
});

it('has the term’s levels as they are at its end, whatever is marked after it (R10)', () => {
  const id = onlyScores(
    [
      { ordinal: 1, label: 'Term 1', starts_on: daysAgo(60), ends_on: daysAgo(-20) },
      { ordinal: 2, label: 'Term 2', starts_on: daysAgo(-21), ends_on: daysAgo(-90) },
    ],
    [
      { back: 5, score: 2 },
      { back: -40, score: 4 },
    ],
  );
  const levelsOn = span => {
    keepClassChoice('comp-span', CID, span);
    const rows = readCompetenciesTile(CID).folders.flatMap(folder => folder.rows);
    return [...new Set(rows.find(row => row.id === id).ticks.map(({ level }) => level))];
  };
  expect(levelsOn('term')).toEqual([2]);
  expect(levelsOn('year')).toEqual([3]);
});

it('drops a question from the Inbox and the Gradebook once it is answered (J6)', async () => {
  saveCourseConfig(CID, { ...getCourseConfig(CID), reflect_on_feedback: true });
  noteChoice();
  const [question] = readToGradeView(CID, '0').questions;
  const isAskedOf = () =>
    getQuestionsWaiting(CID, question.studentId).some(each => each.assessment_id === question.assessmentId);
  expect(isAskedOf()).toBe(true);
  const [{ id }] = getQuestionsWaiting(CID, question.studentId);
  await sendAnswer(CID, id, 'It is when ice melts.');
  expect(readToGradeView(CID, '0').questions).not.toContainEqual(question);
  expect(isAskedOf()).toBe(false);
  const kept = JSON.parse(localStorage.getItem('gb-student-feedback-' + CID)).reflections;
  expect(kept[question.assessmentId][question.studentId].answer).toBe('It is when ice melts.');
});
