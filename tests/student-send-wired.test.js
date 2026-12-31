/**
 * Sending work from a real card (S5-W1; s/send.ts): `work` beside `page`,
 * then send-start or replace, each page and thumbnail put to its upload
 * link, send-finish, unsend and file-links.
 *
 * The page runs as a browser loads it (tests/helpers/student-page-context.js)
 * against the function's real handler and send routes
 * (supabase/functions/student-submit/handler.ts, send-routes.ts) over a
 * stand-in database and bucket (tests/helpers/fake-student-submit.js with
 * tests/helpers/fake-send-world.js). An upload is checked by the bucket's
 * own rules and every page is read and checked by the route before it is
 * handed in, so the pages here are real JPEGs. The shrinking is a stand-in
 * for PhotoShrink.prepare; the device's store is a stand-in for IndexedDB
 * with the same shape as shared/photo-queue.ts's.
 */
import { describe, expect, it } from 'vitest';
import { openStudentPage } from './helpers/student-page-context.js';
import { CECE, WORK, fakeStudentSubmit, sampleCard } from './helpers/fake-student-submit.js';
import { PAGE_JPEG, THUMB_JPEG } from './helpers/fake-send-world.js';

const TODAY = new Date().toLocaleDateString('en-CA');
const KEY = 'fv-s-session';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HOLD = 2 * 60 * 60 * 1000;

const words = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
const text = (page, sel) => words(page.root().querySelector(sel));
const routes = page => page.calls.map(c => c.body.route);
// Check and Send asks, as it opens, whether the piece takes a recording (`rec-list` again) and how its group stands
// (`team`, once per piece; recordings and Work Together on by default since Dec 1 2026). Like the writing draft,
// those run beside the page's own chain, so they are held apart from its order and counted on their own.
const apart = list => list.filter((r, i) => r !== 'team' && !(r === 'rec-list' && list.indexOf('rec-list') !== i));
const bodyOf = (page, route) => page.calls.filter(c => c.body.route === route).map(c => c.body);
const puts = page => page.storageCalls.filter(c => c.method === 'PUT');
const piece = id => '.sp-piece[data-piece="' + id + '"]';
const row = id => '.sp-ml-row[data-piece="' + id + '"]';

/* Work sent and waiting is on My Learning, at the top of Your Work: its row
   opens its card there, with Replace Photos and Unsend. */
async function openSent(page, id) {
  await page.click('.sp-tabs-bottom [data-tab="learning"]');
  await page.click(row(id));
  expect(page.root().querySelector('.sp-ml-card-open ' + piece(id))).toBeTruthy();
}

// Sign Out, then Sign Out again on the sheet that asks.
async function logOut(page) {
  await page.click('[data-act="settings-open"]');
  await page.click('.sp-set [data-act="logout-ask"]');
  // Sign Out? takes presses once it has been up a moment (a double tap is not a yes).
  page.advance(500);
  await page.click('.sp-logout [data-act="card-done"]');
}

// shared/photo-queue.ts's store, kept in memory: the same five calls, the same shapes.
function memoryStore() {
  const rows = new Map();
  return {
    rows,
    list: async () => [...rows.values()].map(r => JSON.parse(JSON.stringify(r.meta))),
    putAll: async items =>
      items.forEach(i => rows.set(i.meta.id, { meta: { ...i.meta }, photo: i.photo, thumb: i.thumb })),
    update: async (id, patch) => {
      if (rows.has(id)) Object.assign(rows.get(id).meta, patch);
    },
    blobs: async id => (rows.has(id) ? { photo: rows.get(id).photo, thumb: rows.get(id).thumb } : null),
    remove: async ids => ids.forEach(id => rows.delete(id)),
    clear: async () => rows.clear(),
  };
}

// PhotoShrink.prepare's answer: one real JPEG page and its thumbnail for each file.
const page1 = () => ({
  blob: { size: PAGE_JPEG.length, bytes: PAGE_JPEG },
  thumb: { size: THUMB_JPEG.length, bytes: THUMB_JPEG },
  hash: 'h',
  width: 900,
  height: 1200,
});
const prepare = () => Promise.resolve({ ok: true, kind: 'jpeg', pages: [page1()] });

/* One school device, its function, the bucket behind it, and the device's
   store for waiting pages. `dev.answer(body)` can stand in for the
   function on one request; `dev.upload(url, n)` for the bucket on the n-th
   upload (a status, or 'network'). */
function school(more) {
  const fn = fakeStudentSubmit({
    cards: [sampleCard(TODAY)],
    sendWork: {
      [WORK.fair]: { students_send: 'photos_files', open: true },
      [WORK.poster]: { students_send: 'photos', open: true },
    },
    ...more,
  });
  const dev = { fn, store: {}, kept: memoryStore(), answer: null, upload: null, clock: null };
  let n = 0;
  dev.open = async (hash, more) => {
    const page = openStudentPage({ store: dev.store, objectUrls: true, ...more });
    page.server = body => (dev.answer && dev.answer(body)) || fn.handle(body);
    page.storage = async (url, init) => {
      if (init.method === 'PUT') {
        n += 1;
        const said = dev.upload && dev.upload(url, n);
        if (said === 'network') throw new TypeError('Failed to fetch');
        return { status: said || fn.world.phoneUpload(url, init.body.bytes, init.headers['Content-Type']) };
      }
      const got = fn.world.phoneDownload(url);
      return { status: got.status, blob: got.bytes && { size: got.bytes.length } };
    };
    page.T.setSendStore(dev.kept);
    page.T.setPrepare(prepare);
    if (dev.clock) page.T.setClock(dev.clock);
    await page.start(hash);
    return page;
  };
  return dev;
}

