/**
 * How many picture requests the Work tab on the teacher's student page makes
 * (signed-in class, stand-in server): one visit, a redraw, and a return
 * visit. Colin, Dec 10 2026: a 34-piece Work tab sat grey; the logs showed
 * the same 34 thumbnails fetched three times in 15 seconds.
 *
 * A picture fetched once this session is kept in memory (shared/work-thumbs.js)
 * and asked for again only after it has been let go: the size limit, ten idle
 * minutes, a class switch or signing out. So the visit asks for each tile's
 * thumbnail once, and nothing after that does: a filter, another tab and
 * back, another student and back, the whole page drawn again (as the boot
 * does when the server's class list differs), or a redraw while the first
 * answers are still on their way.
 *
 * helpers.js `mockAuth` answers the class load; this file adds the work list
 * and Storage. Every fetch of a signed link is counted here, in Node.
 */
import { test, expect } from '@playwright/test';
import path from 'path';
import { mockAuth } from './helpers.js';

test.use({ viewport: { width: 1366, height: 900 } });

const PIECES = 34;
const id = n => 'e2e00000-0000-4000-8000-' + String(n).padStart(12, '0');
const CID = id(1);
const ALICE = id(11);
const BOB = id(12);
const SUBJECT = id(40);
const SECTION = id(41);
const TAG = id(51);
const THUMB = path.resolve(__dirname, '../assets/sample-work/cell-lab-cece-1-thumb.jpg');

const student = (sid, first, last) => ({
  id: sid,
  firstName: first,
  lastName: last,
  preferred: first,
  pronouns: '',
  studentNumber: '',
  email: '',
  dateOfBirth: '',
  designations: [],
  enrolledDate: '',
  attendance: [],
  sortName: last + ' ' + first,
});

const piece = n => ({
  id: id(1000 + n),
  title: 'Piece ' + (n + 1),
  date: '2026-11-03',
  type: 'summative',
  tagIds: [TAG],
  evidenceType: '',
  notes: '',
  coreCompetencyIds: [],
  rubricId: '',
  scoreMode: '',
  maxPoints: 0,
  weight: 1,
  dueDate: '',
  collaboration: 'individual',
  moduleId: '',
  pairs: [],
  groups: [],
  excludedStudents: [],
});

// One photo from each student for every piece.
const sent = (sid, who, n) => {
  const sub = id(who * 10000 + n);
  const file = id(who * 10000 + 5000 + n);
  const base = [CID, id(1000 + n), sid, sub, file].join('/');
  return {
    id: sub,
    assessment_id: id(1000 + n),
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: 'student',
    on_paper: false,
    is_late: false,
    note: null,
    created_at: '2026-11-05T17:40:00Z',
    sent_at: new Date(Date.UTC(2026, 10, 5, 17, 41) + n * 60000).toISOString(),
    files: [{ id: file, page: 1, path: base + '.jpg', thumb_path: base + '-thumb.jpg', sha256: 'a'.repeat(64) }],
  };
};

const ASSESSMENTS = Array.from({ length: PIECES }, (_, n) => piece(n));
const SEED = {
  cid: CID,
  course: { id: CID, name: 'Science 8', gradingSystem: 'proficiency', calcMethod: 'mostRecent' },
  students: [student(ALICE, 'Alice', 'Anderson'), student(BOB, 'Bob', 'Baker')],
  assessments: ASSESSMENTS,
  learningMap: {
    _flatVersion: 2,
    subjects: [{ id: SUBJECT, name: 'Science 8', color: '#0891b2' }],
    sections: [
      {
        id: SECTION,
        subject: SUBJECT,
        name: 'Questioning and Predicting',
        shortName: 'Questioning',
        color: '#0891b2',
        tags: [{ id: TAG, label: 'Question and Predict', text: '', color: '#0891b2', subject: SUBJECT }],
      },
    ],
  },
  submissions: ASSESSMENTS.flatMap((_, n) => [sent(ALICE, 1, n), sent(BOB, 2, n)]),
};

/* The stand-in server. Answers each signed link after `delay` ms and keeps
   every fetch: { path, at }. */
