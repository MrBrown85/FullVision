/**
 * Tests of the old computer app (teacher/), from tests/add-work-same.test.js. They go with it. The new Add Work for the
 * Class beside the old: the same pile dropped on the same class, each with ids of its own.
 */
import './setup.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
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
const [MINE, TODAYS] = [1, 2].map(n => ({
  class: U(n),
  piece: U(n * 10),
  grouped: U(n * 10 + 1),
  student: at => U(n * 100 + at),
}));
const page = { blob: new Blob(['p'], { type: 'image/jpeg' }), thumb: new Blob(['t'], { type: 'image/jpeg' }) };
const file = name => ({ name, type: /pdf$/.test(name) ? 'application/pdf' : /docx$/.test(name) ? '' : 'image/jpeg' });
const text = element => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';

let before;
let doc;
beforeEach(() => {
  before = { demo: window.isDemoMode, prepare: PhotoShrink.prepare, document };
  window.isDemoMode = () => true;
  doc = parseHTML('<!DOCTYPE html><html><body><div id="main"></div></body></html>').document;
  PhotoShrink.prepare = async ({ name }) =>
    /docx$/.test(name) ? { ok: false, reason: PhotoShrink.REASONS.OFFICE } : { ok: true, pages: [page, page] };
  for (const { class: id, piece, grouped, student } of [MINE, TODAYS]) {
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
  }
});
afterEach(() => {
  AddWorkClass.close(true);
  window.isDemoMode = before.demo;
  PhotoShrink.prepare = before.prepare;
  globalThis.document = before.document;
  clearClass(MINE.class);
  clearClass(TODAYS.class);
  localStorage.clear();
  vi.restoreAllMocks();
});

/** All the page says once this pile is dropped on it. */
async function rebuilt(names, piece) {
  const places = [{ classId: MINE.class, assessmentId: piece }];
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

/** The rebuilt page gives a count standing on its own a capital, "2 Pages"; today's has none. Nothing else may differ. */
const capitals = said =>
  said.replace(
    /\b(\d+) (page|photo|link|file|student)(?=s?\b)/g,
    (_, n, word) => `${n} ${word[0].toUpperCase()}${word.slice(1)}`,
  );

async function todays(names, piece) {
  globalThis.document = doc;
  AddWorkClass.open(TODAYS.class, piece);
  await AddWorkClass.takeFiles(names.map(file));
  const all = (within, selector) => [...within.querySelectorAll(selector)];
  return {
    about: capitals(text(doc.querySelector('.awc-sub'))),
    counts: text(doc.querySelector('.awc-count')),
    waitingCount: capitals(text(doc.querySelector('.awt-count'))),
    said: text(doc.querySelector('.awt-status')),
    rows: all(doc, '.awc-row').map(row => [
      text(row.querySelector('.awc-name')),
      capitals(text(row.querySelector('.awc-had'))),
      ...all(row, '.awc-chip').map(
        chip => `${text(chip.querySelector('.awc-file-name'))} ${capitals(text(chip.querySelector('.awc-pages')))}`,
      ),
    ]),
    waiting: all(doc, '.awt-item').map(item => [
      text(item.querySelector('.awt-file-name')),
      text(item.querySelector('.awt-why')),
      text(item.querySelector('.awt-ask')),
      ...all(item, '[data-awt="to"]').map(text),
    ]),
  };
}

it('puts each file where today’s page does, says why the rest wait, and counts them the same (B4 B6 B8 F6 F11 F12)', async () => {
  const mine = await rebuilt([...PILE, 'list.csv'], MINE.piece);
  // Enough of each to be worth comparing.
  expect(mine.rows.filter(row => row.length > 2).length).toBeGreaterThan(4);
  expect(new Set(mine.waiting.map(([, why]) => why)).size).toBeGreaterThan(5);
  expect(mine).toEqual(await todays([...PILE, 'list.csv'], TODAYS.piece));
});

it('differs in one thing: a name that could be a date is asked about, where today’s page places it on May', async () => {
  const dates = ['May 12.pdf', '3 May.jpg', 'May-3-2026.jpg', 'ScanMay12.jpg'];
  const [mine, today] = [await rebuilt(dates, MINE.piece), await todays(dates, TODAYS.piece)];
  const placed = ({ rows }) => rows.flatMap(([name, , ...files]) => files.map(() => name));
  expect(placed(today)).toEqual(Array(4).fill('May Fields'));
  expect(placed(mine)).toEqual([]);
  expect(mine.waiting.map(each => each.slice(1))).toEqual(
    Array(4).fill(['That could be a date.', 'Is this May?', 'Yes, May']),
  );
});

it('leaves out a student graded with a group, and never gives their file to a classmate (B5 G10)', async () => {
  const mine = await rebuilt(PILE, MINE.grouped);
  expect(mine.rows).toHaveLength(6);
  // The new page says up front why some of the class isn't listed; today's says it only once a file names one of them.
  const today = await todays(PILE, TODAYS.grouped);
  expect(mine).toEqual({ ...today, about: `${today.about} · 2 are graded with a group on this assessment` });
});