async function signIn(dev, more) {
  const page = await dev.open('#P3R8-WDK4', more);
  page.type('#sp-ident', '0123456');
  await page.click('[data-act="card-yes"]');
  return page;
}

// Hand In My Work on Science Fair Proposal (due in four days: Coming Up), with `n` pages chosen.
async function sendFair(page, n, note) {
  if (page.T.state().screen === 'assignments') await page.click('[data-segment="upcoming"]');
  await page.click(piece(WORK.fair) + ' [data-act="send-open"]');
  await page.T.sendFiles(
    Array.from({ length: n }, () => ({})),
    -1,
  );
  await page.settle();
  if (note) page.type('#sp-send-note', note);
  await page.click('[data-act="send-go"]');
}

describe('a class with Send Work off: nothing about sending, and the page as it was drawn', () => {
  it.each([
    ['Send Work off', null],
    ['the function from before these routes', { ok: false, error: 'bad_request' }],
    ['a server error', { ok: false, error: 'server' }],
  ])('%s: `work` is asked once, after `page`, and the page is not drawn again', async (why, said) => {
    const fn = fakeStudentSubmit({ cards: [sampleCard(TODAY)] });
    let open;
    const held = new Promise(r => (open = r));
    const page = openStudentPage({ objectUrls: true });
    page.server = body => (body.route === 'work' ? held.then(() => said || fn.handle(body)) : fn.handle(body));
    await page.start('#P3R8-WDK4');
    page.type('#sp-ident', '0123456');
    page.tap('[data-act="card-yes"]');
    for (let i = 0; i < 50 && !routes(page).includes('work'); i++) await page.tick();
    for (let i = 0; i < 5; i++) await page.tick();
    expect(routes(page)).toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    const drawn = page.root().innerHTML;
    expect(drawn).toContain('sp-page-title');
    open();
    await page.settle();
    // Byte for byte what was drawn before `work` answered.
    expect(page.root().innerHTML).toBe(drawn);
    expect(drawn).not.toMatch(/sp-send|Hand In Work|Hand In on Paper/);
    expect(routes(page)).toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    expect(page.fetched).toEqual(['../shared/constants.ts', '../shared/student-grades.ts']);
    expect(page.storageCalls).toEqual([]);
  });
});