async function server(page, delay) {
  const fetched = [];
  // FV_CPU=5 slows the page's CPU five times (docs/testing.md, "Timing"): the counts must not change.
  if (process.env.FV_CPU) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
  }
  await mockAuth(page);
  await page.addInitScript(seed => {
    const cid = seed.cid;
    if (!localStorage.getItem('gb-courses')) {
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: seed.course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-lastActiveCourse', cid);
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(seed.learningMap));
      localStorage.setItem('gb-students-' + cid, JSON.stringify(seed.students));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify(seed.assessments));
      localStorage.setItem('gb-scores-' + cid, JSON.stringify({}));
    }
    const ok = data => Promise.resolve({ data, error: null });
    const client = window._supabase;
    const real = client.rpc;
    const settings = { student_page_enabled: true, return_grades: 'on_return', send_work: true };
    window.__signed = [];
    client.rpc = function (name, params) {
      params = params || {};
      if (name === 'get_class_bundle') {
        return real(name, { p_course_id: params.p_course_id, p_if_version: null }).then(res => {
          if (res.data && res.data.gradebook) Object.assign(res.data.gradebook.course, settings);
          return res;
        });
      }
      if (name === 'list_course_grade_returns') return ok({});
      if (name === 'list_course_submissions_since') {
        return ok({
          bucket: 'student-photos',
          course: { send_work: true, keep_photos_until: 'end_of_year' },
          assessments: seed.assessments.map(a => ({
            id: a.id,
            students_send: 'photos',
            after_due: 'keep',
            accept_until: null,
            group_work: 'each',
            students_see_markup: true,
          })),
          submissions: seed.submissions,
          uploads: [],
        });
      }
      return real(name, params);
    };
    const link = p => 'https://e2e-test.supabase.co/storage/sign/' + p;
    client.storage = {
      from: () => ({
        createSignedUrl: p => {
          window.__signed.push([p]);
          return ok({ signedUrl: link(p) });
        },
        createSignedUrls: paths => {
          window.__signed.push(paths.slice());
          return ok(paths.map(p => ({ path: p, signedUrl: link(p), error: null })));
        },
      }),
    };
  }, SEED);
  await page.route('https://e2e-test.supabase.co/storage/sign/**', async route => {
    fetched.push({ path: new URL(route.request().url()).pathname.replace('/storage/sign/', ''), at: Date.now() });
    if (delay) await new Promise(r => setTimeout(r, delay));
    await route.fulfill({ status: 200, contentType: 'image/jpeg', path: THUMB }).catch(() => {});
  });
  await page.route('https://e2e-test.supabase.co/functions/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
  );
  return fetched;
}

const workUrl = sid => '/student?id=' + sid + '&course=' + CID + '&tab=work';
const cards = page => page.locator('#stu-panel .sw-card');
const shown = page =>
  page.evaluate(
    () =>
      Array.from(document.querySelectorAll('#stu-panel .sw-card img.ww-img')).filter(
        img => /^blob:/.test(img.getAttribute('src') || '') && img.complete && img.naturalWidth > 0,
      ).length,
  );
const allShown = page => expect.poll(() => shown(page), { timeout: 15000 }).toBe(PIECES);
const repeats = list => list.length - new Set(list.map(f => f.path)).size;

async function openWork(page, sid) {
  await page.goto(workUrl(sid));
  await expect(cards(page)).toHaveCount(PIECES, { timeout: 15000 });
}

// What the tab asked for since `from`, in a line for the pull request.
function report(name, fetched, from) {
  const part = fetched.slice(from);
  console.log('[work-thumbs] ' + name + ': ' + part.length + ' requests, ' + repeats(part) + ' repeats');
  return part;
}

