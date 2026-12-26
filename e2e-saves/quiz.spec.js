// A quiz from end to end, as a class uses one: the teacher makes it in the new web app, two students take it on their own
// phones, the teacher marks the written answers and returns it, each student reads their own result, and the teacher
// prints the scores. Every step goes through one real database, so what one side saves is what the other side is shown.
import { expect, test } from './saves.js';
import { openStudent } from './student.js';

const ADA = {
  first: 'Ada',
  name: 'Ada Birch',
  number: '9000001',
  points: 2,
  total: 3,
  comment: 'A full reason.',
  overall: 'Ready for the lab.',
};
const BEN = {
  first: 'Ben',
  name: 'Ben Cedar',
  number: '9000002',
  points: 1,
  total: 1,
  comment: 'Say what gets less.',
  overall: 'Read page 40 again.',
};

const editor = (page, n) => page.getByRole('group', { name: `Question ${n}`, exact: true });
const prompt = (page, n) => editor(page, n).getByRole('textbox', { name: 'Question', exact: true });
const button = (within, name) => within.getByRole('button', { name, exact: true });
const card = (page, words) => page.locator('.sp-quiz-q').filter({ hasText: words });
const openLearning = async phone => {
  await phone.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
  await expect(phone.locator('.sp-ml-work')).toBeAttached();
};
const learned = (phone, title) => phone.locator('.sp-ml-row').filter({ hasText: title });

test('a quiz is made, taken, marked, returned, read by each student and printed', async ({
  page,
  database,
  browser,
}, info) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  let at = 0;
  const picture = async (of, name) => {
    await of.waitForTimeout(500);
    await of.screenshot({ path: info.outputPath(`${++at}-${name}.png`) });
  };
  const title = `Circuits Quiz ${Date.now().toString(36)}`;

  await test.step('the teacher makes it', async () => {
    await page.goto(`/assignments/new?course=${database.course}&quiz=1`);
    await expect(prompt(page, 1)).toBeVisible();
    await page.getByLabel('Assignment Title').fill(title);
    await page.getByRole('combobox', { name: /Category/ }).selectOption({ label: 'Class Work' });
    await button(page, 'Points').click();
    await prompt(page, 1).fill('What pushes current around a circuit?');
    await editor(page, 1).getByRole('textbox', { name: 'Choice A' }).fill('Voltage');
    await editor(page, 1).getByRole('textbox', { name: 'Choice B' }).fill('Resistance');
    await editor(page, 1).getByRole('radio', { name: 'Right answer: Voltage' }).click();
    const add = page.getByRole('group', { name: 'Add Question' });
    await button(add, 'Text').click();
    await prompt(page, 2).fill('Explain why the bulb dims.');
    await button(editor(page, 2), 'One point more').click();
    await picture(page, 'made');
    await button(page, 'Create Assessment').click();
    await expect.poll(() => database.rows('assessment', { title })).toHaveLength(1);
  });
  const { id } = await database.only('assessment', { title });

  const phones = {};
  await test.step('two students take it on their own phones', async () => {
    for (const [who, pick, words] of [
      [ADA, 'Voltage', 'More resistance leaves less current.'],
      [BEN, 'Resistance', 'It is tired.'],
    ]) {
      const phone = await openStudent(browser, database, who);
      phones[who.first] = phone;
      await phone.locator('[data-segment="upcoming"]').click();
      await phone.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
      await expect(phone.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await card(phone, 'What pushes current').getByText(pick, { exact: true }).click();
      await card(phone, 'Explain why').locator('textarea').fill(words);
      await expect(phone.locator('#sp-quiz-count')).toHaveText('2 of 2 answered');
      await picture(phone, `${who.first}-answered`);
      await phone.locator('[data-act="quiz-send-ask"]').click();
      await phone.locator('[data-act="quiz-send"]').click();
      await expect(phone.locator('#sp-quiz-sent')).toBeVisible();
    }
  });

  await test.step('the teacher marks the written answers and returns the quiz', async () => {
    await page.goto(`/quizzes?course=${database.course}&open=${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    for (const { first, points, comment, overall } of [ADA, BEN]) {
      await page
        .getByRole('list', { name: 'Students' })
        .getByRole('button', { name: new RegExp(`^${first}`) })
        .click();
      await page.getByRole('button', { name: 'Assess Question 2' }).click();
      await page.keyboard.type(String(points));
      await page.keyboard.press('Enter');
      await button(page, 'Add a Comment for Question 2').click();
      await expect(page.getByRole('textbox', { name: `Comment for ${first} on Question 2` })).toBeFocused();
      await page.keyboard.type(comment);
      await page.getByRole('textbox', { name: 'Overall Comment' }).fill(overall);
    }
    await picture(page, 'marked');
    await page.getByRole('button', { name: /^Confirm \d+ Students$/ }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: /^Confirm/ })
      .click();
    // Graded, and not yet a student's to see: not on their screen, and not in what their phone is sent.
    await expect(button(page, 'Return 2 Graded')).toBeVisible();
    const phone = phones[ADA.first];
    const sent = phone.waitForResponse(answer => answer.request().postData()?.includes('"route":"page"'));
    await phone.reload();
    const held = await (await sent).text();
    expect(held).toContain(title);
    expect(held).not.toContain(ADA.overall);
    await openLearning(phone);
    await expect(learned(phone, title)).toHaveCount(0);
    await button(page, 'Return 2 Graded').click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Return 2 Graded' }).click();
    await expect(button(page, 'Return 2 Graded')).toHaveCount(0);
  });

  await test.step('each student reads their own result', async () => {
    for (const [who, other] of [
      [ADA, BEN],
      [BEN, ADA],
    ]) {
      const phone = phones[who.first];
      await phone.reload();
      await openLearning(phone);
      await learned(phone, title).click();
      await phone.locator('[data-act="quiz-open"]').locator('visible=true').first().click();
      await expect(phone.locator('.sp-quiz-top')).toContainText(`${who.total} / 3`);
      await expect(phone.locator('.sp-quiz')).toContainText(who.comment);
      await expect(phone.locator('.sp-quiz')).not.toContainText(other.comment);
      await picture(phone, `${who.first}-result`);
    }
  });

  await test.step('the teacher prints the results', async () => {
    await page.goto(`/assignments?course=${database.course}&open=${id}`);
    await page.evaluate(() => {
      window.print = () => {
        document.documentElement.dataset.printing = document.title;
      };
    });
    await page.getByText(title).first().hover();
    await button(page, `More for ${title}`).click();
    await page.getByRole('menuitem', { name: 'Print Scores' }).click();
    const box = page.getByRole('dialog', { name: /^Print/ });
    await expect(box).toBeVisible();
    await picture(page, 'print');
    await box.getByRole('button', { name: 'Print 4 Pages' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-printing', /./);
    const words = await page.locator('body > [data-measured]').innerText();
    // The class's sheets in their order; the two who didn't write it have no score.
    const [adas, bens, others] = ['Ada Birch', 'Ben Cedar', 'Cleo Dale'].map((name, n, all) =>
      words.slice(words.indexOf(name), n + 1 < all.length ? words.indexOf(all[n + 1]) : undefined),
    );
    for (const [sheet, who, other] of [
      [adas, ADA, BEN],
      [bens, BEN, ADA],
    ]) {
      expect(sheet).toContain(`${who.total} / 3`);
      expect(sheet).toContain(who.overall);
      expect(sheet).not.toContain(other.overall);
    }
    expect(others).toContain('Dev Elm');
    expect(others).not.toMatch(/\d \/ 3/);
  });
  for (const phone of Object.values(phones)) await phone.context().close();
});
