import { test, expect } from '@playwright/test';
import { classCopiesHeld, mockAuth, savedCopy, TEST_LEARNING_MAP } from './helpers.js';
import { cardMenuItem } from './card-menu.js';
import { appBooted } from './app-booted.js';

/* The save guard and a failed write during Delete Assessment (S19-B3).
   saveScores (shared/data.js) refuses a save that drops most of a class's
   marks against the browser's saved copy.

   Storage full during Delete Assessment: the saved copy keeps the deleted
   work's marks. The next mark used to be blocked and lost; now those marks
   are not counted, and the mark saves.

   Two tabs, unchanged from main: tab A uses Set Everyone To on a column (30
   marks, in the saved copy). Tab B, which saved something a moment ago and
   so has not reloaded the class, types one mark. The guard refuses it with
   the red message, so tab A's 30 marks are never overwritten.

   Both are about the copy in localStorage, which every tab shares: Demo Mode,
   and a signed-in device that turned the saved class copies in IndexedDB off
   (classCopiesIdb '0'). With them on, each tab's copy is what that tab saw and
   the server is the record (docs/plans/class-copies-indexeddb-plan.md, "Two
   tabs and two devices"; a refused write drops the class's copy, "Room"):
   tab B's mark is not blocked and is sent, the fill is never cleared on the
   server, and a write the database refuses keeps every mark in the page and
   on its way to the server, and the class downloads at its next opening.

   Signed in (helpers.js mockAuth): each page has its own fake server, read
   from the saved copy at its first call, so a reload reads back what the
   page saved. Tests only. */

test.use({ viewport: { width: 1440, height: 900 } });

const CID = 'c1a55e00-0000-4000-8000-00000000b3c4';
const SIDS = Array.from({ length: 30 }, (_, i) => 'e0000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'));
const BIG = 'a5500000-0000-4000-8000-0000000000c1';
const SMALL = 'a5500000-0000-4000-8000-0000000000c2';
const NEW = 'a5500000-0000-4000-8000-0000000000c3';
const LEVEL = 'a5500000-0000-4000-8000-0000000000c4';
// Level Check's competency, with a server id so a write on it is sent as it is live.
const TAG = 'a5500000-0000-4000-8000-0000000000c5';
const MAP = JSON.parse(JSON.stringify(TEST_LEARNING_MAP).replaceAll('"id":"QAP"', '"id":"' + TAG + '"'));

function classData(withBig) {
  const students = SIDS.map((id, i) => {
    const last = 'Student' + String(i + 1).padStart(2, '0');
    return {
      id,
      personId: id.replace(/^e/, 'f'),
      firstName: 'Pat',
      lastName: last,
      preferred: '',
      pronouns: '',
      studentNumber: '',
      email: '',
      dateOfBirth: '',
      designations: [],
      attendance: [],
      sortName: last + ' Pat',
    };
  });
  const quiz = (id, title) => ({ id, title, type: 'summative', scoreMode: 'points', maxPoints: 10, tagIds: [] });
  const assessments = [quiz(SMALL, 'Small Quiz'), quiz(NEW, 'New Quiz')];
  if (withBig) assessments.unshift(quiz(BIG, 'Big Test'));
  else assessments.push({ id: LEVEL, title: 'Level Check', type: 'summative', scoreMode: '', tagIds: [TAG] });
  const scores = {};
  SIDS.forEach((sid, i) => {
    scores[sid] = [];
    if (withBig)
      scores[sid].push({ id: 'big-' + i, assessmentId: BIG, tagId: null, score: 5 + (i % 5), type: 'summative' });
    if (i < 4) scores[sid].push({ id: 'small-' + i, assessmentId: SMALL, tagId: null, score: 6, type: 'summative' });
  });
  return { cid: CID, students, assessments, scores, learningMap: MAP };
}

async function seedClass(page, data, demo) {
  await page.addInitScript(
    ({ data, demo }) => {
      const { cid, students, assessments, scores, learningMap } = data;
      if (localStorage.getItem('e2e-guard-keeps-mark-seeded')) return;
      if (demo && !JSON.parse(localStorage.getItem('gb-assessments-sci8') || '[]').length) return;
      localStorage.setItem('e2e-guard-keeps-mark-seeded', '1');
      const courses = demo ? JSON.parse(localStorage.getItem('gb-courses') || '{}') : {};
      courses[cid] = { id: cid, name: 'Grade 9 Science', gradingSystem: 'proficiency', calcMethod: 'mostRecent' };
      localStorage.setItem('gb-courses', JSON.stringify(courses));
      if (!demo) localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(learningMap));
      localStorage.setItem('gb-students-' + cid, JSON.stringify(students));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify(assessments));
      localStorage.setItem('gb-scores-' + cid, JSON.stringify(scores));
    },
    { data, demo },
  );
}

