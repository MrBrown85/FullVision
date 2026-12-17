/**
 * Mark Up a photo on the phone (S9-F2): teacher-mobile/markup.ts, on Demo
 * Mode's sample work (Science 8, Cell Microscope Lab; Jordan's page has
 * marks, Noor sent two pages). The data functions are
 * tests/markup-data.test.js's.
 */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { readFileSync } from 'fs';
import { fullUrls } from '../scripts/sw-precache.mjs';
import { runInThisContext } from 'vm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { newBankIndex } from './helpers/bc-bank-fixture.js';
import { phoneFiles, phoneTestFiles } from './helpers/entry-files.js';

const CID = 'sci8';
const LAB = 'sci8a1';
let wasDemo;
let stubDocument;
let released;
let DomEvent;

function seedDemo() {
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
}

function turnOn({ sendWork = true, mode = 'on_return' } = {}) {
  setStudentPageSwitch(CID, true, mode);
  const work = getCourseSubmissions(CID);
  work.course.send_work = sendWork;
  saveDemoStudentWork(CID, work);
}

function page() {
  const dom = parseHTML(
    '<!DOCTYPE html><html><body><div id="m-nav-stack"></div>' +
      '<div id="m-sheet-backdrop" class="u-hidden"></div><div id="m-sheet-container"></div>' +
      '<div id="m-toast"></div></body></html>',
  );
  dom.window.HTMLElement.prototype.scrollTo = function () {};
  dom.window.HTMLElement.prototype.focus = function () {};
  // A stage 300 x 400 at the top left; the sample page is 1000 x 1294.
  dom.window.HTMLElement.prototype.getBoundingClientRect = function () {
    return { left: 0, top: 0, width: 300, height: 400, right: 300, bottom: 400 };
  };
  DomEvent = dom.window.Event;
  globalThis.document = dom.document;
}

const root = () => document.getElementById('m-markup');
const q = sel => root().querySelector(sel);
const files = sid => getStudentSubmission(CID, sid, LAB).files;
const working = (sid, i = 0) => getPageMarkup(CID, files(sid)[i].id).marks.marks;
const stage = () => q('.m-markup-stage');

// A finger (or the mouse) on the stage, in screen pixels.
function ptr(type, id, x, y) {
  const e = new DomEvent('pointer' + type, { bubbles: true, cancelable: true });
  e.pointerId = id;
  e.clientX = x;
  e.clientY = y;
  e.pointerType = 'touch';
  stage().dispatchEvent(e);
}
function drag(points, id = 1) {
  ptr('down', id, ...points[0]);
  points.slice(1).forEach(p => ptr('move', id, ...p));
  ptr('up', id, ...points[points.length - 1]);
}
const tap = (x, y) => drag([[x, y]]);
const tool = t => q('[data-mk="tool"][data-tool="' + t + '"]').click();

// Jordan has the sample's marks on his only page.
let jordan;

beforeAll(() => {
  wasDemo = window.isDemoMode;
  runInThisContext(appSource('shared/seed-data.js'), { filename: 'shared/seed-data.js' });
});
afterAll(() => {
  window.isDemoMode = wasDemo;
  CURRICULUM_INDEX = null;
  localStorage.clear();
});
beforeEach(() => {
  stubDocument = globalThis.document;
  page();
  seedDemo();
  released = [];
  vi.spyOn(globalThis, 'openStudentWorkPage').mockImplementation((cid, file) =>
    Promise.resolve({ url: 'blob:' + file.id, release: () => released.push(file.id) }),
  );
  jordan = getStudents(CID).find(s =>
    getAssessmentMarkup(CID, LAB).some(r => r.enrollment_id === s.id && r.marks.marks.length > 2),
  ).id;
});
afterEach(() => {
  MMarkUp.close();
  globalThis.document = stubDocument;
  vi.restoreAllMocks();
});

describe('with Send Work off', () => {
  it('does not open, and the photos full screen has no Mark Up', () => {
    turnOn({ sendWork: false });
    expect(MMarkUp.can(CID, LAB, jordan, 0)).toBe(false);
    expect(MMarkUp.open(CID, LAB, jordan, 0)).toBe(false);
    expect(root()).toBeNull();
  });
});

