import { test, expect } from '@playwright/test';
import { mockAuth, TEST_LEARNING_MAP } from './helpers.js';

/* The saved class copies in IndexedDB (docs/plans/class-copies-indexeddb-plan.md, slice B), on the phone: a class with no
   saved copy whose load fails offline shows the plain sentence on every tab, never "No Students". Tests only. */

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const CID = 'c1a55e00-0000-4000-8000-0000000c0b3e';

test('offline with no saved copy, the phone shows the sentence on every tab, not an empty class', async ({ page }) => {
  await mockAuth(page);
  await page.addInitScript(
    ({ cid, learningMap }) => {
      localStorage.setItem('fv-build-classCopiesIdb', '1');
      window.__e2eFailReads = true;
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      if (localStorage.getItem('e2e-phone-seeded')) return;
      localStorage.setItem('e2e-phone-seeded', '1');
      const course = { id: cid, name: 'Grade 9 Science', gradingSystem: 'proficiency', calcMethod: 'mostRecent' };
      localStorage.setItem('gb-courses', JSON.stringify({ [cid]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: cid }));
      localStorage.setItem('gb-learningMaps-' + cid, JSON.stringify(learningMap));
      localStorage.setItem('gb-students-' + cid, JSON.stringify([]));
    },
    { cid: CID, learningMap: TEST_LEARNING_MAP },
  );
  await page.goto('/teacher-mobile/');
  const sentence = 'This class needs a connection to open the first time after the update.';
  await expect(page.locator('#m-screen-class-state .m-empty-subtitle')).toHaveText(sentence);
  for (const tab of ['observe', 'grade', 'students']) {
    await page.locator(`#m-tab-bar [data-tab="${tab}"]`).click();
    await expect(page.locator('#m-screen-class-state .m-empty-subtitle')).toHaveText(sentence);
  }
  await expect(page.getByText('No Students')).toHaveCount(0);
});
