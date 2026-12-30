// Grading in a card on the rebuilt Assignments page, and what else a card and a folder save. Each test names the lines of
// docs/plans/assignments-parity.md it holds. What a level or a status does is held by the Grader's own specs.
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';

const card = (page, title) => page.getByRole('article', { name: title, exact: true });
const opener = (page, title) => card(page, title).getByRole('button', { name: title, exact: true });
const message = page => page.getByRole('alert');
const choose = async (page, title, ...lines) => {
  await opener(page, title).hover(); // a closed card's buttons come up under the pointer
  await card(page, title)
    .getByRole('button', { name: `More for ${title}` })
    .click();
  for (const name of lines) await page.getByRole('menuitem', { name, exact: true }).click();
};
const nav = (page, name) => page.getByRole('navigation').getByRole('link', { name, exact: true });
/** What this device holds of the class. */
const held = (page, part) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), `gb-${part}-sci8`);

const QUIZ = 'Cell Structure Quiz';
const RUBRIC = 'Cell Microscope Lab';

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Assignments').click();
  await expect(page.getByRole('article').first()).toBeVisible();
});

test('points save as a box is left, a score past the limit doesn’t, and N marks Missing and goes on (G8 G10 G11 G13 G14)', async ({
  page,
}) => {
  await opener(page, QUIZ).click();
  const scores = card(page, QUIZ).getByRole('textbox', { name: /^Score for/ });
  const [first, second] = [scores.nth(0), scores.nth(1)];
  await first.fill('6.5');
  await expect(card(page, QUIZ).getByText('65%', { exact: true })).toBeVisible();
  await first.press('Enter');
  await expect(second).toBeFocused();
  await expect(first).toHaveValue('6.5');
  await second.fill('155');
  await second.press('Enter');
  await expect(message(page)).toContainText('155 was not saved. This is out of 10');
  const unmarked = await second.inputValue();
  expect(unmarked).not.toBe('155');
  await second.focus();
  await second.press('n');
  await expect(second).toBeDisabled();
  await expect(card(page, QUIZ).getByText('2 Missing')).toBeVisible();
  await page.reload();
  await opener(page, QUIZ).click();
  await expect(first).toHaveValue('6.5');
  await expect(second).toBeDisabled();
});

test('a score and a comment still being typed are saved when Back, or a link, takes the page away (G11 G28)', async ({
  page,
}) => {
  await opener(page, QUIZ).click();
  const score = card(page, QUIZ)
    .getByRole('textbox', { name: /^Score for/ })
    .first();
  const comment = card(page, QUIZ)
    .getByRole('textbox', { name: /^Overall comment/ })
    .first();
  // As Back does: the page goes with the cursor still in the box.
  const leave = async () => {
    await nav(page, 'Dashboard').evaluate(link => link.click());
    await expect(page.getByRole('article').first()).toBeHidden();
    await nav(page, 'Assignments').click();
    await opener(page, QUIZ).click();
  };
  await score.fill('6.5');
  await leave();
  await expect(score).toHaveValue('6.5');
  await comment.fill('Label each part.');
  await leave();
  await expect(comment).toHaveValue('Label each part.');
});

test('a level saves by key and by click, the same one again clears it with Undo, and Fill Row has Undo (G21 G22 G24)', async ({
  page,
}) => {
  await opener(page, RUBRIC).click();
  const block = card(page, RUBRIC).locator('section').first();
  const rows = block.locator('[data-row]');
  const chosen = row => row.getByRole('button', { pressed: true }).filter({ hasText: /[A-Z][a-z]+ing|Proficient/ });
  await rows.nth(0).focus();
  await page.keyboard.press('2');
  await expect(chosen(rows.nth(0))).toHaveText('Developing');
  await expect(rows.nth(1)).toBeFocused();
  await rows.nth(0).getByRole('button', { name: 'Developing', exact: true }).click();
  await expect(chosen(rows.nth(0))).toHaveCount(0);
  await message(page).getByRole('button', { name: 'Undo' }).click();
  await expect(chosen(rows.nth(0))).toHaveText('Developing');

  await block.getByRole('button', { name: 'Set this student’s levels' }).click();
  await page.getByRole('menuitem', { name: 'Emerging' }).click();
  for (const row of await rows.all()) await expect(chosen(row)).toHaveText('Emerging');
  await message(page).getByRole('button', { name: 'Undo' }).click();
  await expect(chosen(rows.nth(0))).toHaveText('Developing');
});