test('a visit asks for each thumbnail once; a redraw and a return visit ask for none', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const fetched = await server(page, 60);

  // The visit: 34 tiles, 34 thumbnails, none twice.
  await openWork(page, ALICE);
  await allShown(page);
  const visit = report('visit', fetched, 0);
  expect(visit).toHaveLength(PIECES);
  expect(repeats(visit)).toBe(0);
  expect(visit.every(f => /-thumb\.jpg$/.test(f.path))).toBe(true);
  // The tiles on screen were asked for first (one request signs them), then the rest.
  const signed = await page.evaluate(() => window.__signed);
  expect(signed).toHaveLength(2);
  const onScreen = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#stu-panel .sw-card'))
      .filter(card => card.getBoundingClientRect().top < window.innerHeight)
      .map(card => card.getAttribute('data-aid')),
  );
  expect(onScreen.length).toBeGreaterThan(5);
  expect(onScreen.length).toBeLessThan(PIECES);
  expect(onScreen.every(aid => signed[0].some(p => p.indexOf('/' + aid + '/') > 0))).toBe(true);
  expect(signed[0].length).toBeLessThan(PIECES);
  expect(signed[0].length + signed[1].length).toBe(PIECES);

  // A filter and back, and the other order: the cards rearrange.
  let from = fetched.length;
  await page.locator('#stu-panel [data-sw="sort"][data-key="old"]').click();
  await page.locator('#stu-panel [data-sw="state"][data-key="returned"]').click();
  await expect(cards(page).filter({ hasNot: page.locator('.is-leaving') })).not.toHaveCount(PIECES);
  await page.locator('#stu-panel [data-sw="state"][data-key="all"]').click();
  await allShown(page);
  expect(report('filter and sort', fetched, from)).toHaveLength(0);

  // Another tab and back: the page draws the Work tab again.
  from = fetched.length;
  await page.locator('#stu-tab-overview').click();
  await expect(cards(page)).toHaveCount(0);
  await page.locator('#stu-tab-work').click();
  await allShown(page);
  expect(report('another tab and back', fetched, from)).toHaveLength(0);

  // The whole page drawn again, as the boot does when the server's class list differs from the saved one.
  from = fetched.length;
  await page.evaluate(() => Router.navigate(location.pathname + location.search, true));
  await allShown(page);
  expect(report('page drawn again', fetched, from)).toHaveLength(0);

  // Another student (their own 34), then back to the first: nothing new for the first.
  from = fetched.length;
  await page.evaluate(url => Router.navigate(url), workUrl(BOB));
  await allShown(page);
  const other = report('another student', fetched, from);
  expect(other).toHaveLength(PIECES);
  expect(other.every(f => f.path.indexOf('/' + BOB + '/') > 0)).toBe(true);
  from = fetched.length;
  await page.evaluate(url => Router.navigate(url), workUrl(ALICE));
  await allShown(page);
  expect(report('return visit', fetched, from)).toHaveLength(0);

  console.log('[work-thumbs] whole walk: ' + fetched.length + ' requests, ' + repeats(fetched) + ' repeats');
  expect(repeats(fetched)).toBe(0);

  // In memory: this student's 34 on screen, the other's 34 kept. Leaving the page (as signing out does) lets
  // go of every one no screen shows.
  const kept = await page.evaluate(() => WorkThumbs.kept());
  expect(kept.pictures).toBe(PIECES * 2);
  expect(kept.idle).toBe(PIECES);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  expect((await page.evaluate(() => WorkThumbs.kept())).pictures).toBe(0);
  expect(errors).toEqual([]);
});

test('a redraw while the pictures are on their way asks for none of them again', async ({ page }) => {
  // Slow answers, as storage on a school network: the page is drawn again twice before the first one is in.
  const fetched = await server(page, 700);
  await openWork(page, ALICE);
  await expect.poll(() => fetched.length, { timeout: 15000 }).toBe(PIECES);
  await page.evaluate(() => Router.navigate(location.pathname + location.search, true));
  await expect(cards(page)).toHaveCount(PIECES);
  await page.locator('#stu-tab-overview').click();
  await page.locator('#stu-tab-work').click();
  await allShown(page);
  report('redraws while loading', fetched, 0);
  expect(fetched).toHaveLength(PIECES);
  expect(repeats(fetched)).toBe(0);
});

test('Demo Mode: the Work tab shows its sample pictures, and again after another tab', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    var cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && !!getStudentSubmission(cid, 'st2', 'sci8a1');
  });
  const cid = await page.evaluate(() => getActiveCourse());
  await page.goto('/student?id=st2&course=' + cid + '&tab=work');
  const pics = page.locator('#stu-panel .sw-card img.ww-img');
  await expect(pics).not.toHaveCount(0);
  // Shipped sample files: nothing is fetched into memory, so the keep holds no bytes.
  const loaded = () =>
    pics.evaluateAll(list =>
      list.every(img => img.complete && img.naturalWidth > 0 && /assets\/sample-work\//.test(img.src)),
    );
  await expect.poll(loaded).toBe(true);
  expect((await page.evaluate(() => WorkThumbs.kept())).bytes).toBe(0);
  await page.locator('#stu-tab-overview').click();
  await page.locator('#stu-tab-work').click();
  await expect(pics).not.toHaveCount(0);
  await expect.poll(loaded).toBe(true);
  expect(errors).toEqual([]);
});
