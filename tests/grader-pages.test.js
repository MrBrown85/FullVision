/**
 * The pictures in the grader's work pane (teacher/grader-pages.js), Demo Mode
 * with a stand-in for the photo store that counts every ask.
 *
 * Colin, Dec 10 2026: a piece opened in the grader sat as a grey sheet. Each
 * open, and each step to another student, fetched the whole page and showed
 * nothing until it came, though the page's thumbnail was already in memory.
 *
 * Now the thumbnail stands in at once, a pane drawn again asks for nothing,
 * and the pages of the students one step either side are fetched once the
 * pages on screen are in. Everything is held only while the dialog is open.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, openGrader, closePages, settle, fire } from './helpers/pin-save-paths.js';

const CID = U(1);
const PIECE = U(31);
const ANA = U(101);
const BO = U(102);
const CY = U(103);
const DEE = U(104);
let wasDemo;
let realOpen;
let asks; // every ask of the photo store: { id, which, answer, release }

const file = id => ({ id, page: 1, path: id + '.jpg', thumb_path: id + '-t.jpg', sha256: 'h' + id });
const sub = (sid, files) => ({
  id: 'w-' + sid.slice(-3),
  assessment_id: PIECE,
  enrollment_id: sid,
  version: 1,
  state: 'sent',
  sent_by: 'student',
  on_paper: false,
  is_late: false,
  note: null,
  sent_at: '2026-10-30T20:41:00Z',
  created_at: '2026-10-30T20:41:00Z',
  files,
});

function seed() {
  seedClass(CID, {
    students: [
      { id: ANA, firstName: 'Ana', lastName: 'Avila' },
      { id: BO, firstName: 'Bo', lastName: 'Bell' },
      { id: CY, firstName: 'Cy', lastName: 'Cole' },
      { id: DEE, firstName: 'Dee', lastName: 'Dunn' },
    ],
    learningMaps: {
      subjects: [],
      sections: [{ id: U(51), name: 'Question', tags: [{ id: U(41), label: 'Question', text: 'Ask questions' }] }],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: PIECE, title: 'Conscription', tagIds: [U(41)], date: '2026-10-20', dueDate: '2026-10-30' }],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: true },
    assessments: [{ id: PIECE, students_send: 'photos' }],
    submissions: [
      sub(ANA, [file('a1'), file('a2')]),
      sub(BO, [file('b1')]),
      sub(CY, [file('c1')]),
      sub(DEE, [file('d1')]),
    ],
  });
}

const asked = which => asks.filter(a => a.which === which).map(a => a.id);
// The store answers an ask: the picture's address is its file and size.
function answer(id, which) {
  const ask = asks.find(a => a.id === id && a.which === which && !a.done);
  ask.done = true;
  ask.answer({ url: 'blob:' + which + '-' + id, release: ask.release, bytes: which === 'page' ? 400000 : 30000 });
  return settle();
}
const imgs = overlay => Array.from(overlay.querySelectorAll('.grader-work-img'));
const srcs = overlay => imgs(overlay).map(i => i.getAttribute('src'));
// The browser finishes loading what an img shows: a thumbnail is 400 px on its long side, a page 1,600.
function load(img) {
  const whole = /^blob:page/.test(img.getAttribute('src'));
  Object.defineProperty(img, 'complete', { value: true, configurable: true });
  Object.defineProperty(img, 'naturalWidth', { value: whole ? 1200 : 300, configurable: true });
  Object.defineProperty(img, 'naturalHeight', { value: whole ? 1600 : 400, configurable: true });
  fire(img, 'load');
}
const released = which => asks.filter(a => a.which === which && a.release.mock.calls.length).map(a => a.id);
const next = overlay => overlay.querySelector('[data-grader="next"]').click();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  realOpen = globalThis.openStudentWorkPage;
  asks = [];
  globalThis.openStudentWorkPage = (cid, f, which) =>
    new Promise(done => asks.push({ id: f.id, which, answer: done, release: vi.fn() }));
  localStorage.clear();
});
afterEach(async () => {
  closePages();
  // No ask is left on its way for the next test.
  asks.filter(a => !a.done).forEach(a => a.answer(null));
  await settle();
  window.WorkThumbs.forget();
  globalThis.openStudentWorkPage = realOpen;
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.useRealTimers();
});

describe('a page opens with its thumbnail', () => {
  it('asks for each page and its thumbnail once; the thumbnail stands in, then the page takes its place', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    expect(asked('page')).toEqual(['a1', 'a2']);
    expect(asked('thumb')).toEqual(['a1', 'a2']);
    const surface = overlay.querySelector('.grader-work-surface');
    expect(surface.classList.contains('is-loaded')).toBe(false);
    await answer('a1', 'thumb');
    expect(srcs(overlay)).toEqual(['blob:thumb-a1', null]);
    load(imgs(overlay)[0]);
    // No longer a grey sheet.
    expect(surface.classList.contains('is-loaded')).toBe(true);
    await answer('a1', 'page');
    expect(srcs(overlay)).toEqual(['blob:page-a1', null]);
  });

  it('a thumbnail already in memory is on the page as it is drawn, with no ask for it', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    // A tile on the Work Wall showed Bo's page.
    const tiles = window.WorkThumbs.holder();
    const tab = document.createElement('div');
    tab.innerHTML = '<img data-work-pic>'; // html-safe: fixed markup
    document.body.appendChild(tab);
    tiles.fill(tab, CID, () => file('b1'));
    await answer('b1', 'thumb');
    next(overlay);
    await settle();
    expect(srcs(overlay)).toEqual(['blob:thumb-b1']);
    expect(asked('thumb').filter(id => id === 'b1')).toEqual(['b1']);
    expect(asked('page').filter(id => id === 'b1')).toEqual(['b1']);
    tab.remove();
  });

  it('a step on and back asks for nothing again, and the pages shown before are not grey again', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    await answer('a1', 'page');
    await answer('a2', 'page');
    imgs(overlay).forEach(img => load(img));
    await answer('b1', 'page');
    next(overlay);
    await settle();
    load(imgs(overlay)[0]);
    const before = asks.length;
    overlay.querySelector('[data-grader="prev"]').click();
    await settle();
    expect(asks.length).toBe(before);
    expect(srcs(overlay)).toEqual(['blob:page-a1', 'blob:page-a2']);
    expect(Array.from(overlay.querySelectorAll('.grader-work-surface.is-loaded')).length).toBe(2);
  });
});

describe('the students one step either side', () => {
  it('their pages are asked for once the pages on screen are in, and a step shows them at once', async () => {
    const overlay = openGrader(seed, CID, PIECE, BO);
    await answer('b1', 'thumb');
    load(imgs(overlay)[0]);
    // Only the thumbnail is in: nothing is asked for ahead of the page itself.
    expect(asked('page')).toEqual(['b1']);
    await answer('b1', 'page');
    load(imgs(overlay)[0]);
    expect(asked('page')).toEqual(['b1', 'a1', 'a2', 'c1']);
    await answer('c1', 'page');
    const before = asked('page').length;
    next(overlay);
    await settle();
    expect(overlay.querySelector('.grader-work-scroll').dataset.sid).toBe(CY);
    expect(srcs(overlay)).toEqual(['blob:page-c1']);
    expect(asked('page').length).toBe(before);
  });

  it('a step on lets go of the pages two steps back, and keeps the ones beside', async () => {
    const overlay = openGrader(seed, CID, PIECE, BO);
    for (const id of ['b1']) await answer(id, 'page');
    load(imgs(overlay)[0]);
    for (const id of ['a1', 'a2', 'c1']) await answer(id, 'page');
    next(overlay);
    await settle();
    load(imgs(overlay)[0]);
    // Cy shows; Bo is beside and kept, Dee is asked for, Ana is two steps back.
    expect(asked('page')).toEqual(['b1', 'a1', 'a2', 'c1', 'd1']);
    expect(released('page').sort()).toEqual(['a1', 'a2']);
  });

  it('with a page still on its way after two and a half seconds, they are asked for anyway', async () => {
    openGrader(seed, CID, PIECE, BO);
    vi.advanceTimersByTime(window.GraderPages.AHEAD_MS - 1);
    expect(asked('page')).toEqual(['b1']);
    vi.advanceTimersByTime(1);
    expect(asked('page')).toEqual(['b1', 'a1', 'a2', 'c1']);
  });

  it('a step before the pages are in asks for no one else on the way', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    next(overlay);
    vi.advanceTimersByTime(window.GraderPages.AHEAD_MS - 1);
    // Ana's two and Bo's one: not Cy's, and nothing twice.
    expect(asked('page')).toEqual(['a1', 'a2', 'b1']);
  });
});

describe('the dialog closes', () => {
  it('every whole page is let go, the neighbours’ too; the thumbnails stay in memory for the next screen', async () => {
    const overlay = openGrader(seed, CID, PIECE, BO);
    await answer('b1', 'thumb');
    await answer('b1', 'page');
    load(imgs(overlay)[0]);
    for (const id of ['a1', 'a2', 'c1']) await answer(id, 'page');
    window.PageAssignments.closeGrader();
    expect(released('page').sort()).toEqual(['a1', 'a2', 'b1', 'c1']);
    expect(released('thumb')).toEqual([]);
    expect(window.WorkThumbs.kept().pictures).toBe(1);
    window.WorkThumbs.forget();
    expect(released('thumb')).toEqual(['b1']);
  });

  it('a page that comes after it closed is let go, not kept', async () => {
    openGrader(seed, CID, PIECE, BO);
    window.PageAssignments.closeGrader();
    await answer('b1', 'page');
    expect(released('page')).toEqual(['b1']);
  });
});
