/**
 * Add Work for the Class (features/add-work/, data-api/addWork.ts): whose each file is by its name, and who can be given
 * one.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { matchFileName, readReceivers, readWorkInState } from '../data-api/addWork.ts';
import { makePages } from '../data-api/workPages.ts';
import { matchIn } from '../features/add-work/model/match.ts';
import { readAddWork } from '../features/add-work/model/page.ts';
import { fileRead, NO_FILES } from '../features/add-work/model/pile.ts';
import { NOT_RUN } from '../features/add-work/model/run.ts';
import { takeFiles } from '../features/add-work/model/taken.ts';
import { clearClass, seedClass, U } from './helpers/pin-save-paths.js';

// Not real names: a shared last name, a shared first name, an accent, two last names, a month and a word for a sheet.
const NAMES = [
  ['Maple', 'Stone'],
  ['Ash', 'Stone'],
  ['River', 'Brook'],
  ['Zoé', 'Fern-Moss'],
  ['May', 'Fields'],
  ['Page', 'Turner'],
  ['Maple', 'Grove'],
  ['Robin', 'Van Birch'],
];
const PILE = [
  'Maple Stone.pdf',
  'stone_ash 2.jpg',
  'stone_ash 10.jpg',
  'Stone.pdf',
  'Maple.pdf',
  'MapleGrove.jpg',
  'Rivver Brook.jpg',
  'River B.jpg',
  'River Lake.jpg',
  'River Brook and Page Turner.pdf',
  'Zoe Fern Moss.png',
  'Moss, Zoe.pdf',
  'May (1).pdf',
  'May Essay.pdf',
  'May Fields May 12.pdf',
  'Page 3.jpg',
  'Van Birch.pdf',
  'Birch.jpg',
  'Ash Stone (1) final.pdf',
  'IMG_4471.jpg',
  'SCAN0017.pdf',
  'Cedar Hill.pdf',
  'Period 2 lab.pdf',
  'essay.docx',
];
const CLASS = { class: U(1), piece: U(10), grouped: U(11), student: at => U(100 + at) };
const page = { blob: new Blob(['p'], { type: 'image/jpeg' }), thumb: new Blob(['t'], { type: 'image/jpeg' }) };
const file = name => ({ name, type: /pdf$/.test(name) ? 'application/pdf' : /docx$/.test(name) ? '' : 'image/jpeg' });

let before;
beforeEach(() => {
  before = { demo: window.isDemoMode, prepare: PhotoShrink.prepare };
  window.isDemoMode = () => true;
  PhotoShrink.prepare = async ({ name }) =>
    /docx$/.test(name) ? { ok: false, reason: PhotoShrink.REASONS.OFFICE } : { ok: true, pages: [page, page] };
  const { class: id, piece, grouped, student } = CLASS;
  const work = (at, more) => ({ id: U(900 + at), assessment_id: piece, student_id: student(at), ...more });
  seedClass(id, {
    students: NAMES.map(([firstName, lastName], at) => ({ id: student(at), firstName, lastName })),
    assessments: [
      { id: piece, title: 'Leaf Lab', date: '2026-10-20' },
      { id: grouped, title: 'Leaf Poster', collaboration: 'group', groups: [[student(1), student(2)]] },
    ],
  });
  saveDemoStudentWork(id, {
    course: { send_work: true },
    assessments: [],
    submissions: [
      work(0, { files: [{ id: 'f1' }, { id: 'f2' }], links: [], sent_at: '2026-10-30' }),
      work(1, { files: [], links: ['https://example.org'], created_at: '2026-11-02T20:00:00Z' }),
      work(2, { files: [], links: [], on_paper: true, sent_at: '2026-10-30' }),
    ],
  });
});
afterEach(() => {
  window.isDemoMode = before.demo;
  PhotoShrink.prepare = before.prepare;
  clearClass(CLASS.class);
  localStorage.clear();
  vi.restoreAllMocks();
});

/** All the page says once this pile is dropped on it. */
async function rebuilt(names, piece) {
  const places = [{ classId: CLASS.class, assessmentId: piece }];
  const taken = takeFiles(
    places,
    names.map(name => ({ path: name, type: file(name).type })),
    false,
  );
  let pile = NO_FILES;
  for (const place of taken.places) {
    const name = names[place];
    const { pages, refusal } = await makePages(file(name));
    pile = fileRead(pile, { id: name, name, pages: pages.length, refusal }, matchIn(places, name));
  }
  const { rows, waiting, waitingCount, counts, about } = readAddWork(
    places,
    { pile, run: NOT_RUN },
    { done: 0, all: 0, studentIds: [], isLooking: false, className: '' },
  );
  return {
    about,
    counts,
    waitingCount,
    said: taken.said,
    rows: rows.map(row => [row.name, row.own.alreadyIn, ...row.own.files.map(({ name, pages }) => `${name} ${pages}`)]),
    waiting: waiting.map(each => [each.name, each.why, each.ask, ...each.offers.map(({ words }) => words)]),
  };
}

it('asks about a name that could be a date, and places it on nobody', async () => {
  const dates = ['May 12.pdf', '3 May.jpg', 'May-3-2026.jpg', 'ScanMay12.jpg'];
  const mine = await rebuilt(dates, CLASS.piece);
  const placed = ({ rows }) => rows.flatMap(([name, , ...files]) => files.map(() => name));
  expect(placed(mine)).toEqual([]);
  expect(mine.waiting.map(each => each.slice(1))).toEqual(
    Array(4).fill(['That could be a date.', 'Is this May?', 'Yes, May']),
  );
});