describe('a real send: start, each file to its link, finish', () => {
  it('two pages go up and are handed in; the Sent card shows them from blob: addresses', async () => {
    const dev = school();
    const page = await signIn(dev);
    const token = JSON.parse(dev.store[KEY]).t;
    expect(routes(page)).toEqual([
      'card',
      'verify',
      'page',
      'bulletins',
      'quiz-list',
      'rec-list',
      'work',
      'forms',
      'feedback',
      'group-work',
    ]);
    // To Do: the poster, past its due date, takes work; the quick check takes none and says nothing of sending.
    expect(page.root().querySelector(piece(WORK.poster) + ' [data-act="send-open"]')).toBeTruthy();
    expect(page.root().querySelector(piece(WORK.quick))).toBeTruthy();
    expect(page.root().querySelector(piece(WORK.quick) + ' .sp-send-closed')).toBeNull();
    expect(page.root().querySelector(piece(WORK.quick) + ' [data-act="send-open"]')).toBeNull();
    // Science Fair Proposal is due in four days: it is on Coming Up, not To Do.
    expect(page.root().querySelector(piece(WORK.fair))).toBeNull();
    expect(text(page, '[data-segment="upcoming"]')).toBe('Coming Up 1');

    await sendFair(page, 2, 'Page 2 has my answers.');
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    const [start] = bodyOf(page, 'send-start');
    expect(start).toEqual({
      route: 'send-start',
      assessment_id: WORK.fair,
      request_id: expect.stringMatching(UUID),
      // Each page says where it came from (2026120205): these are photos.
      pages: [
        { width: 900, height: 1200, bytes: PAGE_JPEG.length, thumb_bytes: THUMB_JPEG.length, from: 'photo' },
        { width: 900, height: 1200, bytes: PAGE_JPEG.length, thumb_bytes: THUMB_JPEG.length, from: 'photo' },
      ],
      note: 'Page 2 has my answers.',
      followed_plan: null,
      session: token,
      enrollment_id: CECE,
    });
    // Each page, then its thumbnail, PUT to its own link with its type and nothing else.
    expect(puts(page).map(c => [new URL(c.url).pathname.replace(/[0-9a-f-]{36}/g, 'id'), c.headers])).toEqual([
      ['/storage/v1/object/upload/sign/student-photos/id/id/id/id/id.jpg', { 'Content-Type': 'image/jpeg' }],
      ['/storage/v1/object/upload/sign/student-photos/id/id/id/id/id-thumb.jpg', { 'Content-Type': 'image/jpeg' }],
      ['/storage/v1/object/upload/sign/student-photos/id/id/id/id/id.jpg', { 'Content-Type': 'image/jpeg' }],
      ['/storage/v1/object/upload/sign/student-photos/id/id/id/id/id-thumb.jpg', { 'Content-Type': 'image/jpeg' }],
    ]);
    const sub = [...dev.fn.world.subs.values()][0];
    expect(bodyOf(page, 'send-finish')).toEqual([
      {
        route: 'send-finish',
        submission_id: sub.id,
        files: sub.files.map(f => f.id),
        session: token,
        enrollment_id: CECE,
      },
    ]);
    expect(sub).toMatchObject({ state: 'sent', note: 'Page 2 has my answers.', assessment: WORK.fair });
    // Nothing waits on the device once the server has it.
    expect(dev.kept.rows.size).toBe(0);

    await page.click('[data-act="send-done"]');
    // Check and Send asks for the piece's writing draft as it opens (Write It Here's card), once, before the send.
    expect(routes(page).filter(r => r === 'writing')).toHaveLength(1);
    expect(routes(page).indexOf('writing')).toBeLessThan(routes(page).indexOf('send-start'));
    expect(routes(page).filter(r => r === 'rec-list')).toHaveLength(2);
    expect(routes(page).filter(r => r === 'team')).toHaveLength(3);
    expect(apart(routes(page).filter(r => r !== 'writing'))).toEqual([
      'card',
      'verify',
      'page',
      'bulletins',
      'quiz-list',
      'rec-list',
      'work',
      'forms',
      'feedback',
      'group-work',
      'send-start',
      'send-finish',
      'work',
      'file-links',
    ]);
    /* Sent work stays on Coming Up as its Handed In card, not counted (2026-12-04), with none of its pages in it, and
       the piece is a Sent row at the top of My Learning. */
    expect(text(page, '[data-segment="upcoming"]')).toBe('Coming Up 0');
    expect(page.root().querySelector(piece(WORK.fair)).classList.contains('sp-piece-handed')).toBe(true);
    expect(page.root().querySelector(piece(WORK.fair) + ' .sp-send-thumb')).toBeNull();
    await page.click('.sp-tabs-bottom [data-tab="learning"]');
    const first = page.root().querySelector('.sp-ml-work .sp-ml-row');
    expect(first.getAttribute('data-piece')).toBe(WORK.fair);
    expect(first.getAttribute('data-act')).toBe('open-piece');
    expect(words(first.querySelector('.sp-row-sub'))).toMatch(
      /^Handed In \S+ \d+, \d{1,2}:\d\d [ap]\.m\. · Waiting for Feedback$/,
    );
    expect(words(first.querySelector('.sp-level'))).toBe('Handed In');
    await openSent(page, WORK.fair);
    const thumbs = [...page.root().querySelectorAll(piece(WORK.fair) + ' .sp-send-thumb')];
    expect(thumbs.map(img => img.getAttribute('src'))).toEqual([
      expect.stringMatching(/^blob:/),
      expect.stringMatching(/^blob:/),
    ]);
    expect(text(page, piece(WORK.fair) + ' .sp-send-line')).toBe(
      'Grading has not started. You can still change this work.',
    );
    // The thumbnails came from their 60-second links (Batch E, E8), with nothing of the session.
    const gets = page.storageCalls.filter(c => c.method === 'GET');
    expect(gets).toHaveLength(2);
    gets.forEach(g => expect(g.url).toMatch(/\/object\/sign\/student-photos\/.+-thumb\.jpg\?token=dl&s=60$/));
    // No token, id or name in any address the page asked, or in anything the function logged.
    [...page.calls, ...page.storageCalls].forEach(c => expect(c.url).not.toContain(token));
    page.calls.forEach(c =>
      expect(c.url).toBe('https://x.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1'),
    );
    const logged = JSON.stringify(dev.fn.logs);
    [token, CECE, WORK.fair, sub.id, 'Cece', 'Page 2 has my answers.'].forEach(s => expect(logged).not.toContain(s));
  });

  it('uploads three pages at a time, each thumbnail beside its photo; the finish names the pages in order (speed, B2)', async () => {
    const dev = school();
    const page = await signIn(dev);
    const bucket = page.storage;
    let up = 0;
    let most = 0;
    page.storage = async (url, init) => {
      if (init.method !== 'PUT') return bucket(url, init);
      most = Math.max(most, ++up);
      await new Promise(r => setTimeout(r, 0));
      up -= 1;
      return bucket(url, init);
    };
    await sendFair(page, 7);
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    // Three pages' photos and thumbnails in flight at once (was one file at a time); every file once.
    expect(most).toBe(6);
    expect(puts(page)).toHaveLength(14);
    const start = bodyOf(page, 'send-start')[0];
    expect(start.pages).toHaveLength(7);
    const sub = [...dev.fn.world.subs.values()][0];
    expect(sub.state).toBe('sent');
    expect(bodyOf(page, 'send-finish')[0].files).toEqual(sub.files.map(f => f.id));
    expect(dev.kept.rows.size).toBe(0);
  });

  it('One Page Didn’t Send: Hand In Page 2 Again asks the same send for fresh links and sends only that page', async () => {
    const dev = school();
    const page = await signIn(dev);
    dev.upload = (url, n) => (n === 3 ? 403 : null); // page 2's photo
    await sendFair(page, 2);
    expect(text(page, '#sp-send-title')).toBe('Page 2 Not Handed In');
    expect(text(page, '.sp-send-line')).toMatch(
      /^Page 1 is sent\. Page 2 is still on this phone\. Finish by \d+:\d\d, or hand in both pages again\./,
    );
    expect(routes(page)).not.toContain('send-finish');
    expect(dev.kept.rows.size).toBe(2);

    await page.click('[data-act="send-again"]');
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    const starts = bodyOf(page, 'send-start');
    expect(starts).toHaveLength(2);
    expect(starts[1].request_id).toBe(starts[0].request_id);
    // Page 1 and both thumbnails were up (each thumbnail goes beside its photo): only page 2's photo went again.
    expect(puts(page)).toHaveLength(5);
    expect([...dev.fn.world.subs.values()].map(s => [s.state, s.files.length])).toEqual([['sent', 2]]);
  });

  it.each([
    [
      'send-start',
      { ok: false, error: 'work_closed', closed_on: '2026-11-13' },
      'This assignment closed Nov 13. Hand it in on paper.',
      0,
    ],
    ['send-start', { ok: false, error: 'grading_started' }, 'Grading has started. Ask your teacher.', 0],
    [
      'send-start',
      { ok: false, error: 'too_many', retry_after_s: 600 },
      'Hourly limit reached. Try again in 10 minutes.',
      1,
    ],
    [
      'send-finish',
      { ok: false, error: 'too_many_pages', room: 1 },
      'Only 1 page fits with the pages your teacher added. Remove some, then hand in again.',
      1,
    ],
    [
      'send-finish',
      { ok: false, error: 'bad_file', files: [] },
      'One of the pages could not be sent. Check the pages, then hand in again.',
      1,
    ],
    // The piece hidden or the student withdrawn: sending again won't help.
    ['send-start', { ok: false, error: 'not_found' }, 'This assignment cannot accept work now. Ask your teacher.', 1],
    ['send-finish', { ok: false, error: 'not_found' }, 'This assignment cannot accept work now. Ask your teacher.', 1],
    // An answer the page doesn't understand, from a connection that works: not Not Sent Yet.
    [
      'send-start',
      { ok: false, error: 'bad_request' },
      'The work was not handed in. Try again later, or ask your teacher.',
      1,
    ],
  ])('%s answers %j: the check screen says so', async (route, said, line, kept) => {
    const dev = school();
    const page = await signIn(dev);
    dev.answer = body => (body.route === route ? said : null);
    await sendFair(page, 1);
    expect(text(page, '#sp-send-title')).toBe('Check and Hand In');
    expect(text(page, '.sp-send-msg[role="alert"]')).toBe(line);
    // A refusal that a retry won't change lets the device's copy go; the photos stay on screen.
    expect(dev.kept.rows.size).toBe(kept);
    expect(page.root().querySelectorAll('.sp-send-page')).toHaveLength(1);
  });

  it('expired at the finish, or no answer at the start: Not Sent, Not Handed In', async () => {
    const dev = school();
    const page = await signIn(dev);
    dev.answer = body => (body.route === 'send-finish' ? { ok: false, error: 'expired' } : null);
    await sendFair(page, 1);
    expect(text(page, '#sp-send-title')).toBe('Not Handed In');
    expect(text(page, '.sp-send-line')).toBe(
      'This send took too long and was stopped. Your photos are still on this phone. Send them again.',
    );
    dev.answer = body => (body.route === 'send-start' ? { ok: false, error: 'network' } : null);
    await page.click('[data-act="send-restart"]');
    expect(text(page, '#sp-send-title')).toBe('Not Handed In Yet');
    const starts = bodyOf(page, 'send-start');
    expect(starts[1].request_id).not.toBe(starts[0].request_id);
  });

  it.each([
    ['too_many', { ok: false, error: 'too_many', retry_after_s: 60 }],
    ['card_locked', { ok: false, error: 'card_locked' }],
    ['too_many_pages', { ok: false, error: 'too_many_pages', room: 5 }],
  ])('a page added after %s is kept on the device with the others', async (why, said) => {
    const dev = school();
    const page = await signIn(dev);
    dev.answer = body => (body.route === 'send-start' ? said : null);
    await sendFair(page, 1);
    expect(text(page, '#sp-send-title')).toBe('Check and Hand In');
    expect(dev.kept.rows.size).toBe(1);
    await page.T.sendFiles([{}], -1);
    await page.settle();
    page.type('#sp-send-note', 'Two pages now.');
    dev.answer = body => (body.route === 'send-start' ? { ok: false, error: 'network' } : null);
    await page.click('[data-act="send-go"]');
    expect(text(page, '#sp-send-title')).toBe('Not Handed In Yet');
    expect(dev.kept.rows.size).toBe(2);
    expect([...dev.kept.rows.values()].map(r => r.meta.note)).toEqual(['Two pages now.', 'Two pages now.']);
  });

  it('a send names its student: nothing is asked while someone else is signed in', async () => {
    const dev = school();
    const page = await signIn(dev);
    const before = page.calls.length;
    const said = await page.run('StudentPage.askClass("send-start", { assessment_id: "x" }, "someone-else")');
    expect(said).toEqual({ ok: false, error: 'other_student' });
    expect(page.calls.length).toBe(before);
  });

  it('a session that ended while sending: the card’s first screen, signed out', async () => {
    const dev = school();
    const page = await signIn(dev);
    dev.answer = body => (body.route === 'send-start' ? { ok: false, error: 'signed_out' } : null);
    await sendFair(page, 1);
    expect(text(page, '.sp-msg')).toBe('You are signed out. Scan or type your card to open your page again.');
  });
});

