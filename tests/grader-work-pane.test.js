/**
 * The grader dialog's work pane (S6-F1 to F3, Demo Mode): the pages beside
 * the scoring, Whole Page and Fit Width, the student's note, Focus on
 * Work's short level names, Add Work and Grade From Paper for a student
 * with nothing in, "Same photo as", and Unsubmit (was Delete Work) with Colin's approved
 * confirm (ruling 102, item 9 of the photo-warning wording).
 *
 * With Send Work off the dialog is as it was: no pane. Every answer that
 * comes back later (a page's picture, a shrunk file, a confirm's Yes) is
 * dropped when the dialog has moved to another student.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { U, seedClass, clearClass, openGrader, closePages, settle, fire } from './helpers/pin-save-paths.js';

const CID = U(1);
const PIECE = U(31);
const Q = U(41);
const P = U(42);
const ANA = U(101); // two pages and a note; she/her
const BO = U(102); // one page, the same photo as Cy's
const CY = U(103); // one page; and a page the teacher added
const DEE = U(104); // nothing in
const EVA = U(105); // nothing in
let wasDemo;
let realOpen;

function file(id, n, hash, by) {
  return { id, page: n, path: 'lab-p' + n + '.jpg', thumb_path: 'lab-p' + n + '-t.jpg', sha256: hash, added_by: by };
}
function sub(sid, files, extra) {
  return Object.assign(
    {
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
    },
    extra || {},
  );
}

function seed({ sendWork = true } = {}) {
  seedClass(CID, {
    students: [
      { id: ANA, firstName: 'Ana', lastName: 'Avila', pronouns: 'she/her' },
      { id: BO, firstName: 'Bo', lastName: 'Bell' },
      { id: CY, firstName: 'Cy', lastName: 'Cole' },
      { id: DEE, firstName: 'Dee', lastName: 'Dunn' },
      { id: EVA, firstName: 'Eva', lastName: 'Ernst' },
    ],
    learningMaps: {
      subjects: [],
      sections: [
        { id: U(51), name: 'Question', tags: [{ id: Q, label: 'Question', text: 'Ask questions' }] },
        { id: U(52), name: 'Plan', tags: [{ id: P, label: 'Plan', text: 'Plan a test' }] },
      ],
      _customized: true,
      _version: 1,
      _flatVersion: 2,
    },
    assessments: [{ id: PIECE, title: 'Conscription', tagIds: [Q, P], date: '2026-10-20', dueDate: '2026-10-30' }],
    courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
  });
  saveDemoStudentWork(CID, {
    course: { send_work: sendWork },
    assessments: [{ id: PIECE, students_send: 'photos' }],
    submissions: [
      sub(ANA, [file('a1', 1, 'ha1'), file('a2', 2, 'ha2')], { note: 'I spent the most time on the letter.' }),
      sub(BO, [file('b1', 1, 'same')]),
      sub(CY, [file('c1', 1, 'same'), file('c2', 2, 'hc2', 'teacher')]),
    ],
  });
}

const $ = (o, sel) => o.querySelector(sel);
const text = el => el.textContent.replace(/\s+/g, ' ').trim();

beforeEach(() => {
  // The work is from Oct 30, 2026, and a date names its year once the school
  // year turns (Aug 1); the clock is set inside 2026-27 so these labels do
  // not age. They failed on the real clock from Aug 1, 2027.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-05T19:00:00Z'));
  wasDemo = window.isDemoMode;
  window.isDemoMode = () => true;
  realOpen = globalThis.openStudentWorkPage;
  localStorage.clear();
});
afterEach(() => {
  globalThis.openStudentWorkPage = realOpen;
  document.querySelectorAll('.confirm-overlay').forEach(el => el.remove());
  closePages();
  window.WorkThumbs.forget();
  clearClass(CID);
  localStorage.clear();
  window.isDemoMode = wasDemo;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Send Work off: the pane follows the work', () => {
  const nothingIn = () => {
    seed({ sendWork: false });
    saveDemoStudentWork(CID, {
      course: { send_work: false },
      assessments: [{ id: PIECE, students_send: 'photos' }],
      submissions: [],
    });
  };

  it('nothing in for the piece: no work pane, no work line', () => {
    const overlay = openGrader(nothingIn, CID, PIECE, ANA);
    expect($(overlay, '.grader-dialog').classList.contains('has-work')).toBe(false);
    expect($(overlay, '.grader-work')).toBeNull();
    // The top bar's chips for what came in are drawn only beside the work.
    expect($(overlay, '.grader-work-line').children.length).toBe(0);
  });

  it('work in: the pages show beside the scoring, and nobody is To Grade or Not In', () => {
    const overlay = openGrader(() => seed({ sendWork: false }), CID, PIECE, ANA);
    expect($(overlay, '.grader-dialog').classList.contains('has-work')).toBe(true);
    expect($(overlay, '.grader-work')).not.toBeNull();
    const piece = getAssessments(CID).find(a => a.id === PIECE);
    expect(GraderWork.workOn(CID, piece)).toBe(false);
    expect(GraderWork.workShown(CID, piece)).toBe(true);
    const counts = GraderWork.workCounts(CID, PIECE);
    expect(counts.tograde).toBe(0);
    expect(counts.notin).toBe(0);
  });

  it('Students Send is Nothing, with Send Work on: work a teacher added still shows', () => {
    const overlay = openGrader(
      () => {
        seed();
        const work = getCourseSubmissions(CID);
        work.assessments = [{ id: PIECE, students_send: 'nothing' }];
        saveDemoStudentWork(CID, work);
      },
      CID,
      PIECE,
      ANA,
    );
    expect($(overlay, '.grader-dialog').classList.contains('has-work')).toBe(true);
    expect(GraderWork.workCounts(CID, PIECE).notin).toBe(0);
  });
});

describe('the pages beside the scoring', () => {
  it('the line, every page at once, the note and the pictures', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    expect($(overlay, '.grader-dialog').classList.contains('has-work')).toBe(true);
    // A chip on the top bar (the board "The Grader With Mark Up Built In", Nov 29 2026), the whole line on hover.
    expect(text($(overlay, '.grader-toolbar .grader-work-what'))).toBe('Handed In Oct 30');
    expect($(overlay, '.grader-work-what').getAttribute('title')).toMatch(
      /^Submitted Oct 30, \d{1,2}:\d\d (am|pm) · 2 photos$/,
    );
    // The scoring sits in its own column, beside the pane.
    expect($(overlay, '.grader-panel-col .grader-body')).not.toBeNull();
    // Every page, one under the next at Fit Width (the board opens so), each a sheet named for a screen reader: no pager.
    expect(Array.from(overlay.querySelectorAll('.grader-work-sheet')).map(s => s.getAttribute('aria-label'))).toEqual([
      'Page 1 of 2',
      'Page 2 of 2',
    ]);
    expect($(overlay, '[data-grader="work-page"]')).toBeNull();
    expect($(overlay, '.grader-work-pages').className).toBe('grader-work-pages fit-width');
    // How the pages show sits on the bar floating over the pages.
    expect($(overlay, '.grader-work .grader-work-bar [data-grader="work-fit"][data-fit="all"]')).not.toBeNull();
    expect(text($(overlay, '.grader-work-note-title'))).toBe('Ana’s Note, Sent With the Work');
    expect(text($(overlay, '.grader-work-note p'))).toBe('I spent the most time on the letter.');
    const imgs = () => Array.from(overlay.querySelectorAll('.grader-work-img'));
    expect(imgs().map(i => i.getAttribute('alt'))).toEqual(['Page 1 of Conscription', 'Page 2 of Conscription']);
    await settle();
    expect(imgs().map(i => i.getAttribute('src'))).toEqual([
      '/assets/sample-work/lab-p1.jpg',
      '/assets/sample-work/lab-p2.jpg',
    ]);
  });

  it('a kept file and a note, nothing else: both show', () => {
    const overlay = openGrader(
      () => {
        seed();
        const work = getCourseSubmissions(CID);
        const ana = work.submissions.find(s => s.enrollment_id === ANA);
        Object.assign(ana, { files: [], kept: { kind: 'pages', bytes: 9 } });
        saveDemoStudentWork(CID, work);
      },
      CID,
      PIECE,
      ANA,
    );
    expect(overlay.querySelectorAll('.kept-file').length).toBe(1);
    expect($(overlay, '.grader-work-pages')).toBeNull();
    expect(text($(overlay, '.grader-work-note p'))).toBe('I spent the most time on the letter.');
  });

  it('Fit Width, Whole Page, Side by Side, the zoom, a click on a page and Rotate change the view only', () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    const before = JSON.stringify(getCourseSubmissions(CID));
    const pages = () => Array.from(overlay.querySelectorAll('.grader-work-page'));
    const fit = () => $(overlay, '.grader-work-pages').className;
    expect(Array.from(overlay.querySelectorAll('[data-grader="work-fit"]')).map(text)).toEqual([
      'Fit Width',
      'Whole Page',
      'Side by Side',
    ]);
    // Fit Width as the board opens, until the teacher's choice is kept.
    expect(fit()).toBe('grader-work-pages fit-width');
    $(overlay, '[data-grader="work-fit"][data-fit="all"]').click();
    expect(fit()).toBe('grader-work-pages fit-all');
    const drawn = pages()[0];
    $(overlay, '[data-grader="work-fit"][data-fit="width"]').click();
    expect(fit()).toBe('grader-work-pages fit-width');
    // The pages are resized where they are, not drawn again.
    expect(pages()[0]).toBe(drawn);
    // The choice is kept for the next dialog on this device.
    expect(localStorage.getItem('fv-grader-work-fit')).toBe('width');
    $(overlay, '[data-grader="work-fit"][data-fit="page"]').click();
    expect(fit()).toBe('grader-work-pages fit-page');
    expect(localStorage.getItem('fv-grader-work-fit')).toBe('page');
    // − 100% +: the percent of the fit, in steps, kept on this device; a fit chosen is 100% again.
    const zoomIn = () => $(overlay, '[data-grader="work-zoom"][data-step="1"]');
    expect(text($(overlay, '.grader-zoom-now'))).toBe('100%');
    zoomIn().click();
    zoomIn().click();
    expect(text($(overlay, '.grader-zoom-now'))).toBe('150%');
    expect(localStorage.getItem('fv-grader-work-zoom')).toBe('150');
    $(overlay, '[data-grader="work-zoom"][data-step="-1"]').click();
    expect(text($(overlay, '.grader-zoom-now'))).toBe('125%');
    $(overlay, '.grader-zoom-menu [data-zoom="300"]').click();
    expect(text($(overlay, '.grader-zoom-now'))).toBe('300%');
    expect(zoomIn().disabled).toBe(true);
    $(overlay, '.grader-zoom-menu [data-zoom="all"]').click();
    expect(text($(overlay, '.grader-zoom-now'))).toBe('100%');
    expect(fit()).toBe('grader-work-pages fit-all');
    expect(localStorage.getItem('fv-grader-work-fit')).toBe('all');
    expect(localStorage.getItem('fv-grader-work-zoom')).toBe(null);
    // Side by Side: a click on a page shows every page full width.
    pages()[1].click();
    expect(fit()).toBe('grader-work-pages fit-width');
    expect(localStorage.getItem('fv-grader-work-fit')).toBe('all');
    // Fit Width: the bar's Rotate turns the page at the pane's centre (said here: linkedom lays nothing out).
    expect($(overlay, '.grader-work-bar .grader-work-rotate')).not.toBeNull();
    vi.spyOn(GraderView, 'pageAtCentre').mockReturnValue(1);
    $(overlay, '.grader-work-bar .grader-work-rotate').click();
    expect(Array.from(overlay.querySelectorAll('.grader-work-sheet')).map(s => s.dataset.turn)).toEqual(['0', '90']);
    // Side by Side: no Rotate on the bar; each page has its own, and page 2's turns page 2 only.
    $(overlay, '[data-grader="work-fit"][data-fit="all"]').click();
    expect($(overlay, '.grader-work-bar .grader-work-rotate')).toBeNull();
    $(overlay, '.grader-work-turn[data-at="1"]').click();
    expect(Array.from(overlay.querySelectorAll('.grader-work-sheet')).map(s => s.dataset.turn)).toEqual(['0', '180']);
    expect(JSON.stringify(getCourseSubmissions(CID))).toBe(before);
  });

  it('a picture that comes back after the dialog moved on is let go, not shown', async () => {
    const asks = [];
    const release = vi.fn();
    globalThis.openStudentWorkPage = (cid, file, which) => new Promise(answer => asks.push({ which, answer }));
    const overlay = openGrader(seed, CID, PIECE, ANA);
    const first = asks.filter(a => a.which === 'page').pop();
    $(overlay, '[data-grader="next"]').click();
    first.answer({ url: 'blob:ana', release });
    await settle();
    expect(release).toHaveBeenCalledTimes(1);
    expect($(overlay, '.grader-work-img').getAttribute('src')).not.toBe('blob:ana');
    // Every other ask is answered, so none is left on its way for the next test.
    asks.forEach(a => a.answer(null));
    await settle();
  });

  it('the picture on screen is let go when the dialog closes', async () => {
    const release = vi.fn();
    globalThis.openStudentWorkPage = (cid, file, which) =>
      Promise.resolve(which === 'page' ? { url: 'blob:' + file.id, release } : null);
    openGrader(seed, CID, PIECE, ANA);
    await settle();
    window.PageAssignments.closeGrader();
    // Both pages' pictures.
    expect(release).toHaveBeenCalledTimes(2);
  });

  it('Same photo as names the other student, and opens them', () => {
    const overlay = openGrader(seed, CID, PIECE, BO);
    const same = $(overlay, '.grader-work-same');
    expect(text(same)).toBe('Same Photo as Cy C.');
    same.click();
    expect(text($(overlay, '.grader-student'))).toBe('Cy Cole');
    expect(text($(overlay, '.grader-work-same'))).toBe('Same Photo as Bo B.');
    expect($(overlay, '.grader-work-what').getAttribute('title')).toMatch(/· 2 photos$/);
  });

  // The strip of initials moved into Show's menu (the board, with the review): the students whose work waits,
  // by name, under the choices; a name opens that student.
  it('Show’s menu lists the students whose work waits, by name, and a name opens them', () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    expect(text($(overlay, '.grader-show [data-show="tograde"]'))).toBe('To Grade 3');
    expect(text($(overlay, '.grader-show-menu .grader-menu-head'))).toBe('Students to Grade');
    const who = () => Array.from(overlay.querySelectorAll('.grader-show-menu .grader-work-who'));
    expect(who().map(text)).toEqual(['Ana Avila', 'Bo Bell', 'Cy Cole']);
    expect(who()[0].getAttribute('aria-current')).toBe('true');
    who()[2].click();
    expect(text($(overlay, '.grader-student'))).toBe('Cy Cole');
    expect(who()[2].getAttribute('aria-current')).toBe('true');
    expect($(overlay, '.grader-show-btn').getAttribute('aria-label')).toBe('Show: All, ' + getStudents(CID).length);
  });
});

describe('Focus on Work', () => {
  it('narrows the scoring to short level names that keep their whole names', () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    $(overlay, '[data-grader="work-focus"]').click();
    const dialog = $(overlay, '.grader-dialog');
    expect(dialog.classList.contains('is-focus')).toBe(true);
    // The handle is the rubric's edge: a separator, named Rubric Width, that says its size.
    const handle = $(overlay, '[data-grader="work-focus"]');
    expect(handle.getAttribute('role')).toBe('separator');
    expect(handle.getAttribute('aria-label')).toBe('Rubric Width');
    expect(handle.getAttribute('aria-valuetext')).toMatch(/^Small, /);
    expect($(overlay, '.grader-work-pages').classList.contains('fit-width')).toBe(true);
    // Narrowed is kept on this device, as the board says.
    expect(localStorage.getItem('fv-grader-narrow')).toBe('1');
    const prf = Array.from(overlay.querySelectorAll('.grader-panel-col button')).find(
      b => b.getAttribute('aria-label') === 'Proficient',
    );
    expect(prf).toBeTruthy();
    expect(text($(prf, '.lvl-short'))).toBe('PRF');
    // A level picked in Focus scores as it did.
    prf.click();
    expect(GraderWork.workStateOf(CID, PIECE, ANA)).toBe('toreturn');
    // Off again: the whole names.
    $(overlay, '[data-grader="work-focus"]').click();
    expect(dialog.classList.contains('is-focus')).toBe(false);
  });
});

describe('Nothing in: Add Work and Grade From Paper', () => {
  it('says what is owed and offers Choose Files and Set Dee To', () => {
    const overlay = openGrader(seed, CID, PIECE, DEE);
    const days = Math.round((Date.parse(courseToday(CID)) - Date.parse('2026-10-30')) / 86400000);
    expect(text($(overlay, '.grader-work-what'))).toBe('Not In');
    expect($(overlay, '.grader-work-what').getAttribute('title')).toBe(
      days > 0 ? 'Not In · ' + days + (days === 1 ? ' day late' : ' days late') : 'Not In · Due Oct 30',
    );
    // Late shows as a chip only when it is late.
    const late = $(overlay, '.grader-chip.is-late');
    if (days > 0) expect(text(late)).toBe(days + (days === 1 ? ' Day Late' : ' Days Late'));
    else expect(late).toBeNull();
    const pane = $(overlay, '.grader-addwork');
    expect(Array.from(pane.querySelectorAll('h3')).map(text)).toEqual(['Add Work for Dee', 'Grade From Paper']);
    expect(text($(pane, '.grader-addwork-hint'))).toBe('Photos or PDFs. Photos are made smaller before they upload.');
    expect(text($(pane, '.grader-addwork-choose'))).toBe('Choose Files');
    expect(text($(pane, '.grader-setto-btn'))).toBe('Set Dee To');
  });

  it('Set Dee To sets every competency and records the work as on paper', async () => {
    const overlay = openGrader(seed, CID, PIECE, DEE);
    $(overlay, '[data-grader="work-setto-menu"]').click();
    expect($(overlay, '.grader-setto-menu').hasAttribute('hidden')).toBe(false);
    $(overlay, '.grader-setto-menu [data-action="graderSetTo"][data-score="3"]').click();
    const levels = (getScores(CID)[DEE] || []).filter(e => e.assessmentId === PIECE).map(e => [e.tagId, e.score]);
    expect(levels.sort()).toEqual(
      [
        [Q, 3],
        [P, 3],
      ].sort(),
    );
    await settle();
    expect(getStudentSubmission(CID, DEE, PIECE).on_paper).toBe(true);
    expect(text($(overlay, '.grader-work-what'))).toBe('Handed In on Paper');
    expect(GraderWork.workStateOf(CID, PIECE, DEE)).toBe('toreturn');
  });

  it('setToFromPaper leaves a level already given, and sets nothing under Missing', async () => {
    seed();
    Grader.setLevel(CID, DEE, PIECE, Q, 1, 0);
    expect(GraderWork.setToFromPaper(CID, PIECE, DEE, 4).set).toBe(1);
    const got = Object.fromEntries(
      (getScores(CID)[DEE] || []).filter(e => e.assessmentId === PIECE).map(e => [e.tagId, e.score]),
    );
    expect(got).toEqual({ [Q]: 1, [P]: 4 });
    Grader.setStatus(CID, EVA, PIECE, 'NS');
    const out = GraderWork.setToFromPaper(CID, PIECE, EVA, 3);
    expect(out.set).toBe(0);
    expect((await out.paper).marked).toBe(0);
  });

  it('Choose Files shrinks each file and adds the pages as the teacher’s', async () => {
    const pages = [{ blob: new Blob(['x']), thumb: new Blob(['t']), hash: 'h' }];
    vi.spyOn(PhotoShrink, 'prepare').mockResolvedValue({ ok: true, kind: 'jpeg', pages });
    const added = vi.fn().mockResolvedValue({ result: 'sent' });
    const real = globalThis.addStudentWorkPages;
    globalThis.addStudentWorkPages = added;
    try {
      const overlay = openGrader(seed, CID, PIECE, DEE);
      const input = $(overlay, '.grader-work-files');
      Object.defineProperty(input, 'files', { value: [new Blob(['a']), new Blob(['b'])], configurable: true });
      fire(input, 'change');
      expect(text($(overlay, '.grader-addwork-choose'))).toBe('Adding…');
      await settle();
      expect(PhotoShrink.prepare).toHaveBeenCalledTimes(2);
      expect(added).toHaveBeenCalledWith(CID, DEE, PIECE, pages.concat(pages), { mode: 'new' });
    } finally {
      globalThis.addStudentWorkPages = real;
    }
  });

  it('each refusal from keeping the pages has its own sentence; any other keeps the old one', async () => {
    const pages = [{ blob: new Blob(['x']), thumb: new Blob(['t']), hash: 'h' }];
    vi.spyOn(PhotoShrink, 'prepare').mockResolvedValue({ ok: true, kind: 'jpeg', pages });
    const real = globalThis.addStudentWorkPages;
    const overlay = openGrader(seed, CID, PIECE, DEE);
    const choose = async result => {
      globalThis.addStudentWorkPages = vi.fn().mockResolvedValue({ result });
      const input = $(overlay, '.grader-work-files');
      Object.defineProperty(input, 'files', { value: [new Blob(['a'])], configurable: true });
      fire(input, 'change');
      await settle();
      return text($(overlay, '.grader-addwork-msg'));
    };
    try {
      expect(await choose('class_full')).toBe('This class has no room for more photos.');
      expect(await choose('nothing_sent')).toBe('That work was taken away meanwhile. Add it again as new work.');
      expect(await choose('uploading')).toBe("That work is still uploading. Try again when it's in.");
      expect(await choose('on_paper')).toBe('This was handed in on paper. Use Replace Them to add photos.');
      expect(await choose('not_found')).toBe('This student is no longer in this class.');
      expect(await choose('failed')).toBe("The photos couldn't be kept. Try again.");
    } finally {
      globalThis.addStudentWorkPages = real;
    }
  });

  it('a Word file is refused with the plan’s line; a locked PDF, or no PDF reader, says so', async () => {
    const overlay = openGrader(seed, CID, PIECE, DEE);
    const input = () => $(overlay, '.grader-work-files');
    const choose = async answer => {
      PhotoShrink.prepare.mockResolvedValueOnce(answer);
      Object.defineProperty(input(), 'files', { value: [new Blob(['a'])], configurable: true });
      fire(input(), 'change');
      await settle();
      return text($(overlay, '.grader-addwork-msg'));
    };
    vi.spyOn(PhotoShrink, 'prepare');
    expect(await choose({ ok: false, reason: 'office', office: 'word' })).toBe('Save it as a PDF first.');
    expect(await choose({ ok: false, reason: 'unreadable', kind: 'pdf', locked: true })).toBe(
      'That PDF has a password. Save a copy without one, then add it.',
    );
    expect(await choose({ ok: false, reason: 'no_decoder', kind: 'pdf' })).toBe(
      "The PDF reader couldn't load. Check the connection and try again.",
    );
    expect(await choose({ ok: false, reason: 'too_many_pages', kind: 'pdf' })).toBe(
      'That PDF is too long to add here.',
    );
  });

  it('Choose Files hands PhotoShrink the PDF reader, so a PDF becomes pages', async () => {
    const pages = [{ blob: new Blob(['p']), thumb: new Blob(['t']), width: 2000, height: 1500, sha256: 'x' }];
    const prepare = vi.spyOn(PhotoShrink, 'prepare').mockResolvedValue({ ok: true, kind: 'pdf', pages });
    const overlay = openGrader(seed, CID, PIECE, DEE);
    const input = $(overlay, '.grader-work-files');
    Object.defineProperty(input, 'files', { value: [new Blob(['%PDF'])], configurable: true });
    fire(input, 'change');
    await settle();
    expect(prepare.mock.calls[0][1]).toEqual({ openPdf: PhotoReaders.openPdf });
    expect(typeof PhotoReaders.openPdf).toBe('function');
  });

  it('a file’s answer that comes back after the dialog moved on says nothing on the next student', async () => {
    let answer;
    vi.spyOn(PhotoShrink, 'prepare').mockImplementation(() => new Promise(r => (answer = r)));
    const overlay = openGrader(seed, CID, PIECE, DEE);
    const input = $(overlay, '.grader-work-files');
    Object.defineProperty(input, 'files', { value: [new Blob(['a'])], configurable: true });
    fire(input, 'change');
    await settle();
    $(overlay, '[data-grader="next"]').click();
    expect(text($(overlay, '.grader-student'))).toBe('Eva Ernst');
    answer({ ok: false, reason: 'office' });
    await settle();
    expect(text($(overlay, '.grader-addwork-msg'))).toBe('');
  });
});

describe('Unsubmit (was Delete Work; ruling 102, item 9)', () => {
  const ask = overlay => {
    $(overlay, '[data-grader="work-unsubmit"]').click();
    const c = document.querySelector('.confirm-overlay');
    return {
      title: text(c.querySelector('.confirm-title')),
      message: text(c.querySelector('.confirm-message')),
      ok: document.getElementById('confirm-ok-btn'),
      cancel: document.getElementById('confirm-cancel-btn'),
    };
  };

  it('asks in the approved words, and deletes only on Unsubmit', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    Grader.setLevel(CID, ANA, PIECE, Q, 3, 0);
    expect(text($(overlay, '[data-grader="work-unsubmit"]'))).toBe('Unsubmit');
    const c = ask(overlay);
    expect(c.title).toBe('Unsubmit Ana’s Work?');
    expect(c.message).toBe(
      'Ana’s 2 photos for Conscription are deleted, and she can send it again. Her grade and your comments stay. Deleted photos can’t come back.',
    );
    expect(c.ok.textContent).toBe('Unsubmit');
    expect(c.cancel.textContent).toBe('Keep It');
    expect(c.ok.className).toContain('danger');
    c.cancel.onclick();
    expect(getStudentSubmission(CID, ANA, PIECE)).not.toBeNull();
    ask(overlay).ok.onclick();
    await settle();
    expect(getStudentSubmission(CID, ANA, PIECE)).toBeNull();
    // The grade stays.
    expect((getScores(CID)[ANA] || []).some(e => e.assessmentId === PIECE && e.tagId === Q && e.score === 3)).toBe(
      true,
    );
    expect($(overlay, '.grader-addwork')).not.toBeNull();
  });

  it('names the page the teacher added', () => {
    const overlay = openGrader(seed, CID, PIECE, CY);
    expect(ask(overlay).message).toBe(
      'Cy’s 1 photo and the page you added for Conscription are deleted, and Cy can send it again. Cy’s grade and your comments stay. Deleted photos can’t come back.',
    );
  });

  it('names the pages when every one is the teacher’s', () => {
    const overlay = openGrader(
      () => {
        seed();
        const work = getCourseSubmissions(CID);
        work.submissions.push(
          sub(DEE, [file('d1', 1, 'hd1', 'teacher'), file('d2', 2, 'hd2', 'teacher')], { sent_by: 'teacher' }),
        );
        saveDemoStudentWork(CID, work);
      },
      CID,
      PIECE,
      DEE,
    );
    expect(ask(overlay).message).toBe(
      'The 2 pages you added for Dee on Conscription are deleted, and Dee can send it again. Dee’s grade and your comments stay. Deleted photos can’t come back.',
    );
  });

  it('a PowerPoint handed in as it is: Unsubmit says it is deleted, as for a photo', () => {
    const overlay = openGrader(
      () => {
        seed();
        const work = getCourseSubmissions(CID);
        work.submissions.push(sub(DEE, [], { kept: { kind: 'pptx', bytes: 90000 } }));
        saveDemoStudentWork(CID, work);
      },
      CID,
      PIECE,
      DEE,
    );
    const c = ask(overlay);
    expect(c.message).toBe(
      'Dee’s PowerPoint file for Conscription is deleted, and Dee can send it again. Dee’s grade and your comments stay. A deleted file can’t come back.',
    );
    expect(c.ok.className).toContain('danger');
  });

  it('with photos beside the kept file, Unsubmit names it too', () => {
    const files = [{ id: 'f1', added_by: 'teacher' }];
    const said = GraderWork.unsubmitAsk(
      { title: 'Conscription' },
      { id: DEE, firstName: 'Dee' },
      sub(DEE, files, { kept: { kind: 'pptx', bytes: 90000 } }),
    );
    expect(said.message).toContain('The PowerPoint file goes with them.');
  });

  it('work handed in on paper: Unsubmit asks lightly, and Add Work is back', async () => {
    const overlay = openGrader(
      () => {
        seed();
        const work = getCourseSubmissions(CID);
        work.submissions.push(sub(DEE, [], { sent_by: 'teacher', on_paper: true }));
        saveDemoStudentWork(CID, work);
      },
      CID,
      PIECE,
      DEE,
    );
    expect(text($(overlay, '.grader-work-empty'))).toBe('Handed in on paper. Grade it from the paper.');
    Grader.setLevel(CID, DEE, PIECE, Q, 2, 0);
    const c = ask(overlay);
    expect(c.title).toBe('Unsubmit Dee’s Work?');
    expect(c.message).toBe(
      'Dee’s work on Conscription goes back to not handed in, and Dee can send it again. Dee’s grade and your comments stay.',
    );
    expect(c.ok.className).not.toContain('danger');
    c.ok.onclick();
    await settle();
    expect(getStudentSubmission(CID, DEE, PIECE)).toBeNull();
    expect((getScores(CID)[DEE] || []).some(e => e.assessmentId === PIECE && e.tagId === Q && e.score === 2)).toBe(
      true,
    );
    expect($(overlay, '.grader-addwork')).not.toBeNull();
    expect(text($(overlay, '.grader-work-what'))).toMatch(/^Not In/);
  });

  it('a Yes that comes after the dialog moved to another student deletes nothing', async () => {
    const overlay = openGrader(seed, CID, PIECE, ANA);
    const c = ask(overlay);
    $(overlay, '[data-grader="next"]').click();
    c.ok.onclick();
    await settle();
    expect(getStudentSubmission(CID, ANA, PIECE)).not.toBeNull();
    expect(getStudentSubmission(CID, BO, PIECE)).not.toBeNull();
  });

  it('deleteStudentWork does nothing signed in', async () => {
    seed();
    window.isDemoMode = () => false;
    expect(await deleteStudentWork(CID, ANA, PIECE)).toEqual({ result: 'not_available' });
  });
});

describe('Focus on Work on each way of scoring', () => {
  const QUIZ = U(32);
  const EXIT = U(33);
  function seedMore() {
    seed();
    saveAssessments(
      CID,
      getAssessments(CID).concat([
        { id: QUIZ, title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: [Q], date: '2026-10-21' },
        { id: EXIT, title: 'Exit Ticket', scoreMode: 'complete', maxPoints: 1, tagIds: [Q], date: '2026-10-22' },
      ]),
    );
    const work = getCourseSubmissions(CID);
    work.assessments.forEach(a => {
      if (a.id === QUIZ || a.id === EXIT) a.students_send = 'photos';
    });
    work.submissions.push(sub(ANA, [file('q1', 1, 'hq1')], { id: 'wq', assessment_id: QUIZ }));
    work.submissions.push(sub(ANA, [file('e1', 1, 'he1')], { id: 'we', assessment_id: EXIT }));
    saveDemoStudentWork(CID, work);
  }

  it('points: the score box sits in the narrow column beside the page', () => {
    const overlay = openGrader(seedMore, CID, QUIZ, ANA);
    $(overlay, '[data-grader="work-focus"]').click();
    expect($(overlay, '.grader-dialog').classList.contains('is-focus')).toBe(true);
    expect($(overlay, '.grader-panel-col .grdp-input')).not.toBeNull();
    expect($(overlay, '.grader-work-img')).not.toBeNull();
  });

  it('Complete or Incomplete: the two marks sit in the narrow column', () => {
    const overlay = openGrader(seedMore, CID, EXIT, ANA);
    $(overlay, '[data-grader="work-focus"]').click();
    const col = text($(overlay, '.grader-panel-col'));
    expect(col).toMatch(/Complete/);
    expect(col).toMatch(/Incomplete/);
  });
});

describe('the chips take the day where the class is', () => {
  // 5:30 pm in Vancouver on the due day is already the next day in UTC.
  it('work sent at 5:30 pm on the due day is Handed In that day, and not Late', () => {
    const overlay = openGrader(
      () => {
        seed();
        const work = getCourseSubmissions(CID);
        work.submissions.find(s => s.enrollment_id === ANA).sent_at = '2026-10-31T00:30:00Z';
        saveDemoStudentWork(CID, work);
      },
      CID,
      PIECE,
      ANA,
    );
    expect(courseDayOf(CID, '2026-10-31T00:30:00Z')).toBe('2026-10-30');
    expect(text($(overlay, '.grader-work-what'))).toBe('Handed In Oct 30');
    // The line behind the chip says the same day, for a student and for a group.
    const line = () => $(overlay, '.grader-work-what').getAttribute('title');
    expect(line()).toMatch(/^Submitted Oct 30, 5:30 pm · /);
    const work = getCourseSubmissions(CID);
    work.assessments[0].group_work = 'group';
    saveDemoStudentWork(CID, work);
    Object.assign(getAssessments(CID)[0], { collaboration: 'pair', pairs: [[ANA, DEE]] });
    saveAssessments(CID, getAssessments(CID));
    $(overlay, '[data-grader="next"]').click();
    $(overlay, '[data-grader="prev"]').click();
    expect(text($(overlay, '.grader-work-what'))).toBe('Sent by Ana A. Oct 30');
    expect(line()).toMatch(/^Sent by Ana A. for the group, Oct 30 · /);
    expect($(overlay, '.grader-chip.is-late')).toBeNull();
  });
});