test('a block’s Return can be undone before it goes, and a card’s asks and names who (H5 H6 H12)', async ({ page }) => {
  const LAB = 'Light Refraction Lab';
  await opener(page, LAB).click();
  const give = card(page, LAB)
    .getByRole('button', { name: /^Return, / })
    .first();
  await give.click();
  await expect(message(page)).toContainText('Returning to ');
  await message(page).getByRole('button', { name: 'Undo' }).click();
  await expect(give).toBeEnabled();
  const all = card(page, LAB).getByRole('button', { name: /^Return \d+ Graded/ });
  const count = Number((await all.textContent()).match(/\d+/)[0]);
  await all.click();
  const box = page.getByRole('alertdialog');
  await expect(box).toContainText(count === 1 ? 'Return 1 Grade' : `Return ${count} Grades Now?`);
  await box.getByRole('button', { name: `Return ${count} Graded` }).click();
  await expect(all).toHaveCount(0);
  await expect(card(page, LAB).getByText('To Return')).toHaveCount(0);
});

test('one student’s rubric work says it isn’t returned, returns in a click, and says what they still see (H20 H21)', async ({
  page,
}) => {
  const LAB = 'Light Refraction Lab';
  await page
    .getByRole('complementary', { name: 'Student roster' })
    .getByRole('listitem')
    .filter({ hasText: 'Maya' })
    .click();
  const lab = card(page, LAB);
  await expect(lab).toContainText('Saved. Not returned yet.');
  await lab.getByRole('button', { name: 'Return', exact: true }).click();
  await expect(lab).not.toContainText('Not returned yet.');
  await page.reload();
  await page
    .getByRole('complementary', { name: 'Student roster' })
    .getByRole('listitem')
    .filter({ hasText: 'Maya' })
    .click();
  await expect(lab).toContainText('Returned');
  const row = lab.locator('[data-row]').first();
  await row
    .getByRole('button', { pressed: false })
    .filter({ hasText: /ing$|Proficient/ })
    .first()
    .click();
  await expect(lab).toContainText('Saved. Not returned yet.');
  await expect(lab).toContainText('Maya still sees the grade you returned');
});

test('one student’s Return on pair or group rubric work asks, naming the partner, and gives both (H22)', async ({
  page,
}) => {
  const lab = card(page, 'Light Refraction Lab');
  const pick = name =>
    page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').filter({ hasText: name }).click();
  await pick('Aiden');
  const row = lab.locator('[data-row]').first();
  await row.getByRole('button', { name: 'Developing', exact: true }).click();
  await expect(lab).toContainText('Saved. Not returned yet.');
  await lab.getByRole('button', { name: 'Return', exact: true }).click();
  const ask = page.getByRole('alertdialog');
  await expect(ask).toContainText(/Aiden.*Olivia/);
  await ask.getByRole('button', { name: 'Cancel' }).click();
  await expect(lab).toContainText('Saved. Not returned yet.');
  await lab.getByRole('button', { name: 'Return', exact: true }).click();
  await ask.getByRole('button', { name: 'Return 2 Graded' }).click();
  await expect(lab).not.toContainText('Not returned yet.');
  await pick('Olivia');
  await expect(lab).toContainText('Returned');
  await expect(lab).not.toContainText('Not returned yet.');
});

test('⌘Z takes a fill back while its message is up (G20)', async ({ page }) => {
  await opener(page, RUBRIC).click();
  const scores = async () => JSON.stringify((await held(page, 'scores')) ?? {});
  const before = await scores();
  const block = card(page, RUBRIC).locator('section').first();
  const fill = async () => {
    await block.getByRole('button', { name: 'Set this student’s levels' }).click();
    await page.getByRole('menuitem', { name: 'Emerging' }).click();
    await expect(message(page)).toContainText('Row filled');
  };
  await fill();
  expect(await scores()).not.toBe(before);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(message(page)).toHaveCount(0);
  const levels = text =>
    Object.values(JSON.parse(text))
      .flat()
      .map(({ assessmentId, tagId, score }) => [assessmentId, tagId, score].join())
      .sort();
  await expect.poll(async () => levels(await scores())).toEqual(levels(before));
});

