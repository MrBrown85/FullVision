import { test, expect } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';
import { cardMenuItem } from './card-menu.js';
import { appBooted } from './app-booted.js';

/* Recently Deleted (docs/decisions/2026-12-17-recently-deleted.md; the mock-up Colin approved Dec 16), driven as a teacher on
   the real screens: Delete from the Assignments page asks and names 30 days; the column and its grades leave the
   Gradebook; the ⋯ menu's Recently Deleted lists it with 30 days left; Restore brings every grade back as it was.
   Undo and Cmd/Ctrl+Z; Delete Forever asks and sends once; a delete and an Undo made offline are sent once each, in
   order, after a reload; and Demo Mode, with no server. Signed in, the fake server (helpers.js mockAuth) records
   what it receives and keeps what delete_assessment hid. The student's side is proved on the database
   (tests/db/student-routes.mjs, its Recently Deleted journey). */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = 'c1a55e00-0000-4000-8000-00000000d0d0';
const SIDS = Array.from({ length: 6 }, (_, i) => 'e0000000-0000-4000-8000-0000000000' + String(i + 1).padStart(2, '0'));
const BIG = 'a5500000-0000-4000-8000-0000000000d1';
const SMALL = 'a5500000-0000-4000-8000-0000000000d2';

function classData() {
  const students = SIDS.map((id, i) => {
    const last = 'Student' + (i + 1);
    return { id, personId: id.replace(/^e/, 'f'), firstName: 'Pat', lastName: last, sortName: last + ' Pat' };
  });
  const quiz = (id, title) => ({ id, title, type: 'summative', scoreMode: 'points', maxPoints: 10, tagIds: [] });
  const scores = {};
  SIDS.forEach((sid, i) => {
    scores[sid] = [
      { id: 'big-' + i, assessmentId: BIG, tagId: null, score: 4 + i, type: 'summative' },
      { id: 'small-' + i, assessmentId: SMALL, tagId: null, score: 9 - i, type: 'summative' },
    ];
  });
  return { students, assessments: [quiz(BIG, 'Big Test'), quiz(SMALL, 'Small Quiz')], scores };
}

/* A signed-in teacher's class, seeded once: a reload reads back what the page saved. */
async function signIn(page) {
  await mockAuth(page);
  await page.addInitScript(
    ({ cid, data, map }) => {
      if (localStorage.getItem('e2e-rd-seeded')) return;
      localStorage.setItem('e2e-rd-seeded', '1');
      localStorage.setItem(
        'gb-courses',
        JSON.stringify({ [cid]: { id: cid, name: 'Science 9', calcMethod: 'mostRecent' } }),
      );
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(map));
      localStorage.setItem('gb-students-' + cid, JSON.stringify(data.students));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify(data.assessments));
      localStorage.setItem('gb-scores-' + cid, JSON.stringify(data.scores));
    },
    { cid: CID, data: classData(), map: TEST_LEARNING_MAP },
  );
  await page.goto('/dashboard');
  await page.waitForSelector('#dock-mount nav', { timeout: 10_000 });
}

const go = (page, path) => page.evaluate(p => window.Router.navigate(p), path);
// What the fake server received, by name, in order (failed tries left out: window.__e2eFailWrites).
const received = (page, names) =>
  page.evaluate(
    n => (window.__e2eRpcLog || []).filter(c => n.includes(c.name)).map(c => [c.name, c.params.p_id]),
    names,
  );
const RD = ['delete_assessment', 'restore_assessment', 'delete_assessment_forever'];

async function openGradebook(page, cid) {
  await go(page, '/gradebook?course=' + cid);
  await page.locator('[data-action="setView"][data-mode="scores"]').click();
  await expect(page.locator('#gb-data td.gb-scores-cell').first()).toBeVisible();
}
const grid = page => page.locator('#gb-data').innerText();
const column = (page, aid) => page.locator(`.gb-scores-cell[data-aid="${aid}"]`);

async function deleteFromAssignments(page, cid, aid, title) {
  await go(page, '/assignments?course=' + cid);
  const card = page.locator('#ac-' + aid);
  await expect(card).toBeVisible();
  if (!(await card.evaluate(el => el.classList.contains('open')))) await card.locator('.assess-title').click();
  await expect(card).toHaveClass(/\bopen\b/);
  await (await cardMenuItem(card, 'deleteAssess')).click();
  const dialog = page.locator('.confirm-overlay');
  await expect(dialog.locator('.confirm-title')).toHaveText('Delete “' + title + '”?');
  await expect(dialog.locator('.confirm-message')).toHaveText(
    'It moves to Recently Deleted with its scores and the work students sent. You can restore it there for 30 days.',
  );
  await dialog.locator('#confirm-ok-btn').click();
  await expect(card).toHaveCount(0);
  await expect(page.locator('#undo-toast')).toContainText('Deleted “' + title + '”');
}

