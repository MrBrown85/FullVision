/**
 * Sending work from the student's page (S5-F2 and S5-F3; s/send.ts): Send
 * My Work, Check and Send, Sending Late, Closed, Sent, Not Sent Yet, One
 * Page Didn't Send, the blurry check, Unsend and Replace.
 *
 * Demo Mode only (#demo-card-send: the sample with Send Work on). The page
 * runs as a browser loads it (tests/helpers/student-page-context.js). The
 * shrinking is a stand-in for shared/photo-shrink.ts's prepare, and the
 * clock is the page's own, moved by the test: nothing waits on real time.
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';

const words = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
const cards = page => [...page.root().querySelectorAll('.sp-deck .sp-piece')];
const card = (page, title) => cards(page).find(c => c.querySelector('.sp-piece-title').textContent === title);
const has = (page, sel) => !!page.root().querySelector(sel);
const text = (page, sel) => words(page.root().querySelector(sel));
// With Word files, PowerPoint, Excel, Keynote and Numbers files, handed in as they are (2026121901).
const OFFICE =
  ',.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation,.ppt,application/vnd.ms-powerpoint,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xls,application/vnd.ms-excel,.key,application/vnd.apple.keynote,.numbers,application/vnd.apple.numbers';
const WORD_ACCEPT =
  ',.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc,application/msword,.pages';

// A stand-in for PhotoShrink.prepare: one JPEG page a file, or what the file says.
function fakePrepare(calls) {
  return (file, opts) => {
    calls.push({ file, opts });
    if (file.refuse) {
      return Promise.resolve({
        ok: false,
        reason: file.refuse,
        kind: file.kind,
        locked: file.locked,
        limit: file.limit,
      });
    }
    const n = file.pages || 1;
    return Promise.resolve({
      ok: true,
      kind: file.kind || 'jpeg',
      pages: Array.from({ length: n }, (_, i) => ({
        blob: { size: 1000 },
        thumb: { size: 100 },
        hash: 'h' + i,
        blurry: !!file.blurry,
      })),
    });
  };
}

async function demo(hash) {
  const page = openStudentPage();
  const calls = [];
  await page.start(hash || '#demo-card-send');
  page.T.setPrepare(fakePrepare(calls));
  await page.submit('form[data-form="card"]');
  page.type('#sp-ident', page.T.DEMO.number);
  await page.click('[data-act="card-yes"]');
  // The sample class has bulletins, so the page opens on Bulletins (B1g); these tests start on Assignments.
  await page.click('.sp-tabs-bottom [data-tab="assignments"]');
  return { page, calls };
}

const idOf = (page, title) => page.T.state().reply.assessments.find(a => a.title === title).id;
const viewPiece = (page, title) => page.T.viewOf(page.T.state()).work.find(p => p.title === title);
// To Do or Coming Up: the segment of Assignments a piece is on, or '' (it is on My Learning).
const segmentOf = (page, title) => StudentPageView.segmentOf(viewPiece(page, title), page.T.viewOf(page.T.state()));

// Hand In My Work on a piece, from the segment it is in.
async function openSend(page, title) {
  await page.click('[data-segment="' + segmentOf(page, title) + '"]');
  await page.click('.sp-piece[data-piece="' + idOf(page, title) + '"] [data-act="send-open"]');
}
// "Sent Nov 12, 3:41 p.m.": the day and the clock time work went in.
const SENT_AT = String.raw`Handed In \S+ \d+, \d{1,2}:\d\d [ap]\.m\.`;
// The Your Work row on My Learning for a piece.
const workRow = (page, title) => page.root().querySelector('.sp-ml-row[data-piece="' + idOf(page, title) + '"]');
// Work sent is on My Learning: its row there opens its card, where Unsend and Replace are.
async function openSent(page, title) {
  await page.click('[data-tab="learning"]');
  await page.click('.sp-ml-row[data-piece="' + idOf(page, title) + '"]');
  expect(page.T.state().card).toBe(idOf(page, title));
  expect(has(page, '.sp-ml-card-open .sp-piece[data-piece="' + idOf(page, title) + '"]')).toBe(true);
}
// Sign Out, then Sign Out again on the sheet that asks.
async function logOut(page) {
  await page.click('[data-act="settings-open"]');
  await page.click('.sp-set [data-act="logout-ask"]');
  // Sign Out? takes presses once it has been up a moment (a double tap is not a yes).
  page.advance(500);
  expect(text(page, '#sp-logout-title')).toBe('Sign Out?');
  await page.click('.sp-logout [data-act="card-done"]');
}
async function choose(page, files) {
  await page.T.sendFiles(files, -1);
  await page.settle();
}

describe('Send Work off (every class, and #demo-card-no-send): nothing about sending shows', () => {
  it('no Hand In My Work, no Closed, no Sent; the page is as it was', async () => {
    const { page } = await demo('#demo-card-no-send');
    expect(page.T.workOf(page.T.state())).toBeNull();
    expect(page.root().innerHTML).not.toMatch(/sp-send|Hand In My Work|Hand this one in on paper/);
    expect(text(page, '[data-segment="outstanding"]')).toBe('To Do 3');
    expect(text(page, '[data-segment="upcoming"]')).toBe('Coming Up 1');
    await page.click('[data-segment="upcoming"]');
    expect(page.root().innerHTML).not.toMatch(/sp-send|Hand In My Work|Hand this one in on paper/);
    // Nothing is waiting for feedback on My Learning.
    await page.click('[data-tab="learning"]');
    expect(page.root().innerHTML).not.toMatch(/waiting for feedback|sp-send/);
    expect(page.calls).toEqual([]);
  });

  it('a `work` reply with send_work false, or of the wrong shape, draws nothing about sending', () => {
    const reply = {
      student: {},
      course: {},
      assessments: [{ id: 'a1', title: 'One', date: '2026-11-01', due_date: '2026-11-09' }],
    };
    const off = StudentView.build(reply, 'c', null, {
      send_work: false,
      assessments: [{ id: 'a1', students_send: 'photos', open: true }],
    });
    expect(off.work[0].send).toBeNull();
    const odd = StudentView.build(reply, 'c', null, {
      send_work: true,
      assessments: [{ id: 'a1', students_send: 'video', open: 'yes', sent: 'no' }],
    });
    expect(odd.work[0].send).toBeNull();
    const sent = StudentView.build(reply, 'c', null, {
      send_work: true,
      assessments: [
        {
          id: 'a1',
          students_send: 'photos',
          open: true,
          sent: {
            sent_at: '2026-11-05T17:41:09Z',
            pages: '2',
            grading: 'yes',
            can_change: true,
            thumbs: ['javascript:x'],
          },
        },
      ],
    });
    expect(sent.work[0].kind).toBe('sent');
    expect(sent.work[0].send.sent).toMatchObject({ pages: 0, grading: false, canChange: true, thumbs: [] });
    expect(sent.counts).toMatchObject({ toDo: 0, sent: 1 });
    // Work sent stays on Assignments as its Handed In card, in its place, not counted (2026-12-04); and it is on My Learning.
    expect(StudentPageView.segmentOf(sent.work[0], sent)).toBe('outstanding');
    expect(StudentPageView.counts(sent)).toEqual({ outstanding: 0, upcoming: 0 });
    expect(StudentPageView.learningPieces(sent).map(p => p.id)).toEqual(['a1']);
  });
});

describe('a PDF becomes pages: the PDF reader is fetched only when a send opens', () => {
  it.each(['', '#demo', '#demo-card-send'])('a page with no send open (%s) fetches neither file', async hash => {
    const page = openStudentPage();
    await page.start(hash);
    expect(page.fetched.filter(src => /photo-(shrink|readers)|pdfjs/.test(src))).toEqual([]);
  });

  it('opening a send fetches photo-shrink.js and photo-readers.js, never pdf.js itself; prepare is given its openPdf', async () => {
    const page = openStudentPage();
    await page.start('#demo-card-send');
    await page.submit('form[data-form="card"]');
    page.type('#sp-ident', page.T.DEMO.number);
    await page.click('[data-act="card-yes"]');
    // The sample class has bulletins, so the page opens on Bulletins (B1g); these tests start on Assignments.
    await page.click('.sp-tabs-bottom [data-tab="assignments"]');
    await page.click('[data-segment="upcoming"]');
    await page.click('.sp-piece[data-piece="demo-fair"] [data-act="send-open"]');
    await page.settle();
    expect(page.fetched.filter(src => /photo-|pdfjs/.test(src)).sort()).toEqual([
      '../shared/photo-readers.ts',
      '../shared/photo-shrink.ts',
    ]);
    const calls = [];
    page.T.setPrepare(fakePrepare(calls));
    await choose(page, [{ name: 'two.pdf', kind: 'pdf', pages: 2 }]);
    expect(calls[0].opts.openPdf).toBe(page.run('PhotoReaders.openPdf'));
    expect(page.fetched.some(src => /pdfjs/.test(src))).toBe(false);
  });
});

describe('S5-F2: Hand In My Work, Check and Send, Sent, Sending Late, Closed', () => {
  it('the To Do and Coming Up cards: Hand In My Work while open; Closed and "Hand this one in on paper" once the last day has passed', async () => {
    const { page } = await demo();
    expect(cards(page).map(c => words(c.querySelector('.sp-piece-title')))).toEqual([
      'Immune System Quick Check',
      'Disease Research Poster',
      'Data Patterns Quick Check',
    ]);
    expect(words(card(page, 'Disease Research Poster').querySelector('[data-act="send-open"]'))).toBe(
      'Hand In My Work',
    );
    const quick = card(page, 'Immune System Quick Check');
    expect(quick.querySelector('[data-act="send-open"]')).toBeNull();
    // The Closed Assignment board: a "Closed Nov 13" pill, then a locked row; no due pill.
    expect(words(quick.querySelector('.sp-flag-closed'))).toMatch(/^Closed \S+ \d+$/);
    expect(words(quick.querySelector('.sp-lock-row.sp-send-closed-line'))).toBe('Hand this one in on paper');
    expect(quick.querySelector('.sp-band-due, .sp-band-later, .sp-band-waiting')).toBeNull();
    await page.click('[data-segment="upcoming"]');
    const fair = card(page, 'Science Fair Proposal');
    expect(words(fair.querySelector('[data-act="send-open"]'))).toBe('Hand In My Work');
  });

  it('Check and Send opens with the camera and the file chooser; a piece that takes files also takes PDFs and Word files', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    expect(page.T.state().screen).toBe('send');
    expect(text(page, '#sp-send-title')).toBe('Check and Hand In');
    expect(text(page, '.sp-send-piece')).toBe('Science Fair Proposal');
    const inputs = [...page.root().querySelectorAll('.sp-send-input')];
    expect(inputs.map(i => [words(i.parentNode), i.getAttribute('accept'), i.hasAttribute('capture')])).toEqual([
      ['Use the Camera', 'image/*', true],
      ['Choose a File', 'image/*,application/pdf' + WORD_ACCEPT + OFFICE, false],
    ]);
    expect(text(page, '.sp-send-hint')).toBe('Photos, PDFs, or Word, PowerPoint or Excel files.');
    expect(text(page, '.sp-send-note-label')).toBe('Note for Your Teacher');
    expect(page.root().querySelector('[data-act="send-go"]').hasAttribute('disabled')).toBe(true);
  });

  it('pages in order with Remove; Send names how many; the note goes with them; Sent says to whom and when', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg' }, { name: 'b.jpg' }]);
    expect([...page.root().querySelectorAll('.sp-send-page-x')].map(b => b.getAttribute('aria-label'))).toEqual([
      'Remove page 1',
      'Remove page 2',
    ]);
    expect(text(page, '[data-act="send-go"]')).toBe('Hand It In');
    await page.click('.sp-send-page-x');
    expect(text(page, '[data-act="send-go"]')).toBe('Hand It In');
    await choose(page, [{ name: 'c.jpg' }]);
    page.type('#sp-send-note', 'Page 2 has my answers.');
    await page.click('[data-act="send-go"]');
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(text(page, '.sp-send-when')).toMatch(/^\w+day, \S+ \d+ · \d{1,2}:\d\d (a\.m\.|p\.m\.)$/);
    const rec = Object.values(page.T.state().demoSent)[0];
    expect(rec.note).toBe('Page 2 has my answers.');
    expect(rec.pages).toHaveLength(2);
    expect(rec.late).toBe(false);
    await page.click('[data-act="send-done"]');
    expect(page.T.state().screen).toBe('assignments');
    // Sent work stays on Coming Up as its Handed In card, not counted (2026-12-04): Handed In and when, its unit and
    // title, and See or Change It; no handout, no Description, no Hand In My Work.
    expect(text(page, '[data-segment="upcoming"]')).toBe('Coming Up 0');
    expect(text(page, '[data-segment="outstanding"]')).toBe('To Do 3');
    const handed = card(page, 'Science Fair Proposal');
    expect(handed.classList.contains('sp-piece-handed')).toBe(true);
    expect(words(handed.querySelector('.sp-band-sent .sp-flag'))).toBe('Handed In');
    expect(words(handed.querySelector('.sp-band-when'))).toMatch(/^\S+ \d+, \d{1,2}:\d\d [ap]\.m\.$/);
    expect([...handed.querySelectorAll('button')].map(words)).toEqual(['See or Change It']);
    expect(handed.querySelector('.sp-car, .sp-piece-about, .sp-send-thumbs, [data-act="send-open"]')).toBeNull();
    expect(text(page, '.sp-page')).not.toMatch(/Nothing coming up yet\./);
    // See or Change It opens its card, on Assignments: Unsend and Replace are there.
    await page.click('.sp-piece[data-piece="demo-fair"] [data-act="open-piece"]');
    expect(page.T.state()).toMatchObject({ tab: 'assignments', card: 'demo-fair' });
    expect(text(page, '.sp-ml-card-open .sp-fb-back')).toBe('Assignments');
    expect([...card(page, 'Science Fair Proposal').querySelectorAll('.sp-send-change .sp-btn')].map(words)).toEqual([
      'Replace Photos',
      'Unsend',
    ]);
    await page.click('[data-act="card-close"]');
    expect(page.T.state()).toMatchObject({ tab: 'assignments', segment: 'upcoming', card: '' });
    expect(has(page, '.sp-piece-handed[data-piece="demo-fair"]')).toBe(true);
    // It is at the top of My Learning's Your Work, waiting for feedback.
    await page.click('[data-tab="learning"]');
    const row = workRow(page, 'Science Fair Proposal');
    expect(page.root().querySelector('.sp-ml-work .sp-ml-row')).toBe(row);
    expect(row.getAttribute('data-act')).toBe('open-piece');
    expect(words(row.querySelector('.sp-row-sub'))).toMatch(new RegExp('^' + SENT_AT + ' · waiting for feedback$'));
    expect(words(row.querySelector('.sp-level'))).toBe('Handed In');
    await openSent(page, 'Science Fair Proposal');
    expect(text(page, '.sp-ml-card-open .sp-fb-back')).toBe('My Learning');
    const sent = card(page, 'Science Fair Proposal');
    // "Handed In", and when at the right (2026-12-04; it was "Sent Nov 12, 3:41 p.m. · 2 photos"); the pages are under the title.
    expect(words(sent.querySelector('.sp-flag-sent'))).toBe('Handed In');
    expect(words(sent.querySelector('.sp-band-when'))).toMatch(/^\S+ \d+, \d{1,2}:\d\d [ap]\.m\.$/);
    expect(words(sent.querySelector('.sp-send-line'))).toBe(
      'Your teacher hasn’t started grading it. You can still change it.',
    );
    expect([...sent.querySelectorAll('.sp-send-change .sp-btn')].map(words)).toEqual(['Replace Photos', 'Unsend']);
    expect(page.calls).toEqual([]);
  });

  it('a piece past its due date: Sending Late shows only the due date, and the work is marked Late; work on a graded piece is locked at once', async () => {
    const { page } = await demo();
    await openSend(page, 'Disease Research Poster');
    expect(text(page, '.sp-send-late-panel .sp-send-due')).toMatch(/^Due \w{3}, \S+ \d+$/);
    expect(page.root().querySelector('.sp-send-late-panel').textContent).not.toMatch(/marked Late/);
    // It takes photos only, and writing, so a Word file too.
    expect([...page.root().querySelectorAll('.sp-send-input')].map(i => i.getAttribute('accept'))).toEqual([
      'image/*',
      'image/*' + WORD_ACCEPT + OFFICE,
    ]);
    expect(text(page, '.sp-send-hint')).toBe('Photos, or Word, PowerPoint or Excel files.');
    await choose(page, [{ name: 'a.jpg' }]);
    expect(text(page, '[data-act="send-go"]')).toBe('Hand It In Late');
    await page.click('[data-act="send-go"]');
    await page.settle();
    await page.click('[data-act="send-done"]');
    expect(text(page, '[data-segment="outstanding"]')).toBe('To Do 2');
    await openSent(page, 'Disease Research Poster');
    const poster = card(page, 'Disease Research Poster');
    expect(words(poster.querySelector('.sp-send-line'))).toBe('Your teacher is grading this');
    expect(poster.querySelector('.sp-send-change')).toBeNull();
    // Even a press made up by hand asks nothing: the work cannot be changed.
    const forged = page.root().ownerDocument.createElement('button');
    forged.setAttribute('data-act', 'send-unsend');
    forged.setAttribute('data-piece', idOf(page, 'Disease Research Poster'));
    page.root().appendChild(forged);
    forged.click();
    await page.settle();
    expect(has(page, '.sp-send-ask')).toBe(false);
    const row = page.T.rowView(page.T.viewOf(page.T.state()).work.find(p => p.title === 'Disease Research Poster'));
    expect(row.sub).toMatch(/^Handed In \S+ \d+ · Late · 1 photo$/);
  });

  it('what a file that cannot be used says, and 30 pages at most', async () => {
    const { page, calls } = await demo();
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'essay.docx', refuse: 'office' }]);
    expect(text(page, '.sp-send-msg')).toBe('Save it as a PDF first, then choose the PDF.');
    await choose(page, [{ name: 'notes.pdf', kind: 'pdf', refuse: 'no_decoder' }]);
    expect(text(page, '.sp-send-msg')).toBe('That PDF couldn’t be opened. Check your internet and try again.');
    await choose(page, [{ name: 'locked.pdf', kind: 'pdf', refuse: 'unreadable', locked: true }]);
    expect(text(page, '.sp-send-msg')).toBe('This PDF has a password. Save a copy without one, then choose it here.');
    await choose(page, [{ name: 'long.pdf', kind: 'pdf', refuse: 'too_many_pages', limit: 20 }]);
    expect(text(page, '.sp-send-msg')).toBe('A PDF can have 20 pages at most.');
    // A PDF is asked for 20 pages at most, even with 30 to fill (ruling 18).
    await choose(page, [{ name: 'big.pdf', kind: 'pdf', pages: 20 }]);
    expect(calls.at(-1).opts.maxPages).toBe(20);
    await choose(page, [{ name: 'more.pdf', kind: 'pdf', pages: 9 }]);
    expect(calls.at(-1).opts.maxPages).toBe(10);
    await choose(page, [{ name: 'two.pdf', kind: 'pdf', pages: 2 }]);
    // Only one more page fits: the PDF is asked for at most that many, and its two are refused.
    expect(calls.at(-1).opts.maxPages).toBe(1);
    expect(text(page, '.sp-send-msg')).toBe('You can send 30 pages at most.');
    expect(page.T.state().send.pages).toHaveLength(29);
    await choose(page, [{ name: 'last.jpg' }]);
    expect(page.T.state().send.pages).toHaveLength(30);
    expect(has(page, '.sp-send-add')).toBe(false);
    expect(text(page, '.sp-send-hint')).toBe('You can send 30 pages at most.');
  });

  it('files still being shrunk when the student goes Back, or is signed out: nothing is drawn or kept', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    let finish;
    page.T.setPrepare(() => new Promise(r => (finish = r)));
    const one = { ok: true, kind: 'jpeg', pages: [{ blob: {}, thumb: {}, hash: 'h', blurry: false }] };
    let going = page.T.sendFiles([{ name: 'a.jpg' }], -1);
    await page.settle();
    await page.click('[data-act="send-back"]');
    // Nothing is drawn for a send no longer on screen.
    page.run(
      'window.__paints = 0; var __p = StudentPage.paint; StudentPage.paint = function () { window.__paints += 1; return __p.apply(this, arguments); };',
    );
    finish(one);
    await going;
    await page.settle();
    expect(page.run('window.__paints')).toBe(0);
    expect(page.T.state().send).toBeNull();
    expect(page.T.state().screen).toBe('assignments');
    // Signed out (Log Out, another tab, an end a server gave: all move the page's turn on) while shrinking.
    await openSend(page, 'Science Fair Proposal');
    going = page.T.sendFiles([{ name: 'a.jpg' }], -1);
    await page.settle();
    page.run('StudentPage.newTurn()');
    finish(one);
    await page.settle();
    expect(page.T.state().send.pages).toEqual([]);
    expect(page.T.state().send.busy).toBe(true);
  });
});

describe('each photo shows as it is ready (speed, B3)', () => {
  it('three files: each one’s page is on screen once it is shrunk, Send waits for all, the note keeps its caret', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    const held = [];
    page.T.setPrepare(file => new Promise(r => held.push(() => r(file))));
    const one = n => ({ ok: true, kind: 'jpeg', pages: [{ blob: { n }, thumb: {}, hash: 'h' + n, blurry: false }] });
    const going = page.T.sendFiles([one(1), one(2), one(3)], -1);
    await page.settle();
    const shown = () => page.root().querySelectorAll('.sp-send-pages .sp-send-page').length;
    expect(shown()).toBe(0);
    expect(held).toHaveLength(1); // one file at a time, in order
    held[0]();
    await page.settle();
    // Page 1 is on screen while the other two are shrunk (it was drawn only once all three were).
    expect(shown()).toBe(1);
    expect(text(page, '.sp-send-msg[role="status"]')).toBe('Getting your photos ready…');
    expect(page.root().querySelector('[data-act="send-go"]').hasAttribute('disabled')).toBe(true);
    // The student writes the note meanwhile: the next page drawn leaves the focus in it (and, in a browser, the caret).
    // (linkedom keeps no focus: here the note is the box in use, and each focus() is counted.)
    page.run(
      'Object.defineProperty(document, "activeElement", { configurable: true, get: () => document.getElementById("sp-send-note") });' +
        'window.__focused = []; var __box = Object.getPrototypeOf(document.createElement("textarea"));' +
        'var __focus = __box.focus; __box.focus = function () { window.__focused.push(this.id); return __focus && __focus.apply(this, arguments); };',
    );
    page.type('#sp-send-note', 'Page 3 is the graph');
    held[1]();
    await page.settle();
    expect(shown()).toBe(2);
    expect(page.run('window.__focused.join()')).toBe('sp-send-note');
    expect(page.root().querySelector('#sp-send-note').value).toBe('Page 3 is the graph');
    held[2]();
    await going;
    await page.settle();
    expect(shown()).toBe(3);
    expect(page.T.state().send.pages.map(p => p.hash)).toEqual(['h1', 'h2', 'h3']);
    expect(page.root().querySelector('[data-act="send-go"]').hasAttribute('disabled')).toBe(false);
    expect(text(page, '[data-act="send-go"]')).toBe('Hand It In');
  });

  it('a Retake’s pages go in place of the page retaken, as each is ready', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg' }, { name: 'b.jpg' }, { name: 'c.jpg' }]);
    const before = page.T.state().send.pages.map(p => p.key);
    page.T.setPrepare(() =>
      Promise.resolve({ ok: true, kind: 'jpeg', pages: [{ blob: {}, thumb: {}, hash: 'new', blurry: false }] }),
    );
    await page.T.sendFiles([{}], 1);
    await page.settle();
    const keys = page.T.state().send.pages.map(p => p.key);
    expect(keys).toHaveLength(3);
    expect([keys[0], keys[2]]).toEqual([before[0], before[2]]);
    expect(page.T.state().send.pages[1].hash).toBe('new');
  });
});

describe('S5-F3: Not Sent Yet, One Page Didn’t Send, the blurry check, Unsend and Replace', () => {
  it('a blurry photo is shown first: Use It Anyway keeps it, Cancel takes it out', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg', blurry: true }]);
    expect(text(page, '#sp-send-blurry-title')).toBe('This photo looks blurry');
    expect(text(page, '.sp-send-panel .sp-send-line')).toBe(
      'Your teacher may not be able to read it. Hold the phone still, right above the page.',
    );
    expect(text(page, '.sp-send-head-page')).toBe('Page 1');
    const retake = page.root().querySelector('.sp-send-blurry-buttons .sp-send-input');
    expect([words(retake.parentNode), retake.hasAttribute('capture')]).toEqual(['Retake', true]);
    await page.click('[data-act="send-blur-keep"]');
    expect(text(page, '[data-act="send-go"]')).toBe('Hand It In');
    await choose(page, [{ name: 'b.jpg', blurry: true }]);
    await page.click('[data-act="send-blur-cancel"]');
    expect(page.T.state().send.pages).toHaveLength(1);
  });

  it('Retake puts the new photo in place of the blurry one', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg' }, { name: 'b.jpg', blurry: true }]);
    const key = page.T.state().send.blurryKey;
    const input = page.root().querySelector('.sp-send-blurry-buttons .sp-send-input');
    input.files = [{ name: 'b2.jpg' }];
    await page.T.sendChange(input);
    await page.settle();
    const pages = page.T.state().send.pages;
    expect(pages).toHaveLength(2);
    expect(pages[1].key).not.toBe(key);
    expect(page.T.state().send.step).toBe('check');
  });

  it('offline: Not Sent Yet, the photos kept on this phone; Try Again Now sends them', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg' }, { name: 'b.jpg' }]);
    page.ctx.navigator = { onLine: false };
    await page.click('[data-act="send-go"]');
    expect(text(page, '#sp-send-title')).toBe('Not Handed In Yet');
    expect(text(page, '.sp-send-line')).toBe(
      'Your 2 photos are saved on this phone. They’ll send when you’re back online.',
    );
    expect(page.T.state().demoSent).toEqual({});
    page.ctx.navigator = { onLine: true };
    await page.click('[data-act="send-again"]');
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Handed In');
  });

  it('one page didn’t send: Colin’s words with the clock time two hours from the start; nothing handed in until every page is up', async () => {
    const { page } = await demo();
    let now = new Date(2026, 10, 11, 9, 40).getTime();
    page.T.setClock(() => now);
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg' }, { name: 'b.jpg' }]);
    page.T.state().demoFail = n => n === 2;
    await page.click('[data-act="send-go"]');
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Page 2 Wasn’t Handed In');
    expect(text(page, '.sp-send-line')).toBe(
      'Page 1 is sent. Page 2 is still on this phone. Finish by 11:40, or you’ll need to send both pages again. Your teacher sees your work once every page is sent.',
    );
    expect(text(page, '[data-act="send-again"]')).toBe('Hand In Page 2 Again');
    expect(words(page.root().querySelector('.sp-send-col .sp-send-input').parentNode)).toBe('Retake Page 2');
    expect(text(page, '[data-act="send-drop"]')).toBe('Remove Page 2');
    expect(text(page, '.sp-send-hint')).toBe('If it keeps failing, show your teacher this screen.');
    // Ruling 17: the teacher never gets a submission with a page missing.
    expect(page.T.state().demoSent).toEqual({});
    // An hour later it still goes, and the clock time does not move.
    page.T.state().demoFail = null;
    now += 60 * 60 * 1000;
    await page.click('[data-act="send-again"]');
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(Object.values(page.T.state().demoSent)[0].pages).toHaveLength(2);
  });

  it('after two hours the send is stopped: Colin’s words, and Hand It In Again starts over', async () => {
    const { page } = await demo();
    let now = new Date(2026, 10, 11, 9, 40).getTime();
    page.T.setClock(() => now);
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg' }, { name: 'b.jpg' }]);
    page.T.state().demoFail = n => n === 2;
    await page.click('[data-act="send-go"]');
    await page.settle();
    page.T.state().demoFail = null;
    now += page.T.HOLD_MS + 1;
    await page.click('[data-act="send-again"]');
    expect(text(page, '.sp-send-line')).toBe(
      'This send took too long and was stopped. Your photos are still on this phone. Send them again.',
    );
    expect(page.T.state().demoSent).toEqual({});
    await page.click('[data-act="send-restart"]');
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Handed In');
  });

  it('Remove the Page hands in the pages that are up', async () => {
    const { page } = await demo();
    await openSend(page, 'Science Fair Proposal');
    await choose(page, [{ name: 'a.jpg' }, { name: 'b.jpg' }]);
    page.T.state().demoFail = n => n === 2;
    await page.click('[data-act="send-go"]');
    await page.settle();
    await page.click('[data-act="send-drop"]');
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(Object.values(page.T.state().demoSent)[0].pages).toHaveLength(1);
  });

  async function sentFair() {
    const d = await demo();
    await openSend(d.page, 'Science Fair Proposal');
    await choose(d.page, [{ name: 'a.jpg' }, { name: 'b.jpg' }]);
    await d.page.click('[data-act="send-go"]');
    await d.page.settle();
    await d.page.click('[data-act="send-done"]');
    await openSent(d.page, 'Science Fair Proposal');
    return d;
  }

  it('Unsend: Colin’s words; Keep It Sent changes nothing; Unsend puts the piece back on its card in Coming Up', async () => {
    const { page } = await sentFair();
    await page.click('[data-act="send-unsend"]');
    expect(text(page, '#sp-send-ask-title')).toBe('Unsend Your Work?');
    expect(text(page, '#sp-send-ask-body')).toBe(
      'Your 2 photos are deleted and Science Fair Proposal goes back to your Assignments. Deleted photos can’t come back. After grading starts, ask your teacher instead.',
    );
    expect([...page.root().querySelectorAll('.sp-send-ask .sp-btn')].map(words)).toEqual([
      'Unsend',
      'Keep It Handed In',
    ]);
    await page.click('.sp-send-ask [data-act="send-ask-no"]');
    expect(has(page, '.sp-send-ask')).toBe(false);
    // Still sent, its card still open on My Learning.
    expect(Object.keys(page.T.state().demoSent)).toHaveLength(1);
    expect(has(page, '.sp-ml-card-open [data-act="send-unsend"]')).toBe(true);
    await page.click('[data-act="send-unsend"]');
    await page.click('[data-act="send-ask-yes"]');
    expect(page.T.state().demoSent).toEqual({});
    // The page goes to its card on Assignments, in Coming Up (it is due in four days).
    expect(page.T.state()).toMatchObject({ tab: 'assignments', segment: 'upcoming', pick: 'demo-fair', card: '' });
    expect(text(page, '[data-segment="upcoming"]')).toBe('Coming Up 1');
    expect(text(page, '[data-segment="outstanding"]')).toBe('To Do 3');
    expect(words(card(page, 'Science Fair Proposal').querySelector('[data-act="send-open"]'))).toBe('Hand In My Work');
    // And it is off My Learning.
    await page.click('[data-tab="learning"]');
    expect(workRow(page, 'Science Fair Proposal')).toBeNull();
  });

  it('Unsend when the teacher added a page: Colin’s words; that page stays and the work stays in, as the teacher’s', async () => {
    const { page } = await sentFair();
    Object.values(page.T.state().demoSent)[0].teacherPages = 1;
    await page.click('[data-act="send-unsend"]');
    expect(text(page, '#sp-send-ask-body')).toBe(
      'Your 2 photos are deleted. The page your teacher added stays. Deleted photos can’t come back.',
    );
    await page.click('[data-act="send-ask-yes"]');
    // Still handed in, so the page stays on its card on My Learning, with nothing left to change.
    expect(page.T.state()).toMatchObject({ tab: 'learning', card: 'demo-fair' });
    expect(has(page, '.sp-ml-card-open .sp-piece[data-piece="demo-fair"]')).toBe(true);
    expect(card(page, 'Science Fair Proposal').querySelector('.sp-send-change')).toBeNull();
    expect(page.T.viewOf(page.T.state()).work.find(p => p.id === 'demo-fair').kind).toBe('sent');
  });

  it('Replace: Colin’s words, with the past-due sentence after the due date; the new pages take the old ones’ place', async () => {
    const { page } = await sentFair();
    await page.click('[data-act="send-replace"]');
    expect(text(page, '#sp-send-ask-title')).toBe('Replace Your Photos?');
    expect(text(page, '#sp-send-ask-body')).toBe(
      'Your 2 photos are deleted when the new ones are sent. Deleted photos can’t come back.',
    );
    expect([...page.root().querySelectorAll('.sp-send-ask .sp-btn')].map(words)).toEqual(['Replace Photos', 'Cancel']);
    // Past the due date (the clock moved on a week).
    const later = Date.now() + 7 * 24 * 60 * 60 * 1000;
    page.T.setClock(() => later);
    await page.click('[data-act="send-ask-no"]');
    await page.click('[data-act="send-replace"]');
    expect(text(page, '#sp-send-ask-body')).toBe(
      'Your 2 photos are deleted when the new ones are sent. Deleted photos can’t come back. It’s past the due date, so your new photos are marked Late.',
    );
    await page.click('[data-act="send-ask-yes"]');
    expect(page.T.state().screen).toBe('send');
    await choose(page, [{ name: 'new.jpg' }]);
    expect(text(page, '[data-act="send-go"]')).toBe('Hand It In Late');
    await page.click('[data-act="send-go"]');
    await page.settle();
    const rec = Object.values(page.T.state().demoSent)[0];
    expect(rec.pages).toHaveLength(1);
    expect(rec.late).toBe(true);
    // Back to Assignments: the card it was replaced from, on My Learning, with the one new photo.
    await page.click('[data-act="send-done"]');
    expect(has(page, '.sp-ml-card-open .sp-piece[data-piece="demo-fair"]')).toBe(true);
    expect(page.T.rowView(page.T.viewOf(page.T.state()).work.find(p => p.id === 'demo-fair')).sub).toMatch(
      /· Late · 1 photo$/,
    );
  });

  it('no Unsend or Replace once grading has started, even from a card drawn before', async () => {
    const { page } = await sentFair();
    await page.click('[data-act="send-unsend"]');
    Object.values(page.T.state().demoSent)[0].grading = true;
    await page.click('[data-act="send-ask-yes"]');
    expect(Object.keys(page.T.state().demoSent)).toHaveLength(1);
    expect(words(card(page, 'Science Fair Proposal').querySelector('.sp-send-line'))).toBe(
      'Your teacher is grading this',
    );
  });

  it('Sign Out forgets what the sample sent and lets go of its photos', async () => {
    const { page } = await sentFair();
    await logOut(page);
    expect(page.T.state().demoSent).toEqual({});
    expect(page.T.madeUrls()).toEqual([]);
    expect(page.calls).toEqual([]);
  });
});
