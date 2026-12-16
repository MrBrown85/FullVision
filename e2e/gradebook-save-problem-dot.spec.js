import { test, expect } from '@playwright/test';
import {
  classCopiesHeld,
  mockAuth,
  seedCourse,
  seedStudents,
  seedAssessments,
  seedScores,
  gotoApp,
  TEST_LEARNING_MAP,
} from './helpers.js';

// A score this device can't keep is said on the sync dot only: no message,
// and the gradebook keeps showing what the teacher entered. That is the copy
// in localStorage: Demo Mode, and a device that turned the saved class copies
// in IndexedDB off (classCopiesIdb '0'). With them on, a class's scores are a
// copy of what the server holds, and a copy that cannot be kept never turns
// the dot red: the class downloads at its next opening
// (docs/plans/class-copies-indexeddb-plan.md, "Room").
test('copies in localStorage: a score the device cannot keep turns the sync dot red, with no message', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('fv-build-classCopiesIdb', '0'));
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page);
  await seedScores(page, { 'stu-001': { 'assess-001': { QAP: 3 } } });
  await gotoApp(page, '/gradebook');

  await page.evaluate(() => {
    var real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (/^gb-scores-/.test(key)) {
        var err = new Error('full');
        err.name = 'QuotaExceededError';
        throw err;
      }
      return real.call(this, key, value);
    };
  });

  const cell = page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-001"]');
  // A click opens the grader dialog; the typed editor is Edit score.
  await cell.click({ button: 'right' });
  await page.locator('.gb-ctx-item[data-ctx="editCell"]').click();
  await cell.locator('.gb-scores-input').fill('2');
  await cell.locator('.gb-scores-input').press('Enter');

  await expect(page.locator('#sync-indicator-dot')).toHaveClass(/error/);
  await expect(page.locator('#sync-indicator-dot')).toHaveAttribute('title', /storage is full/);
  await expect(page.locator('.sync-toast')).toHaveCount(0);
  await expect(cell).toContainText('2.0');
});

const CID = 'c1a55e00-0000-4000-8000-00000000d07a';
const SID = 'e0000000-0000-4000-8000-00000000d071';
const AID = 'a5500000-0000-4000-8000-00000000d07a';

test('copies in IndexedDB: a score the device cannot keep leaves the dot green, with no message, and is shown and sent', async ({
  page,
}) => {
  // The cache's writes of the class's scores are refused, as when the device's storage is full.
  await page.addInitScript(cid => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const req = put.call(this, value, key);
      if (window.__refuseScores && Array.isArray(key) && key[0] === cid && key[1] === 'scores')
        this.transaction.abort();
      return req;
    };
  }, CID);
  await mockAuth(page);
  await page.addInitScript(
    ({ cid, sid, aid, learningMap }) => {
      if (localStorage.getItem('e2e-dot-seeded')) return;
      localStorage.setItem('e2e-dot-seeded', '1');
      const student = { id: sid, personId: sid.replace(/^e/, 'f'), firstName: 'Alice', lastName: 'Anderson' };
      const quiz = { id: aid, title: 'Quiz 1', type: 'summative', scoreMode: 'points', maxPoints: 10, tagIds: [] };
      const course = { id: cid, name: 'Science 9', gradingSystem: 'proficiency', calcMethod: 'mostRecent' };
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(learningMap));
      localStorage.setItem('gb-students-' + cid, JSON.stringify([student]));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([quiz]));
      localStorage.setItem('gb-scores-' + cid, JSON.stringify({}));
    },
    { cid: CID, sid: SID, aid: AID, learningMap: TEST_LEARNING_MAP },
  );
  await gotoApp(page, '/gradebook');
  await expect.poll(() => classCopiesHeld(page, CID)).toMatchObject({ stamp: true });
  await page.evaluate(() => (window.__refuseScores = true));

  const cell = page.locator(`.gb-scores-cell[data-sid="${SID}"][data-aid="${AID}"]`);
  await cell.click({ button: 'right' });
  await page.locator('.gb-ctx-item[data-ctx="editCell"]').click();
  await cell.locator('.gb-scores-input').fill('7');
  await cell.locator('.gb-scores-input').press('Enter');

  // The class's copy is dropped (it downloads at its next opening); the dot stays green and nothing is said.
  await expect.poll(() => classCopiesHeld(page, CID)).toEqual({ parts: [], stamp: false });
  await expect(page.locator('#sync-indicator-dot')).not.toHaveClass(/error/);
  await expect(page.locator('.sync-toast')).toHaveCount(0);
  await expect(cell).toContainText('7');
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__e2eRpcLog
          .filter(c => c.name === 'upsert_score')
          .map(c => [c.params.p_enrollment_id, c.params.p_value]),
      ),
    )
    .toEqual([[SID, 7]]);
  await page.waitForTimeout(500);
  await expect(page.locator('#sync-indicator-dot')).not.toHaveClass(/error/);
});