async function openRecentlyDeleted(page) {
  await page.locator('.atb-more-wrap [data-action="toggleCardMenu"]').click();
  await page.locator('.atb-more-wrap [data-action="openRecentlyDeleted"]').click();
  const list = page.getByRole('dialog', { name: 'Recently Deleted' });
  await expect(list).toBeVisible();
  return list;
}
const row = (list, title) => list.locator('.rd-row', { hasText: title });

test('signed in: a graded piece deleted leaves the Gradebook, is listed with 30 days left, and Restore brings every grade back', async ({
  page,
}) => {
  await signIn(page);
  await openGradebook(page, CID);
  const before = await grid(page);
  await expect(column(page, BIG)).toHaveCount(SIDS.length);

  await deleteFromAssignments(page, CID, BIG, 'Big Test');
  await expect.poll(() => received(page, RD)).toEqual([['delete_assessment', BIG]]);

  await openGradebook(page, CID);
  await expect(column(page, BIG)).toHaveCount(0);
  expect(await grid(page)).not.toBe(before);

  await go(page, '/assignments?course=' + CID);
  const list = await openRecentlyDeleted(page);
  await expect(row(list, 'Big Test').locator('.rd-when')).toHaveText(/^Deleted \w{3} \d{1,2} · 30 days left$/);
  await row(list, 'Big Test').getByRole('button', { name: 'Restore' }).click();
  await expect(row(list, 'Big Test')).toHaveCount(0);
  await list.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('#ac-' + BIG)).toBeVisible();
  await expect
    .poll(() => received(page, RD))
    .toEqual([
      ['delete_assessment', BIG],
      ['restore_assessment', BIG],
    ]);

  await openGradebook(page, CID);
  await expect.poll(() => grid(page)).toBe(before);
  await page.reload();
  await openGradebook(page, CID);
  await expect.poll(() => grid(page)).toBe(before);
});

test('signed in: Undo and Cmd/Ctrl+Z right after a delete put the piece back', async ({ page }) => {
  await signIn(page);
  await openGradebook(page, CID);
  const before = await grid(page);

  await deleteFromAssignments(page, CID, BIG, 'Big Test');
  await page.locator('#undo-toast [data-action="executeUndo"]').click();
  await expect(page.locator('#ac-' + BIG)).toBeVisible();

  await deleteFromAssignments(page, CID, SMALL, 'Small Quiz');
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('#ac-' + SMALL)).toBeVisible();
  await expect
    .poll(() => received(page, RD))
    .toEqual([
      ['delete_assessment', BIG],
      ['restore_assessment', BIG],
      ['delete_assessment', SMALL],
      ['restore_assessment', SMALL],
    ]);
  await openGradebook(page, CID);
  await expect.poll(() => grid(page)).toBe(before);
});

test('signed in: Delete Forever asks, then sends delete_assessment_forever once and the piece leaves the list', async ({
  page,
}) => {
  await signIn(page);
  await deleteFromAssignments(page, CID, BIG, 'Big Test');
  const list = await openRecentlyDeleted(page);
  await row(list, 'Big Test').getByRole('button', { name: 'Delete Forever' }).click();
  const ask = page.locator('.confirm-overlay:not(.rd-overlay)');
  await expect(ask.locator('.confirm-title')).toHaveText('Delete “Big Test” Forever?');
  await expect(ask.locator('.confirm-message')).toHaveText(
    "Its scores, comments and the work students sent can't come back.",
  );
  await ask.locator('#confirm-ok-btn').click();
  await expect(row(list, 'Big Test')).toHaveCount(0);
  await expect
    .poll(() => received(page, RD))
    .toEqual([
      ['delete_assessment', BIG],
      ['delete_assessment_forever', BIG],
    ]);
  const sent = await page.evaluate(() => window.__e2eRpcLog.find(c => c.name === 'delete_assessment_forever').params);
  expect(Date.parse(sent.p_deleted_at)).not.toBeNaN();

  await list.getByRole('button', { name: 'Done' }).click();
  // Nothing left in it: the ⋯ menu no longer offers it.
  await page.locator('.atb-more-wrap [data-action="toggleCardMenu"]').click();
  await expect(page.locator('.atb-more-wrap [data-action="openRubricBank"]')).toBeVisible();
  await expect(page.locator('.atb-more-wrap [data-action="openRecentlyDeleted"]')).toHaveCount(0);
});

