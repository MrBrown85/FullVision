/**
 * Print Reports on the Mac draws in a web view with no network, over a copy of the class the app's engine hands it
 * (data-api/previewMemory.ts). A grade, for a signed-in teacher: the copy must say what the engine knows of the class, or
 * no report is ever drawn. Demo Mode never asks, so this is a signed-in class: 22 students, two categories, and a
 * reporting period with a name of its own. The expected grade is worked by hand below.
 */
import './setup.js';
import { expect, it, vi } from 'vitest';
import { packDoorForMac } from '../scripts/build-door-pack.mjs';
import { syntheticClass } from './eval-fixture.js';
import { runPack, serverWith } from './helpers/teacher-pack.js';
import { noteChoice } from '../data-api/changes.ts';
import { givePreview } from '../data-api/previewMemory.ts';
import { readReportCard } from '../data-api/reportCard.ts';
import { readClassState } from '../data-api/classes.ts';

/** 22 students. The first has 10 / 10 in the category worth 30 and 5 / 10 in the one worth 70: 30 + 35 = 65%. */
function madeClass() {
  const bundle = syntheticClass();
  const { gradebook } = bundle;
  const [student] = gradebook.students;
  const [piece] = gradebook.assessments;
  const made = (from, n) => `${from.slice(0, -4)}${String(n).padStart(4, '0')}`;
  gradebook.students = Array.from({ length: 22 }, (_, n) => ({
    ...student,
    enrollment_id: made(student.enrollment_id, 7000 + n),
    student_id: made(student.student_id, 8000 + n),
    first_name: `First${n}`,
    last_name: `Last${String(n).padStart(2, '0')}`,
    roster_position: n + 1,
  }));
  const [category] = gradebook.categories;
  const other = { ...category, id: made(category.id, 9001), name: 'Tests', weight: 70, display_order: 1 };
  gradebook.categories = [{ ...category, weight: 30 }, other];
  gradebook.assessments = [category, other].map(({ id }, n) => ({
    ...piece,
    id: made(piece.id, 9100 + n),
    category_id: id,
    score_mode: 'points',
    max_points: 10,
    tag_ids: [],
  }));
  gradebook.score_rows = [
    [0, 0, 10, null, ''],
    [0, 1, 5, null, ''],
  ];
  gradebook.tag_rows = [];
  const terms = [{ ordinal: 1, label: 'Fall Learning Update', starts_on: '2026-09-01', ends_on: '2026-12-18' }];
  gradebook.course.reporting_terms = terms;
  bundle.course_config = { ...bundle.course_config, reporting_terms: terms };
  return bundle;
}

const FIRST = 'e0000000-0000-4000-8000-000000007000';

/** The class in the app's engine, and `hand()`, which gives the pages what ReportCanvas.swift does as they open. */
async function opened(host) {
  const storage = new Map();
  const { ctx } = await runPack({ pack: packDoorForMac, host, storage });
  ctx.FullVisionTeacher.setOnline(true);
  const door = ctx.FullVisionDoor;
  const classId = await door.openFullVision();
  const hand = () => {
    localStorage.clear();
    for (const [key, value] of storage) if (/^(gb|fv)-/.test(key)) localStorage.setItem(key, value);
    givePreview(JSON.parse(door.takePreview(classId)));
    noteChoice();
  };
  return { door, hand, classId };
}

it('draws a signed-in class’s report, with the grade its marks make', async () => {
  const { hand, classId, door } = await opened(serverWith(madeClass()));
  expect(door.readStudents(classId, 'lastName')).toHaveLength(22);
  hand();
  expect(readClassState(classId)).toBe('here');
  const { state, card } = readReportCard(classId, FIRST, 1);
  expect(state).toBe('here');
  expect(card.header.term.name).toBe('Fall Learning Update');
  expect(card.courseGrade).toMatch(/ 65%$/);
});

it('draws the new grade when a mark changes while the pages are open', async () => {
  const { hand, classId, door } = await opened(serverWith(madeClass()));
  hand();
  const grade = () => readReportCard(classId, FIRST, 1).card.courseGrade;
  expect(grade()).toMatch(/ 65%$/);
  // The 5 / 10 becomes 10 / 10, so both categories are full.
  const { id: assessmentId } = door.readAssessments(classId)[1];
  expect(door.setPoints({ classId, studentId: FIRST, assessmentId }, 10).saved).toBe(true);
  hand();
  expect(grade()).toMatch(/ 100%$/);
});

it('draws a class that holds its grades from the returned ones alone', async () => {
  const bundle = madeClass();
  Object.assign(bundle.gradebook.course, { student_page_enabled: true, return_grades: 'on_return' });
  const host = serverWith(bundle);
  // The 10 / 10 went back and the 5 / 10 is a draft: 100%, never the 65% of both.
  const [back, draft] = bundle.gradebook.assessments;
  host.answers.list_course_grade_returns = () => ({
    [back.id]: { [FIRST]: { is_draft: false, returned_at: '2026-10-05T17:00:00Z' } },
    [draft.id]: { [FIRST]: { is_draft: true } },
  });
  const { hand, classId } = await opened(host);
  await vi.waitFor(() => {
    hand();
    expect(readReportCard(classId, FIRST, 1).card?.courseGrade).toMatch(/ 100%$/);
  }, 5000);
});

it('says a class that failed did, and draws it once a retry brings it', async () => {
  const host = serverWith(madeClass());
  const { get_class_bundle: bundle } = host.answers;
  host.answers.get_class_bundle = () => ({ gradebook: null });
  const { hand, classId, door } = await opened(host);
  hand();
  expect(readClassState(classId)).toBe('failed');
  expect(readReportCard(classId, FIRST, 1).card).toBeNull();

  host.answers.get_class_bundle = bundle;
  door.trySavingAgain();
  await vi.waitFor(() => expect(door.readClassState(classId)).toBe('here'), 5000);
  hand();
  expect(readReportCard(classId, FIRST, 1).card.courseGrade).toMatch(/ 65%$/);
});
