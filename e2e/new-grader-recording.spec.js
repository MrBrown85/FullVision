// A recording in the new Grader: played, commented on at a moment, and sent as a link. Demo Mode's short samples.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { card, grader, level, openGradebook, openGrader } from './new-grader.js';

const [PRIYA, LIAM, PIECE] = ['Priya Kaur', 'Liam Chen', 'Plate Tectonics Presentation'];
const [ANALYSIS, PRESENT] = ['Critical Analysis', 'Presentation'];
const side = page => grader(page).getByRole('region', { name: 'Student Work' });
const press = (page, name) => side(page).getByRole('button', { name, exact: true });
const line = (page, time) =>
  side(page)
    .locator('[data-moment]')
    .filter({ has: page.getByText(time, { exact: true }) });

test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });

/** The comments kept on one student's recording. */
const kept = (page, last) =>
  page.evaluate(name => {
    const { id } = JSON.parse(localStorage.getItem('gb-students-sci8')).find(each => each.lastName === name);
    const { items } = JSON.parse(localStorage.getItem('gb-student-recordings-sci8'));
    return items.find(each => each.sid === id && each.aid === 'sci8a5').comments.map(({ at, text }) => [at, text]);
  }, last);
/** Where it is, in seconds. */
const at = async page => {
  const [, minutes, seconds] = /(\d+):(\d\d) \//.exec(await side(page).innerText());
  return Number(minutes) * 60 + Number(seconds);
};

const open = async (page, who) => {
  await openDemo(page);
  await openGradebook(page);
  await openGrader(page, who, PIECE);
  await page.setViewportSize({ width: 1440, height: 900 });
};

test('it plays, and a comment or a level is kept at its moment, and nobody else’s (J1 J7 J8 J21–J28 J30)', async ({
  page,
}) => {
  await open(page, PRIYA);
  await expect(grader(page).getByRole('button', { name: /^Recording · 0:22 · 2 Parts · / })).toBeVisible();
  const had = await kept(page, 'Kaur');

  await page.keyboard.press(' ');
  await expect(press(page, 'Pause')).toBeVisible();
  await expect.poll(() => at(page)).toBeGreaterThan(0);
  // A level picked as it plays marks its moment on the criterion.
  await level(page, ANALYSIS, 'Proficient').click();
  await expect(card(page, ANALYSIS).getByRole('button', { name: /^Play the recording at 0:0/ })).toBeVisible();
  await press(page, 'Pause').click();
  await side(page)
    .getByRole('button', { name: /The Boundaries/ })
    .click();
  await expect.poll(() => at(page)).toBeGreaterThanOrEqual(11);
  await press(page, 'Pause').click();

  // Escape makes none. Then one, with its criterion, saved a moment after the last key.
  const start = had.length + 1;
  await expect.poll(async () => (await kept(page, 'Kaur')).length).toBe(start);
  await page.keyboard.press('c');
  const criteria = page.getByRole('listbox', { name: 'Tag a Criterion' });
  await expect(criteria).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(criteria).toHaveCount(0);
  expect((await kept(page, 'Kaur')).length).toBe(start);
  await page.keyboard.press('c');
  await criteria.getByRole('option', { name: PRESENT }).click();
  await page.keyboard.type('Say <b>why</b> 1, 2');
  await expect.poll(async () => (await kept(page, 'Kaur')).map(([, text]) => text)).toContain('Say <b>why</b> 1, 2');
  expect(had.every(([, text]) => text)).toBe(true);

  await line(page, '0:06')
    .getByRole('button', { name: /^Delete/ })
    .click();
  await expect.poll(async () => (await kept(page, 'Kaur')).map(([time]) => time)).not.toContain(6000);
  expect(await kept(page, 'Chen')).toEqual([]);
});

test('a link opens in a tab of its own, and takes a comment at a time typed in (J32 J33)', async ({ page }) => {
  await open(page, LIAM);
  await expect(side(page).getByRole('link', { name: 'Open in a New Tab' })).toHaveAttribute(
    'href',
    'https://example.org/liam-plate-model',
  );
  await side(page).getByRole('textbox', { name: 'At', exact: true }).fill('two');
  await side(page).getByRole('textbox', { name: 'Comment', exact: true }).fill('Louder here.');
  await press(page, 'Add').click();
  await expect(side(page).getByRole('alert')).toHaveText('Type a time like 2:14.');
  await side(page).getByRole('textbox', { name: 'At', exact: true }).fill('2:14');
  await press(page, 'Add').click();
  await expect.poll(() => kept(page, 'Chen')).toEqual([[134_000, 'Louder here.']]);
});