test('signed in, offline: a delete and its Undo wait, outlast a reload, and are sent once each, in order', async ({
  page,
}) => {
  // Offline until the test says: every write fails as a dropped connection does, this page and the next.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('e2e-rd-offline')) window.__e2eFailWrites = true;
  });
  await signIn(page);
  await page.evaluate(() => {
    sessionStorage.setItem('e2e-rd-offline', '1');
    window.__e2eFailWrites = true;
  });
  await deleteFromAssignments(page, CID, BIG, 'Big Test');
  await page.locator('#undo-toast [data-action="executeUndo"]').click();
  await expect(page.locator('#ac-' + BIG)).toBeVisible();

  await page.reload();
  await go(page, '/assignments?course=' + CID);
  await expect(page.locator('#ac-' + BIG)).toBeVisible();
  await page.evaluate(() => {
    sessionStorage.removeItem('e2e-rd-offline');
    window.__e2eFailWrites = false;
    window.dispatchEvent(new Event('online'));
  });
  // What the server took since the reload: each once, the delete first.
  const landed = () =>
    page.evaluate(() =>
      (window.__e2eRpcLog || []).filter(c => c.ok && /^(delete|restore)_assessment$/.test(c.name)).map(c => c.name),
    );
  await expect.poll(landed, { timeout: 15_000 }).toEqual(['delete_assessment', 'restore_assessment']);
  await expect(page.locator('#ac-' + BIG)).toBeVisible();
});

test('Demo Mode: delete, Undo, the list, Restore and Delete Forever work with no server', async ({ page }) => {
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/);
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const [first, second] = await page.evaluate(() =>
    getAssessments('sci8')
      .slice(0, 2)
      .map(a => ({ id: a.id, title: a.title })),
  );
  await deleteFromAssignments(page, 'sci8', first.id, first.title);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('#ac-' + first.id)).toBeVisible();

  await deleteFromAssignments(page, 'sci8', first.id, first.title);
  await deleteFromAssignments(page, 'sci8', second.id, second.title);
  await page.reload();
  await go(page, '/assignments?course=sci8');
  const list = await openRecentlyDeleted(page);
  await expect(list.locator('.rd-name')).toHaveText([second.title, first.title]);
  await expect(row(list, first.title).locator('.rd-when')).toHaveText(/30 days left$/);
  await row(list, first.title).getByRole('button', { name: 'Restore' }).click();
  await row(list, second.title).getByRole('button', { name: 'Delete Forever' }).click();
  await page.locator('.confirm-overlay:not(.rd-overlay) #confirm-ok-btn').click();
  await expect(list.locator('.rd-note')).toHaveText(/Nothing is here/);
  await list.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('#ac-' + first.id)).toBeVisible();
  await expect(page.locator('#ac-' + second.id)).toHaveCount(0);

  await page.reload();
  await openGradebook(page, 'sci8');
  await expect(column(page, first.id)).not.toHaveCount(0);
  await expect(column(page, second.id)).toHaveCount(0);
});

for (const wide of [false, true])
  test(`the list fits at 1366 wide${wide ? ', in a wide font' : ''}: name, date, Delete Forever and Restore in each row`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    if (wide)
      await page.addInitScript(() =>
        document.addEventListener('DOMContentLoaded', () => {
          const s = document.createElement('style');
          s.textContent =
            '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
          document.head.appendChild(s);
        }),
      );
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/);
    await appBooted(page);
    await page.waitForFunction(() => getAssessments('sci8').length > 0);
    const piece = await page.evaluate(() => {
      const a = getAssignedAssessments('sci8').find(x => !/quiz/.test(x.id));
      a.title = 'Periodic Table Scavenger Hunt and Element Families Research Poster';
      saveAssessments('sci8', getAssessments('sci8'));
      return { id: a.id, title: a.title };
    });
    await deleteFromAssignments(page, 'sci8', piece.id, piece.title);
    const list = await openRecentlyDeleted(page);
    const r = row(list, piece.title);
    await expect(r).toBeVisible();
    const box = await list.locator('.rd-card').boundingBox();
    for (const part of ['.rd-name', '.rd-when', '.rd-forever', '.rd-restore']) {
      const b = await r.locator(part).boundingBox();
      expect(b.x, part).toBeGreaterThanOrEqual(box.x);
      expect(b.x + b.width, part).toBeLessThanOrEqual(box.x + box.width);
    }
    const restore = await r.locator('.rd-restore').boundingBox();
    const forever = await r.locator('.rd-forever').boundingBox();
    expect(forever.x + forever.width).toBeLessThanOrEqual(restore.x);
    expect(await r.locator('.rd-when').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
