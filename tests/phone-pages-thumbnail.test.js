/**
 * The phone's screens that open a whole page of student work (Full Screen,
 * the class list's peek, Mark Up) show the page's thumbnail at once when it
 * is in memory, with no request for it, and the whole page takes its place
 * when it is in (shared/work-thumbs.ts data-work-first). Demo Mode's
 * Science 8: Light Refraction Lab has work waiting; Cell Microscope Lab has
 * a page with marks.
 */
import { appSource } from './helpers/app-source.js';
import './setup-mobile.js';
import { runInThisContext } from 'vm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { newBankIndex } from './helpers/bc-bank-fixture.js';

const CID = 'sci8';
const LIGHT = 'sci8a21';
const LAB = 'sci8a1';
let wasDemo;
let stubDocument;
let DomEvent;
let asked;
let later;
let released;

function seedDemo() {
  window.isDemoMode = () => true;
  Object.keys(COURSES).forEach(cid => _clearCourseLocalState(cid));
  localStorage.clear();
  CURRICULUM_INDEX = newBankIndex(['SCI8']);
  seedIfNeeded();
  setStudentPageSwitch(CID, true, 'on_return');
  const work = getCourseSubmissions(CID);
  work.course.send_work = true;
  saveDemoStudentWork(CID, work);
}

function page() {
  const dom = parseHTML(
    '<!DOCTYPE html><html><body><div id="m-nav-stack"></div>' +
      '<div id="m-sheet-backdrop" class="u-hidden"></div><div id="m-sheet-container"></div>' +
      '<div id="m-toast"></div></body></html>',
  );
  dom.window.HTMLElement.prototype.scrollTo = function () {};
  dom.window.HTMLElement.prototype.scrollIntoView = function () {};
  dom.window.HTMLElement.prototype.focus = function () {};
  DomEvent = dom.window.Event;
  globalThis.document = dom.document;
}

const settle = () => new Promise(r => setTimeout(r, 0));
const files = (sid, aid) => getStudentSubmission(CID, sid, aid).files;
const answerPages = async () => {
  later.splice(0).forEach(go => go());
  await settle();
};

// A thumbnail another screen showed and let go: kept in memory (shared/work-kept.ts).
async function keepThumb(file) {
  const box = document.createElement('div');
  box.innerHTML = '<img data-work-pic>';
  document.body.appendChild(box);
  const h = WorkThumbs.holder();
  h.fill(box, CID, () => file);
  await settle();
  box.remove();
  h.sweep();
  asked.length = 0;
}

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
  asked = [];
  later = [];
  released = [];
  // Thumbnails answer at once; a whole page waits until answerPages().
  vi.spyOn(globalThis, 'openStudentWorkPage').mockImplementation((cid, file, which) => {
    asked.push(which + ':' + file.id);
    const pic = { url: 'blob:' + which + ':' + file.id, release: () => released.push(which + ':' + file.id) };
    return which === 'thumb' ? Promise.resolve(pic) : new Promise(r => later.push(() => r(pic)));
  });
});
afterEach(async () => {
  MGradeReader.close();
  MMarkUp.close();
  await answerPages();
  document.getElementById('m-sheet-container').innerHTML = '';
  MGradePhotos.releaseUnused();
  WorkThumbs.forget();
  vi.restoreAllMocks();
  globalThis.document = stubDocument;
});

describe('Full Screen', () => {
  let sid;
  beforeEach(() => {
    sid = MGradePhotos.toGrade(
      CID,
      getAssessments(CID).find(a => a.id === LIGHT),
    )[0];
  });
  const pages = () => [...document.querySelectorAll('#m-reader .m-reader-page')].map(img => img.getAttribute('src'));

  it('shows each page’s kept thumbnail at once, asks only for the whole pages, and they take its place', async () => {
    const f = files(sid, LIGHT);
    for (const file of f) await keepThumb(file);
    MGradeReader.open(CID, sid, LIGHT);
    await settle();
    expect(pages()).toEqual(f.map(x => 'blob:thumb:' + x.id));
    expect(asked).toEqual(f.map(x => 'page:' + x.id));
    await answerPages();
    expect(pages()).toEqual(f.map(x => 'blob:page:' + x.id));
    MGradeReader.close();
    expect(released).toEqual(f.map(x => 'page:' + x.id));
  });

  it('a whole page answered after it closed is let go and drawn nowhere', async () => {
    const f = files(sid, LIGHT);
    MGradeReader.open(CID, sid, LIGHT);
    await settle();
    const img = document.querySelector('#m-reader .m-reader-page');
    MGradeReader.close();
    await answerPages();
    expect(img.getAttribute('src')).toBeNull();
    expect(released).toEqual(f.map(x => 'page:' + x.id));
  });
});