describe('a send survives a reload, within its two hours', () => {
  it('no answer at Send: the pages wait on the device, and the page opened again finishes the same send', async () => {
    const dev = school();
    const first = await signIn(dev);
    dev.answer = body => (body.route === 'send-start' ? { ok: false, error: 'network' } : null);
    await sendFair(first, 2, 'For Thursday.');
    expect(text(first, '#sp-send-title')).toBe('Not Handed In Yet');
    expect(text(first, '.sp-send-line')).toBe(
      'Your 2 photos are saved on this phone. They’ll send when you’re back online.',
    );
    const kept = [...dev.kept.rows.values()].map(r => r.meta);
    expect(kept.map(r => [r.enrollment, r.piece, r.order])).toEqual([
      [CECE, WORK.fair, 0],
      [CECE, WORK.fair, 1],
    ]);
    // What the device keeps: ids, the note and the page sizes. No token, no name, no link.
    const token = JSON.parse(dev.store[KEY]).t;
    expect(JSON.stringify(kept)).not.toMatch(new RegExp(token + '|Cece|https?:'));
    const request = bodyOf(first, 'send-start')[0].request_id;

    dev.answer = null;
    const again = await dev.open('');
    // The send carries on beside `feedback`; the group's counts are asked once `feedback` has answered.
    // Those are two chains running at once, so `group-work` may land anywhere after `feedback`: each
    // chain's own order is held, never how the two interleave (it flipped in CI, Nov 25 2026).
    const seen = routes(again);
    expect(apart(seen.filter(r => r !== 'group-work' && r !== 'writing'))).toEqual([
      'page',
      'bulletins',
      'quiz-list',
      'rec-list',
      'work',
      'forms',
      'feedback',
      'send-start',
      'send-finish',
      'work',
      'file-links',
    ]);
    expect(seen.filter(r => r === 'group-work')).toHaveLength(1);
    expect(seen.indexOf('group-work')).toBeGreaterThan(seen.indexOf('feedback'));
    expect(text(again, '#sp-send-title')).toBe('Handed In');
    expect(bodyOf(again, 'send-start')[0]).toMatchObject({ request_id: request, note: 'For Thursday.' });
    expect([...dev.fn.world.subs.values()].map(s => [s.state, s.files.length, s.note])).toEqual([
      ['sent', 2, 'For Thursday.'],
    ]);
    expect(dev.kept.rows.size).toBe(0);
  });

  it('past the two hours: the page opened again says the send stopped, and Hand In Again starts a new one', async () => {
    const dev = school();
    const first = await signIn(dev);
    dev.upload = () => 'network';
    await sendFair(first, 1);
    expect(text(first, '#sp-send-title')).toBe('Page 1 Not Handed In');
    const request = bodyOf(first, 'send-start')[0].request_id;
    expect([...dev.kept.rows.values()][0].meta.finish_by).toBeGreaterThan(0);

    dev.upload = null;
    const finishBy = [...dev.kept.rows.values()][0].meta.finish_by;
    dev.clock = () => finishBy + 60 * 1000;
    const again = await dev.open('');
    expect(text(again, '#sp-send-title')).toBe('Not Handed In');
    // The draft Check and Send asks for runs beside `feedback`'s chain, so it is held apart from the order.
    expect(apart(routes(again).filter(r => r !== 'writing'))).toEqual([
      'page',
      'bulletins',
      'quiz-list',
      'rec-list',
      'work',
      'forms',
      'feedback',
      'group-work',
    ]);
    expect(routes(again).filter(r => r === 'writing')).toHaveLength(1);
    await again.click('[data-act="send-restart"]');
    expect(text(again, '#sp-send-title')).toBe('Handed In');
    expect(bodyOf(again, 'send-start')[0].request_id).not.toBe(request);
    void HOLD;
  });

  it('Done empties the device: nothing of a waiting send is left for the next student', async () => {
    const dev = school();
    const page = await signIn(dev);
    dev.answer = body => (body.route === 'send-start' ? { ok: false, error: 'network' } : null);
    await sendFair(page, 1);
    expect(dev.kept.rows.size).toBe(1);
    await page.click('[data-act="send-done"]');
    await logOut(page);
    expect(dev.kept.rows.size).toBe(0);
  });
});