it('takes each short and long month for a date, and no name that only starts like one', () => {
  const doubt = (firstName, name) => {
    saveStudents(CLASS.class, [{ id: CLASS.student(0), firstName, lastName: 'Brook' }]);
    return matchFileName([CLASS.class], name).doubt;
  };
  expect([doubt('Mar', 'Mar 3.pdf'), doubt('Apr', 'Apr. 12.pdf'), doubt('June', '3 June.pdf')]).toEqual(
    Array(3).fill('date'),
  );
  expect([doubt('May', '4th of May.pdf'), doubt('May', 'May of 2026.pdf')]).toEqual(['date', 'date']);
  expect([doubt('April', 'april_1st.jpg'), doubt('Jan', '12Jan.jpg')]).toEqual(['date', 'date']);
  expect([doubt('Marcha', 'Marcha 3.pdf'), doubt('June', 'June Brook 3.pdf'), doubt('May', 'May 45.pdf')]).toEqual([
    null,
    null,
    null,
  ]);
});

it('leaves out a student graded with a group, and never gives their file to a classmate (B5 G10)', async () => {
  const mine = await rebuilt(PILE, CLASS.grouped);
  expect(mine.rows).toHaveLength(6);
  // The page says up front why some of the class isn't listed.
  expect(mine).toMatchObject({
    about: 'Leaf Poster · Science 8 · 6 Students · 2 are graded with a group on this assessment',
    counts: '5 ready to add · 17 files waiting · 1 student with nothing to add stays Not In',
    waitingCount: '17 Files',
    said: '',
  });
  expect(mine.rows).toEqual([
    ['Zoé Fern-Moss', 'Nothing in', 'Zoe Fern Moss.png 2 Pages'],
    ['May Fields', 'Nothing in', 'May (1).pdf 2 Pages', 'May Fields May 12.pdf 2 Pages'],
    ['Maple Grove', 'Nothing in', 'MapleGrove.jpg 2 Pages'],
    ['Maple Stone', 'Nothing in', 'Maple Stone.pdf 2 Pages'],
    ['Page Turner', 'Nothing in'],
    ['Robin Van Birch', 'Nothing in', 'Van Birch.pdf 2 Pages'],
  ]);
  const inGroup = 'That student is graded with a group on this assessment.';
  expect(mine.waiting).toEqual([
    ['Ash Stone (1) final.pdf', inGroup, ''],
    ['Birch.jpg', 'No student here has that name.', ''],
    ['Cedar Hill.pdf', 'No student here has that name.', ''],
    ['essay.docx', 'Save it as a PDF first.', ''],
    ['IMG_4471.jpg', 'No name in the file name.', ''],
    ['Maple.pdf', 'Two students are named Maple.', '', 'Maple Stone', 'Maple Grove'],
    ['May Essay.pdf', 'The file name also says “Essay”.', 'Is this May?', 'Yes, May'],
    ['Moss, Zoe.pdf', 'The file name also says “Moss”.', 'Is this Zoé?', 'Yes, Zoé'],
    ['Page 3.jpg', 'No name in the file name.', ''],
    ['Period 2 lab.pdf', 'No student here has that name.', ''],
    ['River B.jpg', inGroup, ''],
    ['River Brook and Page Turner.pdf', inGroup, ''],
    ['River Lake.jpg', inGroup, ''],
    ['Rivver Brook.jpg', inGroup, ''],
    ['SCAN0017.pdf', 'No name in the file name.', ''],
    ['stone_ash 2.jpg', inGroup, ''],
    ['stone_ash 10.jpg', inGroup, ''],
    ['Stone.pdf', 'Two students are named Stone.', '', 'Maple Stone'],
  ]);
});

it('has nobody to show for a draft, a reading benchmark, or a piece that isn’t there', () => {
  saveAssessments(CLASS.class, [
    { id: CLASS.piece, title: 'Leaf Lab', isDraft: true },
    { id: CLASS.grouped, title: 'Reading', scoreMode: 'dibels' },
  ]);
  expect([CLASS.piece, CLASS.grouped, 'gone'].map(id => readReceivers(CLASS.class, id))).toEqual([null, null, null]);
});

it('knows what is in for a signed-in class only once the server has said', () => {
  expect(readWorkInState(CLASS.class)).toBe('here');
  const { getSupabase, _useSupabase: used } = globalThis;
  window.isDemoMode = () => false;
  _useSupabase = true;
  globalThis.getSupabase = () => ({});
  delete _workRead[CLASS.class]; // making the demo work counted as reading it
  try {
    expect(readWorkInState(CLASS.class)).toBe('coming');
    _workRead[CLASS.class] = { running: Promise.resolve() };
    expect(readWorkInState(CLASS.class)).toBe('coming');
    _workRead[CLASS.class] = {};
    expect(readWorkInState(CLASS.class)).toBe('failed');
    _workRead[CLASS.class] = { at: 1 };
    expect(readWorkInState(CLASS.class)).toBe('here');
    // Signed in, with no server to ask: opened offline.
    _useSupabase = false;
    expect(readWorkInState(CLASS.class)).toBe('failed');
  } finally {
    delete _workRead[CLASS.class];
    globalThis.getSupabase = getSupabase;
    _useSupabase = used;
  }
});

it('gives the reason of a file that can’t be read, and never throws', async () => {
  PhotoShrink.prepare = async () => {
    throw new Error('gone');
  };
  expect((await makePages(file('a.jpg'))).refusal).toMatch(/\S/);
});