describe('with the student page and Send Work on', () => {
  beforeEach(() => turnOn());

  it('the board’s screen: Done, Mark Up, the name and page, Undo, Redo, six tools, the line and the hint', async () => {
    expect(MMarkUp.open(CID, LAB, jordan, 0)).toBe(true);
    const st = getStudents(CID).find(s => s.id === jordan);
    expect(q('[data-mk="done"]').textContent).toBe('Done');
    expect(q('.m-markup-title').textContent).toBe('Mark Up');
    expect(q('.m-markup-sub').textContent).toBe(displayName(st) + ' · Page 1 of ' + files(jordan).length);
    expect(q('[data-mk="undo"]').getAttribute('aria-label')).toBe('Undo');
    expect(q('[data-mk="redo"]').getAttribute('aria-label')).toBe('Redo');
    expect([...root().querySelectorAll('[data-mk="tool"]')].map(b => b.getAttribute('aria-label'))).toEqual([
      'Pen',
      'Highlight',
      'Note',
      'Tick',
      'Cross',
      'Eraser',
    ]);
    expect(q('[data-tool="pen"]').getAttribute('aria-pressed')).toBe('true');
    expect(q('.m-markup-sees').textContent).toBe(displayNameFirst(st) + ' sees these when you return the work.');
    expect(q('.m-markup-hint')).toBeNull();
    // The sample's notes are numbered pins with their words, escaped.
    expect([...root().querySelectorAll('.markup-pin text')].map(p => p.textContent)).toEqual(['1', '2', '3']);
    expect(q('.m-mk-note-text').textContent).toBe('Which cell is this? Label it onion or cheek.');
    await Promise.resolve();
    expect(q('.m-markup-img').getAttribute('src')).toBe('blob:' + files(jordan)[0].id);
  });

  it('a signed-in class: the piece is read again on opening, and newer marks are drawn', async () => {
    const file = files(jordan)[0];
    const real = globalThis.getPageMarkup;
    const was = { live: globalThis.studentWorkLive, load: globalThis.loadAssessmentMarkup };
    let newer = null;
    globalThis.studentWorkLive = () => true;
    globalThis.loadAssessmentMarkup = vi.fn(() => {
      newer = { ...real(CID, file.id), rev: 99, marks: { v: 1, marks: [] } };
      return Promise.resolve(true);
    });
    globalThis.getPageMarkup = (cid, id) => (newer && id === file.id ? newer : real(cid, id));
    try {
      MMarkUp.open(CID, LAB, jordan, 0);
      expect(globalThis.loadAssessmentMarkup).toHaveBeenCalledWith(CID, LAB);
      expect(MMarkUp.marks().length).toBeGreaterThan(0);
      await Promise.resolve();
      await Promise.resolve();
      expect(MMarkUp.marks()).toEqual([]);
    } finally {
      MMarkUp.close();
      globalThis.getPageMarkup = real;
      globalThis.studentWorkLive = was.live;
      globalThis.loadAssessmentMarkup = was.load;
    }
  });

  it('notes read in the card above the tools; the colour dots colour the Pen and Highlight', () => {
    MMarkUp.open(CID, LAB, jordan, 0);
    expect(root().querySelector('.m-markup-stage .m-mk-note')).toBeNull();
    expect(q('.m-markup-card .m-mk-note-text').textContent).toBe('Which cell is this? Label it onion or cheek.');
    expect([...root().querySelectorAll('[data-mk="color"]')].map(b => b.getAttribute('aria-label'))).toEqual([
      'Red',
      'Green',
      'Blue',
    ]);
    MMarkUp.setColor('blue');
    expect(q('[data-color="blue"]').getAttribute('aria-pressed')).toBe('true');
    drag([
      [50, 100],
      [150, 120],
    ]);
    expect(MMarkUp.marks().pop()).toMatchObject({ type: 'pen', color: 'blue' });
    MMarkUp.setTool('highlight');
    drag([
      [50, 140],
      [150, 160],
    ]);
    expect(MMarkUp.marks().pop()).toMatchObject({ type: 'highlight', color: 'blue' });
  });

  it('one finger draws a pen line; Done saves the whole set and the stored page is unchanged', async () => {
    const before = JSON.stringify(files(jordan));
    const n = working(jordan).length;
    MMarkUp.open(CID, LAB, jordan, 0);
    drag([
      [50, 100],
      [90, 110],
      [150, 120],
    ]);
    const pen = MMarkUp.marks().pop();
    expect(pen).toMatchObject({ type: 'pen', color: 'red' });
    expect(pen.points.length).toBe(3);
    pen.points.forEach(([x, y]) => {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    });
    // Nothing is saved while the page is open.
    expect(working(jordan)).toHaveLength(n);
    expect(await MMarkUp.done()).toBe(true);
    expect(root()).toBeNull();
    expect(working(jordan)).toHaveLength(n + 1);
    expect(JSON.stringify(files(jordan))).toBe(before);
    // The picture was let go.
    expect(released).toContain(files(jordan)[0].id);
  });

  it('two fingers move the page and draw nothing; a line a second finger lands on is dropped', () => {
    MMarkUp.open(CID, LAB, jordan, 0);
    const n = MMarkUp.marks().length;
    ptr('down', 1, 100, 100);
    ptr('move', 1, 120, 110);
    ptr('down', 2, 200, 200);
    ptr('move', 1, 60, 60);
    ptr('move', 2, 240, 240);
    ptr('up', 2, 240, 240);
    ptr('up', 1, 60, 60);
    expect(MMarkUp.marks()).toHaveLength(n);
    expect(q('.m-markup-layer').style.transform).toMatch(/scale\((?!1\))/);
  });

  it('Tick, Cross and Highlight are marks; Undo and Redo step through them', () => {
    MMarkUp.open(CID, LAB, jordan, 0);
    const n = MMarkUp.marks().length;
    tool('tick');
    tap(100, 100);
    tool('cross');
    tap(150, 150);
    tool('highlight');
    drag([
      [40, 300],
      [200, 300],
    ]);
    expect(
      MMarkUp.marks()
        .slice(n)
        .map(m => m.type),
    ).toEqual(['tick', 'cross', 'highlight']);
    expect(MMarkUp.marks()[n]).toMatchObject({ color: 'green' });
    q('[data-mk="undo"]').click();
    expect(MMarkUp.marks()).toHaveLength(n + 2);
    q('[data-mk="redo"]').click();
    expect(MMarkUp.marks()).toHaveLength(n + 3);
    expect(q('[data-mk="redo"]').disabled).toBe(true);
  });

  it('Note: a tap opens the note box, Add Note places a numbered pin; a tap on it changes its words', () => {
    MMarkUp.open(CID, LAB, jordan, 0);
    tool('note');
    tap(60, 330);
    expect(q('.m-markup-note-label').textContent).toBe('Note');
    expect(q('[data-mk="note-save"]').textContent).toBe('Add Note');
    q('.m-markup-note-text').value = '<b>Units?</b>';
    q('[data-mk="note-save"]').click();
    const note = MMarkUp.marks().pop();
    expect(note).toMatchObject({ type: 'note', text: '<b>Units?</b>' });
    expect([...root().querySelectorAll('.markup-pin text')].pop().textContent).toBe('4');
    expect(root().innerHTML).not.toContain('<b>Units?</b>');
    tap(60, 330);
    expect(q('[data-mk="note-save"]').textContent).toBe('Save Note');
    expect(q('.m-markup-note-text').innerHTML).toBe('&lt;b&gt;Units?&lt;/b&gt;');
    q('.m-markup-note-text').value = 'Units?';
    q('[data-mk="note-save"]').click();
    expect(
      MMarkUp.marks()
        .filter(m => m.type === 'note')
        .pop().text,
    ).toBe('Units?');
  });

  it('the Eraser takes away the marks it touches, on lift', () => {
    MMarkUp.open(CID, LAB, jordan, 0);
    tool('tick');
    tap(100, 100);
    const n = MMarkUp.marks().length;
    tool('eraser');
    ptr('down', 1, 100, 100);
    expect(MMarkUp.marks()).toHaveLength(n);
    ptr('up', 1, 100, 100);
    expect(MMarkUp.marks()).toHaveLength(n - 1);
    expect(MMarkUp.marks().some(m => m.type === 'tick' && Math.abs(m.x - 100 / 300) < 0.01)).toBe(false);
  });

  it('a mark made and erased before Return is never given to the student', async () => {
    const given = () => JSON.stringify(getStudentMarkup(CID, jordan, LAB));
    const was = given();
    MMarkUp.open(CID, LAB, jordan, 0);
    tool('cross');
    tap(120, 220);
    tool('eraser');
    tap(120, 220);
    tool('pen');
    drag([
      [20, 380],
      [80, 380],
    ]);
    const spy = vi.spyOn(globalThis, 'saveMarkup');
    await MMarkUp.done();
    // The erased cross was never saved, not even as the working copy.
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][2].marks.filter(m => m.type === 'cross')).toHaveLength(0);
    expect(working(jordan).filter(m => m.type === 'cross')).toHaveLength(0);
    // In a class that holds grades the student keeps what they had until Return.
    expect(given()).toBe(was);
    expect(studentMarkupWaiting(CID, jordan, LAB)).toBe(true);
    returnWork(CID, LAB, [jordan]);
    const out = getStudentMarkup(CID, jordan, LAB).files[0].marks.marks;
    expect(out.filter(m => m.type === 'cross')).toHaveLength(0);
    expect(out.filter(m => m.type === 'pen')).toHaveLength(2);
  });

  it('a class that does not hold grades says the student sees them once you tap Done', () => {
    turnOn({ mode: 'on_save' });
    MMarkUp.open(CID, LAB, jordan, 0);
    expect(q('.m-markup-sees').textContent).toMatch(/ sees these once you tap Done\.$/);
  });

  it('a piece with Students See Your Mark Up off says the student won’t see them', () => {
    const real = getAssessmentStudentWork;
    vi.spyOn(globalThis, 'getAssessmentStudentWork').mockImplementation((c, a) => ({
      ...real(c, a),
      students_see_markup: false,
    }));
    MMarkUp.open(CID, LAB, jordan, 0);
    expect(q('.m-markup-sees').textContent).toMatch(/ won’t see these marks\.$/);
  });

  it('a save answered after the screen closed changes nothing', async () => {
    MMarkUp.open(CID, LAB, jordan, 0);
    tool('tick');
    tap(100, 100);
    let answer;
    vi.spyOn(globalThis, 'saveMarkup').mockImplementation(() => new Promise(r => (answer = r)));
    const p = MMarkUp.done();
    MMarkUp.close();
    // Another student's page is open now.
    const noor = getStudents(CID).find(
      s => s.id !== jordan && (getStudentSubmission(CID, s.id, LAB)?.files || []).length > 1,
    ).id;
    MMarkUp.open(CID, LAB, noor, 0);
    await Promise.resolve();
    await Promise.resolve();
    const shown = root().innerHTML;
    answer({ result: 'changed', rev: 9, marks: { v: 1, marks: [{ id: 'x', type: 'tick', x: 0.5, y: 0.5 }] } });
    expect(await p).toBe(false);
    expect(root().innerHTML).toBe(shown);
    expect(MMarkUp.marks().some(m => m.id === 'x')).toBe(false);
  });

  it('a picture answered after the page changed is let go, not shown', async () => {
    const noor = getStudents(CID).find(s => (getStudentSubmission(CID, s.id, LAB)?.files || []).length > 1).id;
    let answers = [];
    openStudentWorkPage.mockImplementation(
      (cid, file) =>
        new Promise(r => answers.push(() => r({ url: 'blob:' + file.id, release: () => released.push(file.id) }))),
    );
    MMarkUp.open(CID, LAB, noor, 0);
    await MMarkUp.goPage(1);
    expect(q('.m-markup-sub').textContent).toMatch(/Page 2 of /);
    answers[0]();
    await Promise.resolve();
    await Promise.resolve();
    expect(released).toContain(files(noor)[0].id);
    expect(q('.m-markup-img').getAttribute('src')).toBeNull();
  });

  it('pages: Page 2 › and ‹ Page 1 save the page left', async () => {
    const noor = getStudents(CID).find(s => (getStudentSubmission(CID, s.id, LAB)?.files || []).length > 1).id;
    MMarkUp.open(CID, LAB, noor, 0);
    expect(q('[data-mk="next"]').textContent).toBe('Page 2 ›');
    expect(q('[data-mk="prev"]')).toBeNull();
    tool('tick');
    tap(100, 100);
    const n = working(noor, 0).length;
    await MMarkUp.goPage(1);
    expect(working(noor, 0)).toHaveLength(n + 1);
    expect(q('[data-mk="prev"]').textContent).toBe('‹ Page 1');
  });

  it('the paper has a pencil for Mark Up on the page in view, and Full Screen has one too', () => {
    // html-safe: MGrade.renderSwiper escapes names and text; a test page
    document.getElementById('m-nav-stack').innerHTML = MGrade.renderSwiper(CID, LAB);
    const box = document.querySelector('.m-work[data-sid="' + jordan + '"]');
    const pencil = box.querySelector('[data-action="m-markup-open"]');
    expect(pencil.getAttribute('aria-label')).toBe('Mark Up');
    expect(pencil.getAttribute('data-sid')).toBe(jordan);
    expect(pencil.getAttribute('data-page')).toBe('0');
    MGradePhotos.openFull(CID, box);
    const reader = document.getElementById('m-reader');
    expect(reader.querySelectorAll('.m-reader-page')).toHaveLength(files(jordan).length);
    const mark = reader.querySelector('[data-action="m-markup-open"]');
    expect(mark.getAttribute('data-sid')).toBe(jordan);
    MGradeReader.close();
  });
});

