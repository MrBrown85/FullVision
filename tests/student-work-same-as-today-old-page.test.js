/**
 * Tests of the old computer app (teacher/), from tests/student-work-same-as-today.test.js. They go with it. The new
 * Grader's side for the student's work against the old Grader, opened on the same made-up class.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '../data-api/studentWork.ts';
import { readGrader } from '../features/grader/model/grader.ts';
import { openOn } from '../features/grader/model/queue.ts';
import { clearClass, closePages, openGrader, seedClass, U } from './helpers/pin-save-paths.js';

const NAMES = ['Ana Avila', 'Bo Bell', 'Cy Cole', 'Dee Dunn', 'Eva Ernst', 'Flo Fry', 'Gus Gray'];
let made = 0;
let cid, piece, who;
/** Today's Grader opens on a page of its own, which puts the class away first. */
let again;

/** A class of its own for each test, so nothing drawn or read for one is there for the next. */
function newClass(more = {}, marked = {}) {
  made += 1000;
  [cid, piece] = [U(made), U(made + 1)];
  who = NAMES.map((_, at) => U(made + 101 + at));
  const students = NAMES.map((name, at) => {
    const [firstName, lastName] = name.split(' ');
    return { id: who[at], firstName, lastName };
  });
  const work = {
    id: piece,
    title: 'Essay',
    tagIds: [U(made + 41)],
    date: '2026-10-20',
    dueDate: '2026-10-30',
    ...more,
  };
  const sections = [{ id: U(made + 51), name: 'Ideas', tags: [{ id: U(made + 41), label: 'Ideas', text: 'Ideas' }] }];
  const statuses = Object.fromEntries(Object.entries(marked).map(([at, code]) => [`${who[at]}:${piece}`, code]));
  again = () =>
    seedClass(cid, {
      statuses,
      students,
      learningMaps: { subjects: [], sections, _customized: true, _version: 1, _flatVersion: 2 },
      assessments: [work],
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
  again();
}

function sent(at, pages, more = {}) {
  const id = U(made + 201 + at);
  const files = Array.from({ length: pages }, (_, n) => {
    const file = U(made + 301 + at * 10 + n);
    const path = [cid, piece, who[at], id, file].join('/');
    // Not in their order: the page's own number says it.
    return {
      id: file,
      page: pages - n,
      path: `${path}.jpg`,
      thumb_path: `${path}-thumb.jpg`,
      width: 1500,
      height: 2000,
    };
  });
  const when = '2026-10-29T20:41:00Z';
  return {
    ...{ id, assessment_id: piece, enrollment_id: who[at], version: 1, state: 'sent', sent_by: 'student' },
    ...{ on_paper: false, is_late: false, note: null, sent_at: when, created_at: when, files, ...more },
  };
}

function keepWork(submissions, settings = {}, course = { send_work: true }) {
  const assessments = [{ id: piece, students_send: 'photos', ...settings }];
  const [seed, keep] = [again, () => saveDemoStudentWork(cid, { course, assessments, submissions })];
  keep();
  again = () => (seed(), keep());
}

const rebuilt = at =>
  readGrader(
    openOn({ classId: cid, assessmentId: piece, studentId: who[at], order: [], byGroup: false, opened: null }, who[at]),
  );

/** What the new one says, then what today's does. */
function both(at) {
  const { work } = rebuilt(at);
  const ours = work && {
    chip: work.chip.words,
    // Both name one thing, and it is Handed In (docs/plans/grader-parity.md, Not Carried Over).
    line: work.chip.line.replace(/^Handed In (?!on)/, 'Submitted ').replace('Handed In on Paper', 'Handed in on paper'),
    late: work.late,
    pages: work.pages.map(({ id }) => id),
    note: work.note ? [work.note.title, work.note.text] : [],
  };
  const page = openGrader(again, cid, piece, who[at]);
  const text = part => page.querySelector(part)?.textContent ?? '';
  const todays = page.querySelector('.grader-dialog.has-work') && {
    chip: text('.grader-work-what'),
    line: page.querySelector('.grader-work-what').getAttribute('aria-label'),
    late: text('.grader-work-line .is-late'),
    pages: [...page.querySelectorAll('.grader-work-surface')].map(each => each.dataset.fileId),
    note: [...page.querySelectorAll('.grader-work-note > *')].map(each => each.textContent),
  };
  closePages();
  return [ours, todays];
}
const isTheSame = at => {
  const [ours, todays] = both(at);
  expect(ours, NAMES[at]).toEqual(todays);
  return ours;
};

let wasDemo;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  localStorage.clear();
});
afterEach(() => {
  closePages();
  clearClass(cid);
  window.isDemoMode = wasDemo;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shows each student what today’s does: pages, chips, late, the line and the note (B4 to B6, B8, B10, D1, D22)', () => {
  newClass({}, { 5: 'EXC', 6: 'NS' });
  keepWork([
    sent(0, 3, { note: 'I spent the most time on the letter.' }),
    sent(1, 1, { sent_by: 'teacher' }),
    sent(2, 0, { on_paper: true }),
    // An evening: Oct 30 where the class is, and Oct 31 by the server's clock.
    sent(3, 1, { sent_at: '2026-10-31T03:41:00Z' }),
    sent(6, 1, { sent_at: '2026-11-02T20:00:00Z' }),
  ]);
  expect(isTheSame(0)).toMatchObject({ chip: 'Handed In Oct 29', late: '', pages: { length: 3 } });
  expect(isTheSame(1).chip).toBe('Added by You Oct 29');
  expect(isTheSame(2).chip).toBe('Handed In on Paper');
  expect(isTheSame(3)).toMatchObject({ chip: 'Handed In Oct 30', late: '' });
  expect(isTheSame(4)).toMatchObject({ chip: 'Not In', line: 'Not In · 6 days late', late: '6 Days Late' });
  expect(isTheSame(5)).toMatchObject({ chip: 'Excused', late: '' });
  expect(isTheSame(6)).toMatchObject({ chip: 'Handed In Nov 2', late: 'Late' });
});

