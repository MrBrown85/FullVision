// What a student handed in together, in the Grader: the teacher sees every part of it, whichever two or three they are.
import { expect, test } from '@playwright/test';
import { handInTogether, LINK, PIECE, WHO } from './handed-in-together.js';
import { NO_WORKER, ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { grader, openGradebook, openGrader } from './new-grader.js';

test.skip(!ON_LIVE_LAYER, 'It changes the class the live layer’s Demo Mode opens with');
test.use(NO_WORKER);

const side = page => grader(page).getByRole('region', { name: 'Student Work' });

/** What the teacher sees of each kind. */
const SEEN = {
  writing: page => expect(side(page)).toContainText('Heating and Cooling Curves of Water'),
  photos: async page => {
    for (const name of ['Page 1 of 2', 'Page 2 of 2']) {
      const picture = side(page).getByRole('img', { name, exact: true });
      await expect(picture).toBeVisible();
      await expect.poll(() => picture.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    }
  },
  file: page => expect(side(page).getByRole('button', { name: 'Download the Word File' })).toBeVisible(),
  link: page => expect(side(page).getByRole('link', { name: 'Open in a New Tab' })).toHaveAttribute('href', LINK),
  recording: page => expect(side(page).getByRole('button', { name: 'Play', exact: true })).toBeVisible(),
};

const TOGETHER = [
  ['writing', 'photos'],
  ['writing', 'link'],
  ['writing', 'recording'],
  ['photos', 'file'],
  ['photos', 'link'],
  ['photos', 'recording'],
  ['file', 'link'],
  ['file', 'recording'],
  ['link', 'recording'],
  ['writing', 'photos', 'link'],
  ['writing', 'photos', 'recording'],
  ['photos', 'link', 'recording'],
];

for (const kinds of TOGETHER)
  test(`${kinds.join(' and ')} handed in together: the teacher sees each`, async ({ page }) => {
    await handInTogether(page, kinds);
    await openDemo(page);
    await openGradebook(page);
    await openGrader(page, WHO, PIECE);
    await page.setViewportSize({ width: 1440, height: 900 });
    for (const kind of kinds) await SEEN[kind](page);
  });
