// A reflection from end to end, as a class uses one: the teacher writes the questions in the new web app and turns them
// on, two students answer on their own phones, and the teacher reads who answered and what each one said. Every step goes
// through one real database, so what one side saves is what the other side is shown.
import { expect, test } from './saves.js';
import { openStudent } from './student.js';

const ADA = { first: 'Ada', number: '9000001', pick: 'Labs', step: '5', words: 'I fixed the circuit by myself.' };
const BEN = { first: 'Ben', number: '9000002', pick: 'Notes', step: '2', words: 'I need more time on graphs.' };
const [HELPED, SURE, PROUD] = ['What helped you most?', 'How sure do you feel?', 'What are you proud of?'];

const button = (within, name) => within.getByRole('button', { name, exact: true });
const box = (within, name) => within.getByRole('textbox', { name, exact: true });
const question = (phone, words) => phone.locator('[data-qbox]').filter({ hasText: words });

/** The student's page, read again, and what it was sent about reflections. */
async function openReflect(phone) {
  // The page asks for this after Submit too, so only a request made once the reload has committed counts.
  const fresh = new Set();
  let committed = false;
  const navigated = frame => (committed ||= frame === phone.mainFrame());
  const asked = request => committed && fresh.add(request);
  phone.on('framenavigated', navigated).on('request', asked);
  const sent = phone.waitForResponse(
    answer => fresh.has(answer.request()) && answer.request().postData()?.includes('"route":"forms"'),
  );
  await phone.reload();
  const words = await (await sent).text();
  phone.off('framenavigated', navigated).off('request', asked);
  await phone.locator('.sp-tab[data-tab="questionnaires"]').locator('visible=true').first().click();
  await expect(phone.getByRole('heading', { level: 1, name: 'Reflect', exact: true })).toBeVisible();
  return words;
}

test('a reflection is written, turned on, answered by two students, and read by the teacher', async ({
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
  const title = `Unit 2 Reflection ${Date.now().toString(36)}`;
  const tab = page.getByRole('tabpanel');
  const made = tab.getByRole('article', { name: title, exact: true });
  const reflect = `/class-settings?course=${database.course}&manage=questionnaires`;

  await test.step('the teacher writes the questions and keeps them off', async () => {
    await page.goto(reflect);
    await button(page, 'New Reflection').click();
    await box(page, 'Title').fill(title);
    await box(page, 'Question 1').fill(HELPED);
    await box(page, 'Option 1').fill('Labs');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Notes');
    await page.getByRole('switch', { name: 'Required' }).press('Space');
    const add = page.getByRole('group', { name: 'Add a Question' });
    await button(add, 'Rating').click();
    await box(page, 'Question 2').fill(SURE);
    await button(add, 'Text').click();
    await box(page, 'Question 3').fill(PROUD);
    await picture(page, 'written');
    await button(page, 'Save, Keep Off').click();
    await expect(made).toContainText('Students do not see this while it is off');
  });

  const phones = [];
  await test.step('a student isn’t sent it until the teacher turns it on', async () => {
    for (const who of [ADA, BEN]) phones.push(await openStudent(browser, database, who));
    expect(await openReflect(phones[0])).not.toContain(title);
    await button(made, 'On').click();
    await expect(made).toContainText('0 of 4');
    await picture(page, 'on');
  });

  await test.step('two students answer it on their own phones', async () => {
    for (const [n, who] of [ADA, BEN].entries()) {
      const phone = phones[n];
      expect(await openReflect(phone)).toContain(title);
      const card = phone.locator('.sp-form-card').filter({ hasText: title }).locator('visible=true');
      await button(card, 'Start').click();
      await expect(phone.getByRole('heading', { level: 1, name: title })).toBeVisible();
      await question(phone, PROUD).getByRole('textbox').fill(who.words);
      await question(phone, SURE).getByRole('radio', { name: who.step }).click();
      // The starred one is left out at first.
      await button(phone, 'Submit Reflection').click();
      await expect(phone.getByRole('alert')).toHaveText('Answer the questions marked with a star first.');
      await question(phone, HELPED).getByRole('radio', { name: who.pick }).click();
      await picture(phone, `${who.first}-answered`);
      await button(phone, 'Submit Reflection').click();
      await expect(phone.getByRole('heading', { name: 'Submitted' })).toBeVisible();
      await openReflect(phone);
      await picture(phone, `${who.first}-after`);
    }
  });

  await test.step('the teacher sees who answered, and what each one said', async () => {
    await page.goto(reflect);
    await expect(made).toContainText('2 of 4');
    await button(made, 'See Answers').click();
    await expect(tab.getByText(/^Not Answered \(2\):\s*Cleo D\., Dev E\.$/)).toBeVisible();
    await button(tab, 'Labs: 1 student').click();
    await expect(tab.getByRole('status').filter({ hasText: 'Labs (1):' })).toContainText('Ada B.');
    await picture(page, 'summary');
    await tab.getByRole('tab', { name: 'By Student' }).click();
    await picture(page, 'by-student');
    for (const who of [ADA, BEN]) {
      await expect(tab).toContainText(`${who.step} of 5`);
      for (const each of [ADA, BEN]) {
        await expect(tab.getByText(each.words)).toHaveCount(each === who ? 1 : 0);
      }
      await button(tab, 'Next ›').click();
    }
    await expect(tab).toContainText('Cleo hasn’t answered yet.');
  });
  for (const phone of phones) await phone.context().close();
});