describe('Withdraw and Replace, and the teacher’s pages', () => {
  it('Withdraw asks the server, and the piece is back on Coming Up; Replace sends through `replace`', async () => {
    const dev = school();
    const page = await signIn(dev);
    await sendFair(page, 2);
    await page.click('[data-act="send-done"]');
    await openSent(page, WORK.fair);

    await page.click(piece(WORK.fair) + ' [data-act="send-replace"]');
    await page.click('[data-act="send-ask-yes"]');
    expect(text(page, '#sp-send-title')).toBe('Check and Hand In');
    await page.T.sendFiles([{}], -1);
    await page.settle();
    await page.click('[data-act="send-go"]');
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(bodyOf(page, 'replace')).toHaveLength(1);
    expect([...dev.fn.world.subs.values()].map(s => [s.state, s.files.length])).toEqual([['sent', 1]]);
    // Back to the card it was replaced from, on My Learning.
    await page.click('[data-act="send-done"]');
    expect(page.root().querySelector('.sp-ml-card-open ' + piece(WORK.fair) + ' .sp-send-change')).toBeTruthy();

    dev.answer = body => (body.route === 'unsend' ? { ok: false, error: 'grading_started' } : null);
    await page.click(piece(WORK.fair) + ' [data-act="send-unsend"]');
    await page.click('[data-act="send-ask-yes"]');
    expect(text(page, '#sp-send-ask-title')).toBe('Work Not Withdrawn');
    expect(text(page, '#sp-send-ask-body')).toBe('Grading has started. Ask your teacher.');
    await page.click('[data-act="send-ask-no"]');

    // A refusal is not a lost connection.
    dev.answer = body => (body.route === 'unsend' ? { ok: false, error: 'not_found' } : null);
    await page.click(piece(WORK.fair) + ' [data-act="send-unsend"]');
    await page.click('[data-act="send-ask-yes"]');
    expect(text(page, '#sp-send-ask-body')).toBe('This work cannot be withdrawn now. Ask your teacher.');
    await page.click('[data-act="send-ask-no"]');

    dev.answer = null;
    await page.click(piece(WORK.fair) + ' [data-act="send-unsend"]');
    await page.click('[data-act="send-ask-yes"]');
    expect(bodyOf(page, 'unsend').slice(-1)[0]).toMatchObject({ assessment_id: WORK.fair, enrollment_id: CECE });
    expect(page.root().querySelector('.sp-send-ask')).toBeNull();
    // Unsent: the page goes to the piece's card on Coming Up (it is due in four days), with Hand In My Work again.
    expect(page.T.state()).toMatchObject({ tab: 'assignments', segment: 'upcoming', pick: WORK.fair, card: '' });
    expect(text(page, '.sp-segment-on')).toBe('Coming Up 1');
    expect(page.root().querySelector('.sp-ml-card-open')).toBeNull();
    expect(page.root().querySelector(piece(WORK.fair) + ' [data-act="send-open"]')).toBeTruthy();
    expect(page.root().querySelector(piece(WORK.fair) + ' .sp-send-change')).toBeNull();
    // And it is off My Learning.
    await page.click('.sp-tabs-bottom [data-tab="learning"]');
    expect(page.root().querySelector(row(WORK.fair))).toBeNull();
    expect(dev.fn.world.subs.size).toBe(0);
  });

  it('work the teacher added that takes the student’s pages too: Hand In Work, and theirs go first', async () => {
    const dev = school();
    dev.answer = body =>
      body.route === 'work'
        ? {
            ok: true,
            v: 1,
            send_work: true,
            assessments: [
              {
                id: WORK.fair,
                students_send: 'photos',
                open: true,
                closes_on: null,
                late_now: false,
                sent: {
                  sent_at: TODAY + 'T17:00:00Z',
                  sent_by: 'teacher',
                  pages: 2,
                  grading: false,
                  can_change: false,
                  can_send: true,
                },
                sending: null,
              },
            ],
          }
        : null;
    const page = await signIn(dev);
    await openSent(page, WORK.fair);
    expect(text(page, piece(WORK.fair) + ' .sp-send-line')).toBe(
      'Your photos will appear before the 2 pages your teacher added.',
    );
    await page.click(piece(WORK.fair) + ' [data-act="send-open"]');
    expect(text(page, '#sp-send-title')).toBe('Check and Hand In');
    expect(page.T.state().send.room).toBe(28);
  });
});