test('Show keeps only its work, what is graded stays listed, and one student is every card’s (C13 C18 C20 G2 G3)', async ({
  page,
}) => {
  const everything = await page.getByRole('article').count();
  const show = page.getByRole('group', { name: 'Show', exact: true });
  await show.getByRole('button', { name: /^To Grade/ }).click();
  const waiting = await page.getByRole('article').count();
  expect(waiting).toBeGreaterThan(0);
  expect(waiting).toBeLessThan(everything);
  await show.getByRole('button', { name: /^To Grade/ }).click();
  await expect(page.getByRole('article')).toHaveCount(everything);

  await page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem').nth(2).click();
  await expect(page.getByText(/^Grading: /)).toBeVisible();
  await expect(opener(page, QUIZ)).toHaveAttribute('aria-expanded', 'true');
  await expect(card(page, QUIZ).getByRole('textbox', { name: /^Score for/ })).toHaveCount(1);
  await page.getByRole('button', { name: 'Show All Students' }).click();
  await expect(opener(page, QUIZ)).toHaveAttribute('aria-expanded', 'false');
});

test('a Draft is assigned from its card, and unassigned again while nothing is on it (E16 M5)', async ({ page }) => {
  const DRAFT = 'Data Patterns Quick Check';
  const find = async () => (await held(page, 'assessments')).find(({ title }) => title === DRAFT);
  expect((await find()).isDraft).toBe(true);
  await opener(page, DRAFT).click();
  await card(page, DRAFT)
    .getByRole('button', { name: `Assign ${DRAFT}` })
    .click();
  await expect.poll(async () => (await find()).isDraft).toBeFalsy();
  await choose(page, DRAFT, 'Unassign');
  await expect.poll(async () => (await find()).isDraft).toBe(true);
});

test('a module’s name still being typed is saved when Back takes the page away (F2)', async ({ page }) => {
  const name = page.getByRole('textbox', { name: 'Module name' }).first();
  await name.fill('Living Things');
  await page.goBack();
  await expect(page.getByRole('article').first()).toBeHidden();
  await nav(page, 'Assignments').click();
  await expect(name).toHaveValue('Living Things');
});

test('a card moves by its grip and by its menu, and a module is made and named (F2 F5 F13 F15)', async ({ page }) => {
  await page.getByRole('button', { name: '+ Add Module' }).click();
  const name = page.getByRole('textbox', { name: 'Module name' }).last();
  await expect(name).toBeFocused();
  await page.keyboard.type('Space');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await held(page, 'modules')).at(-1).name).toBe('Space');
  await choose(page, QUIZ, 'Move To…', 'Space');
  const space = (await held(page, 'modules')).at(-1).id;
  await expect(page.locator(`[data-folder="${space}"]`).getByRole('article')).toHaveCount(1);

  const [from, to] = ['Body Systems Quiz', 'Disease Research Poster'];
  const grip = card(page, from).getByTitle('Drag to reorder');
  await grip.scrollIntoViewIfNeeded();
  const [a, b] = [await grip.boundingBox(), await card(page, to).boundingBox()];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + 80, b.y + b.height - 6, { steps: 8 });
  await page.mouse.up();
  const titles = page.locator('[data-folder]').first().getByRole('article');
  await expect
    .poll(async () => titles.evaluateAll(list => list.map(each => each.getAttribute('aria-label'))))
    .toEqual(expect.arrayContaining([from, to]));
  const order = await titles.evaluateAll(list => list.map(each => each.getAttribute('aria-label')));
  expect(order.indexOf(from)).toBe(order.indexOf(to) + 1);
});

test('two loose cards held together make a module, and a module’s grip changes their order (F16 F17)', async ({
  page,
}) => {
  const modules = async () => (await held(page, 'modules')).map(({ name }) => name);
  const before = await modules();
  const loose = page.locator('[data-folder]').last().getByRole('article');
  const names = await loose.evaluateAll(list => list.slice(0, 2).map(each => each.getAttribute('aria-label')));
  const drag = async (grip, to, hold) => {
    await to.scrollIntoViewIfNeeded();
    const [a, b] = [await grip.boundingBox(), await to.boundingBox()];
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(b.x + 200, b.y + b.height / 2, { steps: 10 });
    if (hold) await page.waitForTimeout(500); // held over it, which is what makes the module
    await page.mouse.up();
  };
  await drag(card(page, names[0]).getByTitle('Drag to reorder'), card(page, names[1]), true);
  await expect.poll(async () => (await modules()).length).toBe(before.length + 1);
  await expect(page.getByRole('textbox', { name: 'Module name' }).last()).toBeFocused();
  const made = (await held(page, 'modules')).at(-1).id;
  const inIt = (await held(page, 'assessments')).filter(({ moduleId }) => moduleId === made).map(({ title }) => title);
  expect(inIt.sort()).toEqual([...names].sort());
  await page.keyboard.press('Enter');

  const folders = page.locator('[data-folder]');
  const shown = () => folders.evaluateAll(list => list.map(each => each.dataset.folder));
  const [first, second] = await shown();
  // Closed, both are in view.
  for (const at of [0, 1]) await folders.nth(at).locator('[aria-expanded="true"]').first().click();
  await expect(folders.locator('[inert]')).toHaveCount(0); // folded away, so they are measured where they stay
  await folders.nth(0).scrollIntoViewIfNeeded();
  const at = await folders.nth(0).getByTitle('Drag to reorder').first().boundingBox();
  const over = await folders.nth(1).boundingBox();
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + 40, over.y + over.height * 0.8, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await shown()).slice(0, 2)).toEqual([second, first]);
  await page.reload();
  await expect.poll(async () => (await shown()).slice(0, 2)).toEqual([second, first]);
});

