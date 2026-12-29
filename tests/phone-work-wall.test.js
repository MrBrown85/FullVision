/**
 * The grades on the phone's Work Wall (teacher-mobile/work-wall.ts), worked out by hand: each student's own, in the class's
 * grading style, for the whole piece and for one competency of it, on everyone's card.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { MWorkWall } from '../teacher-mobile/work-wall.ts';
import { clearClass, seedClass, U } from './helpers/pin-save-paths.js';

const [CID, PIECE, QUESTION, PLAN] = [U(1), U(31), U(41), U(42)];
const [ANA, BEN, CAM, DEE] = [101, 102, 103, 104].map(U);
const before = { document: globalThis.document, isDemoMode: window.isDemoMode };

/** Ana has a 4 and a 2, so a 3 over the two; Ben a 1 and a 1; Cam's work waits; the work wasn't given to Dee. */
function seed(gradingSystem) {
  const levels = (question, plan) =>
    [
      [QUESTION, question],
      [PLAN, plan],
    ].map(([tagId, score]) => ({ assessmentId: PIECE, tagId, score, date: '2026-10-30' }));
  const section = (id, name, tag) => ({ id, name, tags: [{ id: tag, label: name, text: name }] });
  seedClass(CID, {
    students: ['Ana', 'Ben', 'Cam', 'Dee'].map((firstName, i) => ({
      id: [ANA, BEN, CAM, DEE][i],
      firstName,
      lastName: 'ABCD'[i],
    })),
    learningMaps: {
      subjects: [],
      sections: [section(U(51), 'Question', QUESTION), section(U(52), 'Plan', PLAN)],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: PIECE, title: 'Lab', tagIds: [QUESTION, PLAN], date: '2026-10-20', excludedStudents: [DEE] }],
    scores: { [ANA]: levels(4, 2), [BEN]: levels(1, 1) },
    courseConfigs: { student_page_enabled: true, return_grades: 'on_save' },
  });
  Object.assign(COURSES[CID], { name: 'Science', gradingSystem });
  const sent = { state: 'sent', sent_by: 'student', version: 1, files: [], on_paper: true };
  saveDemoStudentWork(CID, {
    course: { send_work: true },
    assessments: [{ id: PIECE, students_send: 'photos' }],
    submissions: [{ ...sent, id: 'w1', assessment_id: PIECE, enrollment_id: CAM, sent_at: '2026-10-30T20:41:00Z' }],
  });
  clearProfCache();
  noteChoice();
}

const cards = () =>
  Object.fromEntries(
    [...document.querySelectorAll('.ww-card')].map(card => [
      card.querySelector('.ww-name').textContent,
      card.querySelector('.ww-chip')?.textContent ?? '',
    ]),
  );
const fire = (el, type) => el.dispatchEvent(new document.defaultView.Event(type, { bubbles: true }));

beforeEach(() => {
  vi.stubGlobal('reportError', vi.fn());
  localStorage.clear();
  window.isDemoMode = () => true;
  globalThis.document = parseHTML('<!DOCTYPE html><html><body class="mobile-mode"></body></html>').document;
});
afterEach(() => {
  MWorkWall.close(true);
  clearClass(CID);
  expect(reportError).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  globalThis.document = before.document;
  window.isDemoMode = before.isDemoMode;
});

it.each([
  ['proficiency', '3.0', '1.0', '2.0'],
  ['letter', '75%', '25%', '50%'],
  ['both', '3.0 · 75%', '1.0 · 25%', '2.0 · 50%'],
])('each card has that student’s own grade, in the class’s style (%s)', (style, ana, ben, anaPlan) => {
  seed(style);
  const onGrade = vi.fn();
  MWorkWall.open(CID, PIECE, { onGrade });
  expect(cards()).toEqual({ 'Ana A': ana, 'Ben B': ben, 'Cam C': 'To Grade', 'Dee D': '' });
  const by = document.querySelector('#ww-by');
  Object.defineProperty(by, 'value', { value: PLAN });
  fire(by, 'change');
  expect(cards()).toEqual({ 'Ana A': anaPlan, 'Ben B': ben, 'Cam C': 'To Grade', 'Dee D': '' });
  // A card opens the grader on its own student.
  fire(document.querySelector(`.ww-card[data-sid="${BEN}"]`), 'click');
  expect(onGrade).toHaveBeenCalledWith(BEN, [CAM, ANA, BEN, DEE]);
});