function guardLines(page) {
  const lines = [];
  page.on('console', m => {
    if (m.text().includes('[GUARD]')) lines.push(m.text());
  });
  return lines;
}

async function waitForClass(page, count) {
  await page.waitForSelector('#dock-mount nav', { timeout: 10_000 });
  await page.waitForFunction(([cid, n]) => getAssessments(cid).length === n, [CID, count], { timeout: 10_000 });
}

const go = (page, path) => page.evaluate(p => window.Router.navigate(p), path);

async function openScores(page) {
  await go(page, '/gradebook?course=' + CID);
  await page.locator('[data-action="setView"][data-mode="scores"]').click();
  await expect(page.locator('#gb-data td.gb-scores-cell').first()).toBeVisible();
}

const cell = (page, aid, sid) => page.locator(`.gb-scores-cell[data-aid="${aid}"][data-sid="${sid}"]`);

async function typeInCell(page, aid, sid, digit) {
  await cell(page, aid, sid).focus();
  await expect(cell(page, aid, sid)).toHaveClass(/gb-focus/);
  await page.keyboard.press(digit);
  await expect(cell(page, aid, sid).locator('.gb-scores-input')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.gb-scores-input')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('.gb-scores-input')).toHaveCount(0);
}

// A piece's marks in the page and in the saved copy, where the app keeps it (helpers.js savedCopy).
const marks = async (page, aid) => {
  const of = blob =>
    Object.values(blob || {})
      .flat()
      .filter(e => e && e.assessmentId === aid && e.score != null)
      .map(e => e.score);
  const cache = await page.evaluate(cid => getScores(cid), CID);
  return { cache: of(cache), saved: of(await savedCopy(page, 'scores', CID)) };
};

// The outbox is shared: either tab may be the one that sends a write.
const writesOn = (pages, aid) =>
  Promise.all(
    pages.map(p =>
      p.evaluate(
        a =>
          (window.__e2eRpcLog || [])
            .filter(c => c.params && c.params.p_assessment_id === a)
            .map(c => [c.name, c.params.p_enrollment_id, c.params.p_value]),
        aid,
      ),
    ),
  ).then(lists => lists.flat());

async function expectNoBlock(page, guard) {
  expect(guard).toEqual([]);
  await expect(page.locator('#sync-toast')).toHaveCount(0);
}

// Set Everyone To Proficient on Level Check, 30 marks.
async function fillLevelCheck(page) {
  await page.bringToFront();
  await go(page, '/assignments?course=' + CID);
  const card = page.locator('#ac-' + LEVEL);
  await expect(card).toBeVisible();
  await card.locator('.assess-title').click();
  await expect(card).toHaveClass(/\bopen\b/);
  await (await cardMenuItem(card, 'confirmFillAll', '[data-score="3"]')).click();
  const ok = page.locator('.confirm-overlay #confirm-ok-btn');
  if (await ok.isVisible().catch(() => false)) await ok.click();
}

// A device that turned the saved class copies in IndexedDB off keeps them in localStorage, as before.
const copiesInLocalStorage = page => page.addInitScript(() => localStorage.setItem('fv-build-classCopiesIdb', '0'));

test('two tabs, copies in localStorage: a mark typed in a tab not yet reloaded after a fill in the other is blocked, and the fill stays', async ({
  page,
  context,
}) => {
  test.slow();
  const guardA = guardLines(page);
  await copiesInLocalStorage(page);
  await mockAuth(page);
  await seedClass(page, classData(false), false);
  await page.goto('/dashboard');
  await waitForClass(page, 3);

  const b = await context.newPage();
  const guardB = guardLines(b);
  await copiesInLocalStorage(b);
  await mockAuth(b);
  await b.goto('/gradebook?course=' + CID);
  await waitForClass(b, 3);
  // Tab B saved a moment ago, so it waits before reloading the class: here
  // it waits for the whole test, so its copy stays the stale one.
  await b.evaluate(() => (_REFRESH_QUIET_MS = 10 * 60 * 1000));
  await openScores(b);
  await typeInCell(b, NEW, SIDS[5], '7');

  // Tab A: Set Everyone To Proficient on Level Check, 30 marks.
  await fillLevelCheck(page);
  await expect.poll(async () => (await marks(page, LEVEL)).saved.length).toBe(30);
  await expectNoBlock(page, guardA);

  // Tab B, still without the fill, types a second mark. As on main, the
  // guard refuses it with the red message, and tab A's fill stays.
  await b.bringToFront();
  expect((await marks(b, LEVEL)).cache).toEqual([]);
  await typeInCell(b, NEW, SIDS[6], '8');
  await expect(b.locator('#sync-toast')).toContainText('Score save blocked');
  expect(guardB.length).toBeGreaterThan(0);
  expect((await marks(b, LEVEL)).saved).toHaveLength(30);
  await b.waitForTimeout(500);
  expect((await writesOn([page, b], NEW)).filter(w => w[1] === SIDS[6])).toEqual([]);
});

test('two tabs, copies in IndexedDB: a mark typed in a tab not yet reloaded after a fill in the other is sent, and nothing clears the fill', async ({
  page,
  context,
}) => {
  test.slow();
  const guardA = guardLines(page);
  await mockAuth(page);
  await seedClass(page, classData(false), false);
  await page.goto('/dashboard');
  await waitForClass(page, 3);

  const b = await context.newPage();
  const guardB = guardLines(b);
  await mockAuth(b);
  await b.goto('/gradebook?course=' + CID);
  await waitForClass(b, 3);
  await b.evaluate(() => (_REFRESH_QUIET_MS = 10 * 60 * 1000));
  await openScores(b);
  await typeInCell(b, NEW, SIDS[5], '7');

  // Tab A: the fill, 30 marks on the page, in its copy and sent.
  await fillLevelCheck(page);
  await expect.poll(async () => (await marks(page, LEVEL)).saved.length).toBe(30);
  await expect.poll(async () => (await writesOn([page, b], LEVEL)).length).toBe(30);
  const fill = await writesOn([page, b], LEVEL);
  await expectNoBlock(page, guardA);

  // Tab B, still without the fill, types a second mark: it is kept and sent, as the first was.
  await b.bringToFront();
  expect((await marks(b, LEVEL)).cache).toEqual([]);
  await typeInCell(b, NEW, SIDS[6], '8');
  await expect(cell(b, NEW, SIDS[6]).locator('.gb-scores-val')).toHaveText('8');
  await expect
    .poll(async () => (await writesOn([page, b], NEW)).filter(w => w[1] === SIDS[6]))
    .toEqual([['upsert_score', SIDS[6], 8]]);
  await expectNoBlock(b, guardB);
  // Neither tab sent anything on the fill since: nothing clears or changes it on the server, and tab A still shows it.
  await b.waitForTimeout(500);
  expect(fill.every(w => w[2] === 3)).toBe(true);
  expect(await writesOn([page, b], LEVEL)).toEqual(fill);
  expect((await marks(page, LEVEL)).cache).toHaveLength(30);
});

for (const mode of ['Demo Mode', 'signed in, copies in localStorage'])
  test(`${mode}: storage full during Delete Assessment, then a new mark saves and outlasts a reload`, async ({
    page,
  }) => {
    const guard = guardLines(page);
    // The saved copy's next write fails once, as when storage is full.
    await page.addInitScript(cid => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (window.__failScoresOnce && k === 'gb-scores-' + cid) {
          window.__failScoresOnce = false;
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        }
        return set.call(this, k, v);
      };
    }, CID);
    if (mode !== 'Demo Mode') {
      await copiesInLocalStorage(page);
      await mockAuth(page);
      await seedClass(page, classData(true), false);
      await page.goto('/dashboard');
    } else {
      await seedClass(page, classData(true), true);
      await page.goto('/login.html');
      await page.locator('#demo-mode-btn').click();
      await page.waitForURL(/\/dashboard/);
      await appBooted(page);
      await page.waitForFunction(() => getAssessments('sci8').length > 0);
      await page.reload();
    }
    await waitForClass(page, 3);

    await go(page, '/assignments?course=' + CID);
    const card = page.locator('#ac-' + BIG);
    await expect(card).toBeVisible();
    await card.locator('.assess-title').click();
    await expect(card).toHaveClass(/\bopen\b/);
    await page.evaluate(() => (window.__failScoresOnce = true));
    await (await cardMenuItem(card, 'deleteAssess')).click();
    await page.locator('.confirm-overlay #confirm-ok-btn').click();
    await expect(card).toHaveCount(0);
    expect(await page.evaluate(() => window.__failScoresOnce)).toBe(false);

    await openScores(page);
    await typeInCell(page, NEW, SIDS[5], '7');
    await expect(cell(page, NEW, SIDS[5]).locator('.gb-scores-val')).toHaveText('7');
    expect(await marks(page, NEW)).toEqual({ cache: [7], saved: [7] });
    expect((await marks(page, BIG)).saved).toEqual([]);
    await expectNoBlock(page, guard);

    await page.reload();
    await waitForClass(page, 2);
    await page.locator('[data-action="setView"][data-mode="scores"]').click();
    await expect(cell(page, NEW, SIDS[5]).locator('.gb-scores-val')).toHaveText('7');
    expect(await marks(page, NEW)).toEqual({ cache: [7], saved: [7] });
    expect(await marks(page, SMALL)).toEqual({ cache: [6, 6, 6, 6], saved: [6, 6, 6, 6] });
    await expectNoBlock(page, guard);
  });

