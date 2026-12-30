// Another class picked in Write Comments while the one picked before it is still on its way. The words on screen are the
// last class's, never the late one's, and what is typed goes to a student in it.
import { ask, quoted } from './local-database.js';
import { heard, hearOf, leavesNothing, ownClass } from './own-class.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'The new layer only');
leavesNothing(test);

/** A class with one student, whose comment says whose it is. */
async function commented(name, lastName) {
  const words = `<p>Words for ${lastName}.</p>`;
  const { id, students, device } = await ownClass(name, [{ firstName: 'Rosalind', lastName }]);
  device.reports.save(id, { student: students[0], report: 1 }, { words });
  await device.send();
  const stored = () => ask(`select words from fv.report where student_id = ${quoted(students[0])} and report = 1`);
  return { id, words, stored };
}

test('a class that arrives late never shows over the one picked after it, and takes none of its comments', async ({
  page,
  saves,
}) => {
  const [first, slow, last] = [
    await commented('First Picked', 'Ash'),
    await commented('Slow to Come', 'Beech'),
    await commented('Picked Last', 'Larch'),
  ];
  const words = page.getByRole('textbox', { name: 'Teacher comment. Click to type.' });
  const report = page.getByLabel('Report', { exact: true }).and(page.locator('select'));
  await hearOf(page, first.id, slow.id, last.id);
  // The first and the last are on this device already. The slow one isn't, so it has to come from the server.
  for (const [{ id }, said] of [
    [last, 'Words for Larch.'],
    [first, 'Words for Ash.'],
  ]) {
    await page.goto(`/reports?course=${id}&tab=questionnaire`);
    await report.selectOption('1');
    await expect(words).toContainText(said);
  }

  let go;
  const held = new Promise(resolve => (go = resolve));
  let asked = 0;
  saves.onSave = async ({ route, land }) => {
    if (route.request().postDataJSON()?.p_class === slow.id && ++asked) await held;
    await (
      await land()
    )();
  };
  const pick = page.getByRole('combobox', { name: 'Select course' });
  await pick.selectOption(slow.id);
  await expect.poll(() => asked).toBeGreaterThan(0);
  await pick.selectOption(last.id);
  await report.selectOption('1');
  await expect(words).toContainText('Words for Larch.');
  const late = page.waitForResponse(answer => answer.request().postDataJSON()?.p_class === slow.id);
  go();
  expect(await (await late).text()).toContain('Words for Beech.');
  // The page asks for one thing at a time: once it has asked again, it is done with the late one.
  await heard(page, last.id);

  const typed = ` Added ${Date.now().toString(36)}.`;
  await words.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(typed);
  await expect.poll(async () => [await slow.stored(), await last.stored()].join()).toContain(typed.trim());
  expect(await last.stored()).toContain(typed.trim());
  expect(await slow.stored()).toBe(slow.words);
  await expect(page.getByText('Words for Beech.')).toHaveCount(0);
});
