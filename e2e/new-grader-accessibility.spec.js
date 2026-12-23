// The rebuilt Grader under axe, WCAG 2 A and AA, in light and dark, on each kind of work in Demo Mode.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import {
  CHECKLISTS,
  COMPETENCIES,
  COMPLETE,
  HANNAH,
  POINTS,
  RUBRIC,
  SINGLE_POINT,
  grader,
  openGrader,
  openGradebook,
  status,
} from './new-grader.js';

for (const colorScheme of ['light', 'dark'])
  test(`each kind of work has no accessibility fault, in ${colorScheme}`, async ({ page }) => {
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await openDemo(page);
    await openGradebook(page);
    const check = async what => {
      // A colour part way to its next would be read as neither.
      await page.evaluate(() => Promise.allSettled(document.getAnimations().map(each => each.finished)));
      const { violations } = await new AxeBuilder({ page })
        .include('[role=dialog]')
        .withTags(['wcag2a', 'wcag2aa'])
        .analyze();
      const found = violations.flatMap(({ id, nodes }) =>
        nodes.map(node => `${what}: ${id} ${node.target.join(' ')} ${node.failureSummary}`),
      );
      expect(found).toEqual([]);
    };
    for (const work of [RUBRIC, CHECKLISTS, SINGLE_POINT, COMPETENCIES, COMPLETE, POINTS]) {
      await openGrader(page, HANNAH, work);
      await check(work);
      await status(page, 'Late').click();
      await check(`${work}, Late`);
      await page.keyboard.press('Escape');
      await expect(grader(page)).toHaveCount(0);
    }
  });