describe('a Sent card’s pictures, as they land', () => {
  it('a Sent card’s pictures go into it in place as they land; the page is not drawn again for them (speed)', async () => {
    const dev = school();
    const page = await signIn(dev);
    // The pictures' links don't come the first time: the Sent card is drawn without them.
    dev.answer = body => (body.route === 'file-links' ? { ok: false, error: 'server' } : null);
    await sendFair(page, 2);
    await page.click('[data-act="send-done"]');
    await openSent(page, WORK.fair);
    const card = () => page.root().querySelector(piece(WORK.fair));
    expect(card().querySelector('.sp-send-thumbs')).toBeNull();
    dev.answer = null;
    page.run(
      'window.__paints = 0; var __p = StudentPage.paint; StudentPage.paint = function () { window.__paints += 1; return __p.apply(this, arguments); };',
    );
    await page.T.loadWork();
    await page.settle();
    expect(routes(page).filter(r => r === 'file-links')).toHaveLength(2);
    // One draw for `work`'s answer, none for the pictures (there was one more, of the whole page).
    expect(page.run('window.__paints')).toBe(1);
    expect(card().querySelectorAll('.sp-send-thumb')).toHaveLength(2);
    // Exactly as the page draws them.
    const placed = card().outerHTML;
    page.run('StudentPage.paint()');
    expect(card().outerHTML).toBe(placed);
  });
});