it('shows a group’s work together, by who sent it first (B7)', () => {
  newClass({ collaboration: 'group', groups: [[U(made + 1101), U(made + 1102), U(made + 1103)]] });
  keepWork([sent(1, 2, { note: 'Ours.' }), sent(2, 1, { sent_at: '2026-10-28T20:00:00Z' })], { group_work: 'group' });
  const ours = isTheSame(0);
  expect(ours).toMatchObject({
    chip: 'Sent by Cy C. Oct 28',
    pages: { length: 3 },
    note: ['Bo’s Note, Sent for the Group', 'Ours.'],
  });
  expect(isTheSame(3).chip).toBe('Not In');
});

it('shows the second hand-in in place of the first, and a revision in its own words (B8, B9, F16 but looking back)', () => {
  newClass();
  const [first, second] = [sent(0, 2), { ...sent(0, 1), id: U(made + 401), version: 2 }];
  second.files = [{ ...second.files[0], id: U(made + 402) }];
  second.sent_at = '2026-11-03T20:00:00Z';
  // In either order: the version says which is newer.
  for (const kept of [
    [first, second],
    [second, first],
  ]) {
    keepWork(kept);
    expect(isTheSame(0)).toMatchObject({ chip: 'Handed In Nov 3', late: 'Late', pages: [U(made + 402)] });
  }

  newClass();
  keepWork([sent(0, 2)]);
  const asked = {
    assessment_id: piece,
    enrollment_id: who[0],
    what_to_fix: 'The ending.',
    created_at: '2026-11-01T20:00:00Z',
  };
  const page = { path: 'cell-lab-cece-1.jpg', thumb_path: 'cell-lab-cece-1-thumb.jpg' };
  const keep = again;
  again = () => {
    keep();
    expect(saveDemoRevisions(cid, [asked])).toBe(true);
    expect(sendStudentRevision(cid, who[0], piece, [page], null, who[0])).toMatchObject({ ok: true });
  };
  again();
  const [ours] = both(0);
  expect(ours).toMatchObject({ chip: 'Revised Nov 5', late: '', pages: { length: 1 } });
  // The page's id is made afresh for today's, so only its words are held to it.
  const [mine, todays] = both(0);
  expect({ ...mine, pages: 1 }).toEqual({ ...todays, pages: 1 });
  expect(mine.line).toBe('Revised Nov 5, 12:00 pm · 1 new page');
});

it('has the side only where today’s does (A6, A7 but a draft)', () => {
  newClass();
  keepWork([], { students_send: 'nothing' });
  expect(isTheSame(0)).toBe(null);
  keepWork([sent(1, 1)], { students_send: 'nothing' });
  expect(isTheSame(0).chip).toBe('Not In');
  keepWork([sent(1, 1)], {}, { send_work: false });
  expect(isTheSame(1).chip).toBe('Handed In Oct 29');
  newClass({ scoreMode: 'dibels', evidenceType: 'dibels' });
  keepWork([]);
  expect(rebuilt(0).work).toBe(null);
});
