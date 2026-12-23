import { test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';
const OUT = '/private/tmp/claude-504/s/306435088245/scratchpad/look/add-work/';
const pic = (n, who = 'cece-1') => ({
  name: n,
  mimeType: n.endsWith('docx') ? '' : 'image/jpeg',
  buffer: readFileSync(`assets/sample-work/cell-lab-${who}.jpg`),
});
for (const [w, h] of [
  [1440, 900],
  [1024, 768],
  [800, 900],
  [400, 850],
])
  for (const colorScheme of ['light', 'dark'])
    test.describe(`${w} ${colorScheme}`, () => {
      test.use({ viewport: { width: w, height: h }, colorScheme });
      test('new', async ({ page }) => {
        await openDemo(page);
        await page.goto(NEW_APP + '/add-work?class=sci8&assessment=sci8a1');
        await page.locator('[data-student]').first().waitFor();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}new-empty-${w}-${colorScheme}.png` });
        const names = await page.getByRole('rowheader').allTextContents();
        const c = page.waitForEvent('filechooser');
        await page.getByRole('button', { name: 'Choose Files…', exact: true }).click();
        await (
          await c
        ).setFiles([
          pic(names[1] + '.jpg'),
          pic(names[1] + ' 2.jpg', 'fatima-2'),
          pic(names[4] + '.jpg', 'fatima-1'),
          pic('IMG_4471.jpg'),
          pic(names[2].split(' ')[0].replace(/(.)$/, '$1$1') + 'e.jpg', 'fatima-1'),
          pic('essay.docx'),
        ]);
        await page.getByText('essay.docx').waitFor();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${OUT}new-${w}-${colorScheme}.png` });
      });
      test('failed', async ({ page }) => {
        const [cid, sid, aid] = [1, 2, 3].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
        await mockAuth(page);
        await page.addInitScript(
          ([c, st, a]) => {
            window.__e2eFailReads = true;
            localStorage.setItem('gb-courses', JSON.stringify({ [c.id]: c }));
            localStorage.setItem('gb-config', JSON.stringify({ activeCourse: c.id }));
            localStorage.setItem('gb-students-' + c.id, JSON.stringify([st]));
            localStorage.setItem('gb-assessments-' + c.id, JSON.stringify([a]));
          },
          [
            { ...TEST_COURSE, id: cid },
            { ...TEST_STUDENTS[0], id: sid },
            { id: aid, title: 'Leaf Lab', date: '2026-10-20' },
          ],
        );
        await page.goto(`${NEW_APP}/add-work?class=${cid}&assessment=${aid}`);
        await page.getByRole('alert').first().waitFor();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}new-failed-${w}-${colorScheme}.png` });
      });
      test('today', async ({ page }) => {
        await page.goto('/login.html?demo=1');
        await page.waitForURL(/dashboard/);
        await page.waitForFunction(
          () => typeof AddWorkClass === 'object' && getAssessments('sci8').some(a => a.id === 'sci8a1'),
        );
        await page.waitForTimeout(1500);
        await page.evaluate(() => AddWorkClass.open('sci8', 'sci8a1'));
        await page.screenshot({ path: `${OUT}today-empty-${w}-${colorScheme}.png` });
        const names = await page.locator('.awc-row .awc-name').allTextContents();
        const c = page.waitForEvent('filechooser');
        await page.getByRole('button', { name: 'Choose Files…', exact: true }).click();
        await (
          await c
        ).setFiles([
          pic(names[1] + '.jpg'),
          pic(names[1] + ' 2.jpg', 'fatima-2'),
          pic(names[4] + '.jpg', 'fatima-1'),
          pic('IMG_4471.jpg'),
          pic(names[2].split(' ')[0].replace(/(.)$/, '$1$1') + 'e.jpg', 'fatima-1'),
          pic('essay.docx'),
        ]);
        await page.getByText('essay.docx').waitFor();
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${OUT}today-${w}-${colorScheme}.png` });
      });
    });
