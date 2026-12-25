import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { HANNAH, RUBRIC, cell, foot, grader, level, nameShown, openGradebook } from './new-grader.js';
test.use({ bypassCSP: true });
for (const basis of ['as built', 'row 56'])
  for (const [width, height] of [
    [400, 720],
    [400, 500],
    [400, 400],
  ])
    test(`foot ${basis} ${width} ${height}`, async ({ page }) => {
      await openDemo(page);
      await openGradebook(page);
      await (await cell(page, HANNAH, RUBRIC)).dispatchEvent('click');
      await expect(nameShown(page)).toHaveText(HANNAH);
      await page.setViewportSize({ width, height });
      if (basis !== 'as built')
        await page.addStyleTag({
          content: '@container (width < 559px) { [class*="_row_"][data-returns] { min-height: 56px !important } }',
        });
      const box = () =>
        grader(page)
          .locator('h3')
          .first()
          .evaluate(h => {
            let s = h;
            while (s && getComputedStyle(s).overflowY !== 'auto') s = s.parentElement;
            return (
              s && {
                top: s.scrollTop,
                of: s.scrollHeight - s.clientHeight,
                h3: h.getBoundingClientRect().top,
                basis: getComputedStyle(s).flexBasis,
                cls: s.className,
              }
            );
          });
      await grader(page)
        .locator('h3')
        .first()
        .evaluate(h => {
          let s = h;
          while (getComputedStyle(s).overflowY !== 'auto') s = s.parentElement;
          s.scrollTop = 1e6;
        });
      await page.waitForTimeout(400);
      const was = await box();
      await level(page, 'Variable Identification', 'Emerging').dispatchEvent('click');
      await expect(foot(page)).toContainText('Saved. Not returned yet.');
      await page.waitForTimeout(300);
      console.log(
        'LOOK',
        test.info().project.name,
        basis,
        width,
        height,
        JSON.stringify(was),
        '->',
        JSON.stringify(await box()),
      );
    });