test('signed in, copies in IndexedDB: the database refuses a write during Delete Assessment; the new mark is kept and sent, and the class downloads at its next opening', async ({
  page,
}) => {
  const guard = guardLines(page);
  // The cache's next write of the class's scores is refused, as when the device's storage is full.
  await page.addInitScript(cid => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const req = put.call(this, value, key);
      if (window.__failScoresOnce && Array.isArray(key) && key[0] === cid && key[1] === 'scores') {
        window.__failScoresOnce = false;
        this.transaction.abort();
      }
      return req;
    };
  }, CID);
  await mockAuth(page);
  await seedClass(page, classData(true), false);
  await page.goto('/dashboard');
  await waitForClass(page, 3);
  await expect.poll(() => classCopiesHeld(page, CID)).toMatchObject({ stamp: true });

  await go(page, '/assignments?course=' + CID);
  const card = page.locator('#ac-' + BIG);
  await expect(card).toBeVisible();
  await card.locator('.assess-title').click();
  await expect(card).toHaveClass(/\bopen\b/);
  await page.evaluate(() => (window.__failScoresOnce = true));
  await (await cardMenuItem(card, 'deleteAssess')).click();
  await page.locator('.confirm-overlay #confirm-ok-btn').click();
  await expect(card).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__failScoresOnce)).toBe(false);
  // The class's copy is dropped: nothing of it is left in the database, and its record opens nothing. No red dot.
  await expect.poll(() => classCopiesHeld(page, CID)).toEqual({ parts: [], stamp: false });
  expect(await page.evaluate(cid => _savedCopyUsable(cid), CID)).toBe(false);
  await expect(page.locator('#sync-indicator-dot')).not.toHaveClass(/error/);

  // The new mark is kept on the page and sent; the deleted work's marks are gone and not counted.
  await openScores(page);
  await typeInCell(page, NEW, SIDS[5], '7');
  await expect(cell(page, NEW, SIDS[5]).locator('.gb-scores-val')).toHaveText('7');
  expect((await marks(page, NEW)).cache).toEqual([7]);
  expect((await marks(page, BIG)).cache).toEqual([]);
  await expectNoBlock(page, guard);
  await expect
    .poll(() =>
      page.evaluate(() => window.__e2eRpcLog.filter(c => c.name === 'delete_assessment').map(c => c.params.p_id)),
    )
    .toEqual([BIG]);
  await expect.poll(() => writesOn([page], NEW)).toEqual([['upsert_score', SIDS[5], 7]]);
  await expect(page.locator('#sync-indicator-dot')).not.toHaveClass(/error/);

  // The next opening downloads the class in full: nothing is opened from the dropped copy. (This fake server keeps
  // no writes, so what the class then shows is its seed; the server proper has the delete and the mark, sent above.)
  await page.reload();
  await page.waitForSelector('#dock-mount nav', { timeout: 10_000 });
  await expect
    .poll(() =>
      page.evaluate(
        cid =>
          window.__e2eRpcLog
            .filter(c => c.name === 'get_class_bundle' && c.params.p_course_id === cid)
            .map(c => c.params.p_if_version ?? null),
        CID,
      ),
    )
    .toEqual([null]);
});