/* The last call fails while the phone is online (WR9: the server's read of the photo stalled, HTTP 500 after 10
   seconds): it is asked again after 2, 5 and 10 seconds. A repeat is answered with the first one's outcome. */
describe('a finish the server did not answer is asked again by itself', () => {
  const FAULT = { ok: false, error: 'server' };
  const button = page => text(page, '[data-act="send-go"]');
  const wait = async (page, ms) => {
    page.advance(ms);
    page.runTimers();
    await page.settle();
  };
  const finishes = page => bodyOf(page, 'send-finish');
  const handIns = dev => [...dev.fn.world.subs.values()].map(s => [s.state, s.files.length]);
  // `said(n, body)`: what answers the n-th finish, or null for the function's own answer.
  const finishing = (dev, said, route = 'send-finish') => {
    let n = 0;
    dev.answer = body => (body.route === route ? said(++n, body) : null);
  };

  it.each([
    ['a server fault', FAULT],
    ['no answer', { ok: false, error: 'network' }],
    ['a gateway’s own answer', { code: 'WORKER_LIMIT', message: 'timed out' }],
  ])('%s, once: 2 seconds later it is handed in, once, with nothing uploaded again', async (why, said) => {
    const dev = school();
    const page = await signIn(dev);
    finishing(dev, n => (n === 1 ? said : null));
    await sendFair(page, 1);
    await page.settle();
    expect(button(page)).toBe('Handing In…');
    await wait(page, 1900);
    expect(finishes(page)).toHaveLength(1);
    await wait(page, 100);
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(finishes(page)).toHaveLength(2);
    expect(finishes(page)[1]).toEqual(finishes(page)[0]);
    expect(bodyOf(page, 'send-start')).toHaveLength(1);
    expect(puts(page)).toHaveLength(2);
    expect(handIns(dev)).toEqual([['sent', 1]]);
    expect(dev.kept.rows.size).toBe(0);
  });

  it('a finish that went through but whose answer was lost: one hand-in, and the page says Handed In', async () => {
    const dev = school();
    const page = await signIn(dev);
    finishing(dev, (n, body) => (n === 1 ? dev.fn.handle(body).then(() => ({ ok: false, error: 'network' })) : null));
    await sendFair(page, 2);
    await page.settle();
    expect(handIns(dev)).toEqual([['sent', 2]]);
    expect(button(page)).toBe('Handing In…');
    await wait(page, 2000);
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(handIns(dev)).toEqual([['sent', 2]]);
    expect(puts(page)).toHaveLength(4);
  });

  it('every try fails: the work stays on the phone, the words are true, and Try Again hands it in once', async () => {
    const dev = school();
    const page = await signIn(dev);
    finishing(dev, () => FAULT);
    await sendFair(page, 1);
    await page.settle();
    for (const ms of [2000, 5000, 10000]) {
      expect(button(page)).toBe('Handing In…');
      await wait(page, ms);
    }
    expect(finishes(page)).toHaveLength(4);
    expect(text(page, '#sp-send-title')).toBe('Not Handed In Yet');
    expect(text(page, '.sp-send-line')).toBe(
      'Your photo is saved on this phone. The work was not handed in. Try again later, or ask your teacher.',
    );
    expect(dev.kept.rows.size).toBe(1);
    await wait(page, 60000);
    expect(finishes(page)).toHaveLength(4);

    dev.answer = null;
    await page.click('[data-act="send-again"]');
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    const starts = bodyOf(page, 'send-start');
    expect(starts.map(s => s.request_id)).toEqual([starts[0].request_id, starts[0].request_id]);
    expect(puts(page)).toHaveLength(2);
    expect(handIns(dev)).toEqual([['sent', 1]]);
    expect(dev.kept.rows.size).toBe(0);
  });

  it('the internet goes while it waits: it says what it says offline, and sends once the phone is back online', async () => {
    const device = { navigator: { onLine: true } };
    const dev = school();
    const page = await signIn(dev, { device });
    finishing(dev, n => (n === 1 ? FAULT : null));
    await sendFair(page, 1);
    await page.settle();
    device.navigator.onLine = false;
    await wait(page, 2000);
    expect(finishes(page)).toHaveLength(1);
    expect(text(page, '.sp-send-line')).toBe(
      'Your photo is saved on this phone. They’ll send when you’re back online.',
    );
    device.navigator.onLine = true;
    page.fire('online');
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(handIns(dev)).toEqual([['sent', 1]]);
    expect(puts(page)).toHaveLength(2);
  });

  it('a refusal is not asked again', async () => {
    const dev = school();
    const page = await signIn(dev);
    finishing(dev, () => ({ ok: false, error: 'work_closed', closed_on: '2026-11-13' }));
    await sendFair(page, 1);
    await page.settle();
    expect(text(page, '#sp-send-title')).toBe('Check and Hand In');
    await wait(page, 20000);
    expect(finishes(page)).toHaveLength(1);
  });

  it('the student signs out while it waits: nothing more is asked for them', async () => {
    const dev = school();
    const page = await signIn(dev);
    finishing(dev, () => FAULT);
    await sendFair(page, 1);
    await page.settle();
    page.T.state().screen = 'assignments';
    page.run('StudentPage.paint()');
    await logOut(page);
    await wait(page, 20000);
    expect(finishes(page)).toHaveLength(1);
  });

  /* What the card shows is what goes in ("do what users expect", Colin, Dec 30 2026): nothing of a hand-in under way
     can be changed, and once it has settled it can. */
  it('while it waits, no page, file, note or Replace can change what goes in', async () => {
    const dev = school();
    const page = await signIn(dev);
    finishing(dev, n => (n === 1 ? FAULT : null));
    await sendFair(page, 1, 'My lab.');
    await page.settle();
    const send = page.T.state().send;
    const shown = send.pages.map(pg => pg.key);
    const choose = file =>
      page.T.sendChange({
        classList: { contains: c => c === 'sp-send-input' },
        getAttribute: () => null,
        files: [file],
      });
    await choose({ name: 'photo.jpg', type: 'image/jpeg', size: 9 });
    await choose({ name: 'Slides.pptx', type: '', size: 9 });
    await page.settle();
    expect(send.pages.map(pg => pg.key)).toEqual(shown);
    expect(send.wordCant || null).toBeNull();
    page.type('#sp-send-note', 'Too late.');
    expect(send.note).toBe('My lab.');
    expect(page.root().querySelector('fieldset[disabled] .sp-send-input')).toBeTruthy();
    expect(page.root().querySelector('fieldset[disabled] #sp-send-note')).toBeTruthy();
    // Back is still there to press.
    expect(page.root().querySelector('fieldset [data-act="send-back"]')).toBeNull();

    await wait(page, 2000);
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(handIns(dev)).toEqual([['sent', 1]]);
    expect([...dev.fn.world.subs.values()][0].note).toBe('My lab.');
  });

  it('a photo going in with a PowerPoint file on the card too: the photo’s button says Handing In…', async () => {
    const dev = school();
    const page = await signIn(dev);
    finishing(dev, n => (n === 1 ? FAULT : null));
    await page.click('[data-segment="upcoming"]');
    await page.click(piece(WORK.fair) + ' [data-act="send-open"]');
    await page.T.sendFiles([{}], -1);
    await page.T.sendChange({
      classList: { contains: c => c === 'sp-send-input' },
      getAttribute: () => null,
      files: [{ name: 'Slides.pptx', type: '', size: 9 }],
    });
    await page.settle();
    expect(text(page, '.sp-wd-cant-how')).toContain('Hand it in on its own.');
    await page.click('[data-act="send-go"]');
    await page.settle();
    expect(button(page)).toBe('Handing In…');
    await wait(page, 2000);
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(handIns(dev)).toEqual([['sent', 1]]);
  });

  it('Back while a Replace waits, then Replace again: the hand-in under way, not a second one', async () => {
    const dev = school();
    const page = await signIn(dev);
    await sendFair(page, 2);
    await page.click('[data-act="send-done"]');
    await openSent(page, WORK.fair);
    const replace = async () => {
      await page.click(piece(WORK.fair) + ' [data-act="send-replace"]');
      await page.click('[data-act="send-ask-yes"]');
    };
    await replace();
    await page.T.sendFiles([{}], -1);
    await page.settle();
    finishing(dev, n => (n === 1 ? FAULT : null));
    await page.click('[data-act="send-go"]');
    await page.settle();
    const going = page.T.state().send;
    await page.click('[data-act="send-back"]');
    await replace();
    expect(page.T.state().send).toBe(going);
    expect(button(page)).toBe('Handing In…');
    await wait(page, 2000);
    expect(text(page, '#sp-send-title')).toBe('Handed In');
    expect(handIns(dev)).toEqual([['sent', 1]]);

    // Settled: Replace opens a new one.
    await page.click('[data-act="send-done"]');
    await replace();
    expect(page.T.state().send).not.toBe(going);
    expect(text(page, '#sp-send-title')).toBe('Check and Hand In');
  });
});

describe('a file on its way in as it is', () => {
  it('stays the file on the card: another choice and Paste Here do nothing until it is answered', async () => {
    const dev = school();
    const page = await signIn(dev);
    await page.click('[data-segment="upcoming"]');
    await page.click(piece(WORK.fair) + ' [data-act="send-open"]');
    const send = page.T.state().send;
    const going = { name: 'First.pages', reason: 'pages', file: { name: 'First.pages', size: 5000 } };
    Object.assign(send, { wordCant: going, busy: true, step: 'sending' });
    page.run('StudentPage.paint()');
    const choose = name =>
      page.T.sendChange({
        classList: { contains: c => c === 'sp-send-input' },
        getAttribute: () => null,
        files: [{ name, size: 6000, type: '' }],
      });
    await choose('Second.pptx');
    await choose('photo.jpg');
    expect(send.wordCant).toBe(going);
    await page.click('[data-act="word-paste"]');
    expect(send.wordCant).toBe(going);
    expect(page.T.state().screen).toBe('send');

    Object.assign(send, { busy: false, step: 'check' });
    await choose('Second.pptx');
    expect(send.wordCant.name).toBe('Second.pptx');
  });
});
