// What a student handed in together, in the Grader: the teacher sees every part of it, whichever two or three they are.
import { expect, test } from '@playwright/test';
import { FIRST_LINK, FIRST_SAID, handInTogether, LINK, PIECE, SAID, WHO } from './handed-in-together.js';
import { writesWords } from './made-up-words.js';
import { NO_WORKER, ON_LIVE_LAYER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { grader, openGradebook, openGrader } from './new-grader.js';

test.use(NO_WORKER);

const side = page => grader(page).getByRole('region', { name: 'Student Work' });

/** Each kind in the Grader, from the top down: the recording, then the link, then the pages and the writing. */
const SHOWN = {
  recording: page => side(page).getByRole('button', { name: 'Play', exact: true }),
  link: page => side(page).getByRole('link', { name: 'Open in a New Tab' }),
  writing: page => side(page).getByText('Heating and Cooling Curves of Water'),
  photos: page => side(page).getByRole('img', { name: 'Page 1 of 2', exact: true }),
  file: page => side(page).getByRole('button', { name: 'Download the Word File' }),
};
const isDrawn = picture => expect.poll(() => picture.evaluate(img => img.naturalWidth)).toBeGreaterThan(0);

async function open(page, ...tries) {
  await handInTogether(page, ...tries);
  await openDemo(page);
  await openGradebook(page);
  await openGrader(page, WHO, PIECE);
  await page.setViewportSize({ width: 1440, height: 900 });
}

// Every two but writing with a file: a student sends one or the other, and the later takes the earlier's place. A Word file
// comes in as writing.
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

// The class it changes is the one the live layer’s Demo Mode opens with. There is no such file on the old one.
for (const kinds of ON_LIVE_LAYER ? TOGETHER : [])
  test(`${kinds.join(' and ')} handed in together: the teacher sees each`, async ({ page }) => {
    await open(page, kinds);
    for (const kind of kinds) await expect(SHOWN[kind](page)).toBeVisible();
    if (kinds.includes('photos'))
      for (const name of ['Page 1 of 2', 'Page 2 of 2'])
        await isDrawn(side(page).getByRole('img', { name, exact: true }));
    if (kinds.includes('link')) await expect(SHOWN.link(page)).toHaveAttribute('href', LINK);
    const tops = {};
    for (const kind of kinds) tops[kind] = (await SHOWN[kind](page).boundingBox()).y;
    expect(kinds.toSorted((one, other) => tops[one] - tops[other])).toEqual(
      Object.keys(SHOWN).filter(kind => kinds.includes(kind)),
    );
  });

const transcript = page => side(page).getByRole('region', { name: 'Transcript' });
async function openTranscript(page) {
  const toggle = transcript(page).getByRole('button', { name: 'Transcript', exact: true });
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
}
/** First, or New, over the work. */
const showTry = (page, name) => grader(page).getByRole('button', { name }).first().click();

/** A first try, and the one sent once it came back. */
const TWICE = [
  [['photos'], ['photos', 'recording']],
  [['photos', 'link'], ['photos']],
  [['photos'], ['recording']],
  [['photos', 'recording'], ['photos']],
  [['recording'], ['photos']],
  [
    ['photos', 'link'],
    ['photos', 'recording'],
  ],
  [
    ['photos', 'recording'],
    ['photos', 'link', 'recording'],
  ],
];
for (const [first, second] of ON_LIVE_LAYER ? TWICE : [])
  test(`${first.join(' and ')}, then ${second.join(' and ')}: each try shows its own parts, and none of the other’s`, async ({
    page,
  }) => {
    await open(page, first, second);
    const shows = async (kinds, link, part, words) => {
      for (const kind of Object.keys(SHOWN)) await expect(SHOWN[kind](page)).toHaveCount(kinds.includes(kind) ? 1 : 0);
      if (kinds.includes('link')) await expect(SHOWN.link(page)).toHaveAttribute('href', link);
      if (!kinds.includes('recording')) return;
      await expect(side(page).getByRole('group', { name: 'Parts' })).toContainText(part);
      await openTranscript(page);
      await expect(transcript(page)).toContainText(words);
    };
    await shows(second, LINK, 'The Boundaries', SAID);
    await showTry(page, /^First ·/);
    await shows(first, FIRST_LINK, 'What Plates Are', FIRST_SAID);
    await showTry(page, /^New ·/);
    await shows(second, LINK, 'The Boundaries', SAID);
  });

if (ON_LIVE_LAYER)
  test('with a recording beside the photos, Space held moves the page and marks nothing, and a tap plays', async ({
    page,
  }) => {
    await open(page, ['photos', 'recording']);
    await grader(page).getByRole('button', { name: 'Mark Up' }).click();
    await grader(page).getByRole('button', { name: 'Pen', exact: true }).click();
    await grader(page).locator('[data-keys="card"]').first().focus();
    // The pointer goes on a page, where the pen would draw.
    await SHOWN.photos(page).evaluate(picture => picture.scrollIntoView({ block: 'start' }));
    const [pane, photo] = [await side(page).boundingBox(), await SHOWN.photos(page).boundingBox()];
    const [x, y] = [photo.x + photo.width / 2, pane.y + pane.height / 2];
    expect(y).toBeGreaterThan(photo.y);
    expect(y).toBeLessThan(photo.y + photo.height);
    const top = () => side(page).evaluate(pane => pane.scrollTop);
    const before = await top();
    await page.keyboard.down(' ');
    for (let press = 0; press < 5; press += 1) await page.keyboard.down(' ');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 10, y - 150, { steps: 6 });
    await page.mouse.up();
    await page.keyboard.up(' ');
    await expect.poll(top).toBeGreaterThan(before + 100);
    await expect(side(page).locator('[data-page] svg path')).toHaveCount(0);
    await expect(grader(page).locator('footer')).toContainText('Returned');
    await expect(SHOWN.recording(page)).toHaveCount(1);
    await page.keyboard.press(' ');
    await expect(side(page).getByRole('button', { name: 'Pause', exact: true })).toHaveCount(1);
  });

if (ON_LIVE_LAYER)
  test('a transcript made of the first try’s recording is kept with it, and the second’s stays as it was', async ({
    page,
  }) => {
    await writesWords(page);
    await open(page, ['photos', 'recording'], ['photos', 'recording']);
    await showTry(page, /^First ·/);
    await openTranscript(page);
    await expect(transcript(page)).toContainText(FIRST_SAID);
    await transcript(page).getByRole('button', { name: 'Make It Again' }).click();
    await expect(transcript(page)).toContainText('Plates move slowly.');
    await expect(transcript(page).getByRole('alert')).toHaveCount(0);
    // Read back from where it is kept.
    await openGradebook(page);
    await openGrader(page, WHO, PIECE);
    await openTranscript(page);
    await expect(transcript(page)).toContainText(SAID);
    await showTry(page, /^First ·/);
    await expect(transcript(page)).toContainText('Plates move slowly.');
    await expect(transcript(page)).not.toContainText(FIRST_SAID);
  });