test('the + on a student’s work takes files and a link as that student’s work, and nobody else’s (G38)', async ({
  page,
}) => {
  const LAB = 'Cell Microscope Lab';
  const { id } = (await held(page, 'assessments')).find(({ title }) => title === LAB);
  const sent = async () =>
    (await held(page, 'student-work')).submissions
      .filter(each => each.assessment_id === id && each.state === 'sent')
      .map(({ enrollment_id: who, sent_by: by, files, links }) => [
        who,
        by,
        files.length,
        (links ?? []).map(l => l.url),
      ]);
  const before = await sent();
  await opener(page, LAB).click();
  const plus = card(page, LAB).getByRole('button', { name: /^Attach Work for / });
  const [first, second] = await plus.evaluateAll(all => all.slice(0, 2).map(each => each.getAttribute('aria-label')));
  const student = async label => {
    const name = label.replace('Attach Work for ', '');
    return (await held(page, 'students')).find(({ firstName, preferred }) => (preferred || firstName) === name).id;
  };
  const [one, two] = [await student(first), await student(second)];
  const choose = async (label, line) => {
    await card(page, LAB).getByRole('button', { name: label, exact: true }).click();
    await page.getByRole('menuitem', { name: line }).click();
  };
  const picker = page.waitForEvent('filechooser');
  await choose(first, 'Image or PDF…');
  await (await picker).setFiles(['assets/sample-work/cell-lab-cece-1.jpg', 'assets/sample-work/cell-lab-cece-1.jpg']);
  // As stored: the two photos just chosen, under this student, by the teacher.
  const photos = [one, 'teacher', 2, []];
  await expect.poll(sent).toEqual([...before, photos]);
  await choose(second, 'Link…');
  const form = page.getByRole('form', { name: /^Attach a Link for / });
  await form.getByLabel('Web Address').fill('not an address');
  await form.getByRole('button', { name: 'Add Link' }).click();
  await expect(form.getByRole('status')).not.toBeEmpty();
  await form.getByLabel('Web Address').fill('https://www.example.com/cells');
  await form.getByRole('button', { name: 'Add Link' }).click();
  // The address as it was typed, under the second student.
  const both = [...before, photos, [two, 'teacher', 0, ['https://www.example.com/cells']]];
  await expect.poll(sent).toEqual(both);
  await page.reload();
  expect(await sent()).toEqual(both);
});

test('a chosen + is as plain with the pointer on it as without', async ({ page }) => {
  await opener(page, RUBRIC).click();
  const bar = card(page, RUBRIC)
    .locator('section')
    .first()
    .getByRole('group')
    .filter({ hasText: 'Proficient' })
    .first();
  const pick = bar.getByRole('button', { name: /Proficient$/ }).first();
  if ((await pick.getAttribute('aria-pressed')) !== 'true') await pick.click();
  const plus = bar.getByRole('button', { name: 'High Proficient' });
  if ((await plus.getAttribute('aria-pressed')) !== 'true') await plus.click();
  await expect(plus).toHaveAttribute('aria-pressed', 'true');
  const colours = () => plus.evaluate(each => [getComputedStyle(each).backgroundColor, getComputedStyle(each).color]);
  await page.mouse.move(0, 0);
  const without = await colours();
  await plus.hover();
  expect(await colours()).toEqual(without);
});

test('on Complete/Incomplete work, each heading starts where its column does', async ({ page }) => {
  const title = 'Lab Safety Contract';
  await opener(page, title).click();
  const row = card(page, title).locator('[data-row]').first();
  const headings = row.locator('xpath=preceding-sibling::*[@aria-hidden="true"]');
  const starts = parts => parts.evaluateAll(all => all.map(each => Math.round(each.getBoundingClientRect().left)));
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(headings).toBeVisible();
    const under = await starts(row.locator('> *'));
    expect(under).toHaveLength(4);
    expect(await starts(headings.locator('> *'))).toEqual(under);
  }
});
