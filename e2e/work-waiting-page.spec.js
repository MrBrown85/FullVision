/**
 * A picture of student work on its way looks like a plain page, not like the
 * grey box of "No work sent" (Colin, Dec 10 2026, after a blurred preview was
 * tried and looked poor: docs/decisions/2026-12-10-waiting-work-picture-plain-page.md).
 *
 * A signed-in class on a stand-in server (helpers.js `mockAuth`, the work
 * list and Storage answered here), because that is where a teacher waits:
 * shared/work-thumbs.js gives an img its source only once the picture is in.
 * Every picture is held back by the test, so each tile is caught waiting on
 * the student page's Work tab and on the Work Wall; then the pictures are let
 * through and take the page's place.
 */
import { test, expect } from '@playwright/test';
import path from 'path';
import { mockAuth } from './helpers.js';
import { FONTS, useFont } from './wide-font.js';

test.use({ viewport: { width: 1366, height: 900 } });

const PIECES = 3;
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

// One photo from Alice for every piece; Bob sent nothing.
const sent = n => {
  const sub = id(10000 + n);
  const file = id(15000 + n);
  const base = [CID, id(1000 + n), ALICE, sub, file].join('/');
  return {
    id: sub,
    assessment_id: id(1000 + n),
    enrollment_id: ALICE,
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
  submissions: ASSESSMENTS.map((_, n) => sent(n)),
};

/* The stand-in server. Every picture is held until release() is called. */
async function server(page) {
  const held = [];
  let open = false;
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
        createSignedUrl: p => ok({ signedUrl: link(p) }),
        createSignedUrls: paths => ok(paths.map(p => ({ path: p, signedUrl: link(p), error: null }))),
      }),
    };
  }, SEED);
  await page.route('https://e2e-test.supabase.co/storage/sign/**', route => {
    if (!open) return held.push(route);
    return route.fulfill({ status: 200, contentType: 'image/jpeg', path: THUMB }).catch(() => {});
  });
  await page.route('https://e2e-test.supabase.co/functions/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }),
  );
  return {
    count: () => held.length,
    release: () => {
      open = true;
      return Promise.all(
        held.splice(0).map(r => r.fulfill({ status: 200, contentType: 'image/jpeg', path: THUMB }).catch(() => {})),
      );
    },
  };
}

// How a waiting picture looks: its source, its fill against the page's own
// --surface, its edge, and whether it covers the tile it sits in.
function looks(img) {
  return img.evaluate(el => {
    const probe = document.createElement('div');
    probe.style.background = 'var(--surface)';
    document.body.appendChild(probe);
    const surface = getComputedStyle(probe).backgroundColor;
    probe.remove();
    const cs = getComputedStyle(el);
    const box = el.parentElement.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return {
      src: el.getAttribute('src'),
      fill: cs.backgroundColor,
      surface,
      edge: cs.boxShadow,
      covers: r.width >= box.width - 1 && r.height >= box.height - 1,
    };
  });
}

function expectPage(w) {
  expect(w.src).toBeNull();
  expect(w.fill).toBe(w.surface);
  expect(w.fill).not.toBe('rgb(236, 238, 242)'); // the grey it was until Dec 10
  expect(w.edge).not.toBe('none');
  expect(w.covers).toBe(true);
}

for (const font of FONTS) {
  test(
    'the Work tab: a plain page while the thumbnail is on its way, then the thumbnail (' + font + ' font)',
    async ({ page }) => {
      const pics = await server(page);
      await page.goto('/student?id=' + ALICE + '&course=' + CID + '&tab=work');
      const imgs = page.locator('#stu-panel .sw-card img.ww-img');
      await expect(imgs).toHaveCount(PIECES, { timeout: 15000 });
      await expect.poll(() => pics.count()).toBe(PIECES);
      await useFont(page, font);
      for (let i = 0; i < PIECES; i++) expectPage(await looks(imgs.nth(i)));

      await pics.release();
      await expect
        .poll(() =>
          imgs.evaluateAll(
            list =>
              list.filter(i => /^blob:/.test(i.getAttribute('src') || '') && i.complete && i.naturalWidth > 0).length,
          ),
        )
        .toBe(PIECES);
    },
  );
}

test('the Work Wall: a tile waiting for its picture is a page; a student with no work stays grey', async ({ page }) => {
  const pics = await server(page);
  await page.goto('/assignments');
  await page.waitForSelector('#dock-mount nav');
  expect(await page.evaluate(({ cid, aid }) => WorkWall.open(cid, aid), { cid: CID, aid: id(1000) })).toBe(true);
  const img = page.locator('#work-wall-overlay .ww-pic img.ww-img');
  const empty = page.locator('#work-wall-overlay .ww-card.is-empty .ww-pic');
  await expect(img).toHaveCount(1, { timeout: 15000 });
  await expect(empty).toHaveCount(1);
  await expect.poll(() => pics.count()).toBeGreaterThan(0);

  const w = await looks(img);
  expectPage(w);
  expect(await empty.evaluate(el => getComputedStyle(el).backgroundColor)).not.toBe(w.fill);
});