describe('the pen on a slow phone (speed assessment)', () => {
  beforeEach(() => turnOn());
  let frames;
  let raf;
  beforeEach(() => {
    frames = [];
    raf = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = fn => frames.push(fn);
  });
  afterEach(() => {
    globalThis.requestAnimationFrame = raf;
  });
  const flush = () => frames.splice(0).forEach(fn => fn());

  it('keeps every point, draws only the line, once a frame, and measures the page once a stroke', () => {
    MMarkUp.open(CID, LAB, jordan, 0);
    flush();
    const n = MMarkUp.marks().length;
    expect(n).toBeGreaterThan(2);
    let measured = 0;
    const el = stage();
    const rect = el.getBoundingClientRect.bind(el);
    el.getBoundingClientRect = () => {
      measured++;
      return rect();
    };
    const svg = vi.spyOn(MarkupDraw, 'svgHtml');
    const moves = Array.from({ length: 10 }, (_, i) => [60 + i * 10, 100 + i * 5]);
    ptr('down', 1, 50, 100);
    measured = 0;
    svg.mockClear();
    moves.forEach(p => ptr('move', 1, ...p));
    // Ten moves in one frame: no layout read, nothing drawn yet, one frame asked for.
    expect(measured).toBe(0);
    expect(svg).not.toHaveBeenCalled();
    expect(frames).toHaveLength(1);
    flush();
    // One draw, of the line alone: the page's other marks are not drawn again.
    expect(svg).toHaveBeenCalledTimes(1);
    expect(svg.mock.calls[0][0].marks).toHaveLength(1);
    expect(root().querySelectorAll('.m-markup-live polyline')).toHaveLength(1);
    ptr('up', 1, ...moves[moves.length - 1]);
    // On lift the page is drawn whole, with the line in it and no separate layer.
    expect(svg.mock.calls.pop()[0].marks).toHaveLength(n + 1);
    expect(root().querySelector('.m-markup-live')).toBeNull();
    // Every point is kept, in order.
    const pts = MMarkUp.marks().pop().points;
    expect(pts).toHaveLength(moves.length + 1);
    pts.slice(1).forEach((p, i) => expect(p[0]).toBeGreaterThan(pts[i][0]));
  });
});

describe('the phone loads Mark Up', () => {
  it('in its page, its offline copy and its tests; the shell opens it', () => {
    // The page runs it from its entry, teacher-mobile/entry.js (docs/plans/es-modules-plan.md, slice 10).
    expect(phoneFiles()).toContain('teacher-mobile/markup.ts');
    // The offline copy as the build makes it (scripts/sw-precache.mjs).
    expect(fullUrls(readFileSync('sw.js', 'utf-8'), page => readFileSync(page, 'utf-8'))).toContain(
      '/teacher-mobile/markup.ts',
    );
    expect(phoneTestFiles()).toContain('teacher-mobile/markup.ts');
    expect(appSource('teacher-mobile/shell.ts')).toContain("action === 'm-markup-open'");
  });
});