describe('the class list’s peek', () => {
  let wasElement;
  beforeEach(() => {
    wasElement = globalThis.Element;
    globalThis.Element = document.defaultView.Element; // grade-look.js asks the target instanceof Element
    // Its hold-to-peek listens on the document it loads with: this test page's.
    runInThisContext(appSource('teacher-mobile/grade-look.ts'), { filename: 'teacher-mobile/grade-look.ts' });
    // tab-grade.js is a module that imports grade-look.js, so it tells the copy loaded with the app which class
    // the bar is for. Run its text too, so it reads the copy just loaded (appSource: its imports are globals).
    runInThisContext(appSource('teacher-mobile/grade-screen.ts'), { filename: 'teacher-mobile/grade-screen.ts' });
  });
  afterEach(() => {
    globalThis.Element = wasElement;
  });

  it('shows the kept thumbnail while the finger is down, then the whole page; let go once it is gone', async () => {
    const sid = MGradePhotos.toGrade(
      CID,
      getAssessments(CID).find(a => a.id === LIGHT),
    )[0];
    const file = files(sid, LIGHT)[0];
    await keepThumb(file);
    // html-safe: MGrade.renderSwiper escapes names and text; a test page
    document.getElementById('m-nav-stack').innerHTML = MGrade.renderSwiper(CID, LIGHT, { only: 'tograde' });
    MGradeLook.openRoster();
    await answerPages();
    asked.length = 0;
    const row = document.querySelector('.m-roster-row[data-sid="' + sid + '"]');
    row.dispatchEvent(new DomEvent('pointerdown', { bubbles: true }));
    await new Promise(r => setTimeout(r, 500));
    const img = document.querySelector('#m-peek img');
    expect(img.getAttribute('src')).toBe('blob:thumb:' + file.id);
    expect(asked).toEqual(['page:' + file.id]);
    await answerPages();
    expect(img.getAttribute('src')).toBe('blob:page:' + file.id);
    row.dispatchEvent(new DomEvent('pointerup', { bubbles: true }));
    expect(document.getElementById('m-peek')).toBeNull();
    document.getElementById('m-nav-stack').innerHTML = '';
    MGradePhotos.releaseUnused();
    expect(released).toContain('page:' + file.id);
  });
});

describe('Mark Up', () => {
  let sid;
  let file;
  beforeEach(() => {
    sid = getStudents(CID).find(s =>
      getAssessmentMarkup(CID, LAB).some(r => r.enrollment_id === s.id && r.marks.marks.length > 2),
    ).id;
    file = files(sid, LAB)[0];
  });
  const root = () => document.getElementById('m-markup');
  const img = () => root().querySelector('.m-markup-img');
  function loaded(w, h) {
    Object.defineProperty(img(), 'naturalWidth', { value: w, configurable: true });
    Object.defineProperty(img(), 'naturalHeight', { value: h, configurable: true });
    img().dispatchEvent(new DomEvent('load', { bubbles: true })); // linkedom has no capture phase
  }

  it('shows the kept thumbnail at once and asks only for the whole page, which takes its place', async () => {
    await keepThumb(file);
    MMarkUp.open(CID, LAB, sid, 0);
    await settle();
    expect(img().getAttribute('src')).toBe('blob:thumb:' + file.id);
    expect(asked).toEqual(['page:' + file.id]);
    // The page is shown only once the whole page is in, not its stand-in.
    loaded(150, 200);
    expect(root().hasAttribute('data-page-shown')).toBe(false);
    await answerPages();
    expect(img().getAttribute('src')).toBe('blob:page:' + file.id);
    loaded(900, 1200);
    expect(root().getAttribute('data-page-shown')).toBe(file.id);
  });

  it('closing lets the whole page go; one answered after it closed is let go too', async () => {
    MMarkUp.open(CID, LAB, sid, 0);
    await answerPages();
    MMarkUp.close();
    expect(released).toEqual(['page:' + file.id]);
    MMarkUp.open(CID, LAB, sid, 0);
    await settle();
    MMarkUp.close();
    await answerPages();
    expect(released).toEqual(['page:' + file.id, 'page:' + file.id]);
  });
});
