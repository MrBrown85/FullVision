// Import Roster in the new Class Settings (features/class-settings/web/ImportRoster.tsx): choosing a class list and how
// it was read, and what is saved. Each test names the lines of docs/plans/class-settings-parity.md it holds. How a
// file is read is held by tests/class-list-same-as-today.test.js.
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openDemo } from './new-app-demo.js';
import { NEW_APP } from './new-app.js';
import { FONTS, useFont } from './wide-font.js';

// The wide font is a style the page's own rules would refuse.
test.use({ bypassCSP: true, viewport: { width: 1440, height: 900 } });

const tab = page => page.getByRole('tabpanel');
const button = (page, name) => tab(page).getByRole('button', { name, exact: true });
const title = (page, name) => tab(page).getByRole('heading', { name, exact: true });
const strip = page => tab(page).getByRole('region', { name: 'Import Roster' });
const LIST = 'Legal Surname,Legal First Name,Grade,Student Email\nMarsh,Kit,8,k.marsh@home.example\nLee,Rowan,8,\n';

/** The Students tab in Demo Mode, with its own class or with nobody in it. */
async function open(page, isEmpty = false) {
  await openDemo(page);
  if (isEmpty)
    await page.evaluate(() => {
      localStorage.setItem('gb-students-sci8', '[]');
      localStorage.setItem('gb-data-wiped', '1'); // or Demo Mode puts its students back
    });
  await page.goto(`${NEW_APP}/class-settings?manage=students`);
  await expect(isEmpty ? title(page, 'Add Your Students') : button(page, 'Import Roster')).toBeVisible();
}
const choose = (page, name, text) =>
  tab(page)
    .locator('input[type=file]')
    .setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) });
/** Drags files over a place, and lets them go there if `lets` says so. */
const drag = (place, files, lets = true) =>
  place.evaluate(
    (el, [all, isDropped]) => {
      const dataTransfer = new DataTransfer();
      for (const [name, text] of all) dataTransfer.items.add(new File([text], name));
      const send = type => {
        const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer });
        el.dispatchEvent(event);
        return event.defaultPrevented;
      };
      const isTaken = send('dragover');
      if (isDropped) send('drop');
      return isTaken;
    },
    [files, lets],
  );

test('a class with no students shows Add Your Students, and the ways to do it (F1, F2, F3)', async ({ page }) => {
  await open(page, true);
  await expect(button(page, 'Import Roster')).toHaveCount(0);
  for (const words of [
    'Drop your class list here. A class list from MyEducation BC goes in as it is, and so does any spreadsheet saved as CSV.',
    'The file isn’t uploaded. FullVision reads it on this computer and saves only the students you add.',
    'Only a few students? Type them in.',
  ])
    await expect(tab(page).getByText(words)).toBeVisible();
  await expect(title(page, 'Get the List From MyEducation BC')).toBeVisible();
  await expect(tab(page).locator('ol > li')).toHaveCount(4);
  await expect(tab(page).getByRole('link', { name: 'Show Me With Pictures' })).toHaveAttribute(
    'href',
    'https://fullvision.ca/help/get-a-class-list-from-myeducation-bc',
  );
  await expect(tab(page).getByRole('link', { name: 'Download Template' })).toHaveAttribute(
    'download',
    'roster-template.csv',
  );
  const saving = page.waitForEvent('download');
  await tab(page).getByRole('link', { name: 'Download Template' }).click();
  const saved = await saving;
  expect(saved.suggestedFilename()).toBe('roster-template.csv');
  expect(readFileSync(await saved.path(), 'utf8')).toMatch(/^Last Name,First Name,.*,ELL\n/);
  await expect(tab(page).getByRole('button', { name: 'Add Student' })).toBeVisible();
});

test('Import Roster opens a strip with Choose File ready; Cancel goes back to it (F4, F5, F6)', async ({ page }) => {
  await open(page);
  await button(page, 'Import Roster').click();
  await expect(strip(page)).toContainText('Drop a class list here to update this class');
  await expect(strip(page)).toContainText(
    'Students already here are matched by student number, so no one is added twice. You’ll see every change before anything is saved.',
  );
  await expect(strip(page).getByRole('link', { name: 'Download Template' })).toBeVisible();
  await expect(button(page, 'Choose File')).toBeFocused();
  await button(page, 'Cancel').click();
  await expect(strip(page)).toHaveCount(0);
  await expect(button(page, 'Import Roster')).toBeFocused();
  // Once a file is read, the same button goes straight to choosing another.
  await button(page, 'Import Roster').click();
  await choose(page, 'list.csv', LIST);
  await expect(title(page, 'What This File Will Change')).toBeFocused();
  const picker = page.waitForEvent('filechooser');
  await button(page, 'Import Roster').click();
  await picker;
});

test('a dragged file lights the area, and only the first one, only there, is taken (F7)', async ({ page }) => {
  await open(page, true);
  const place = tab(page).locator('[class*="_big_"]');
  expect(await drag(title(page, 'Get the List From MyEducation BC'), [['a.csv', LIST]])).toBe(false);
  await expect(place).not.toHaveAttribute('data-over');
  expect(await drag(place, [['a.csv', LIST]], false)).toBe(true);
  await expect(place).toHaveAttribute('data-over', 'true');
  await drag(place, [
    ['first.csv', LIST],
    ['second.csv', 'Name\nA B\n'],
  ]);
  await expect(title(page, 'Ready to Add 2 Students')).toBeVisible();
  await expect(tab(page)).toContainText('first.csv');
});

test('offers the kinds of file it can read or explain (F8)', async ({ page }) => {
  await open(page, true);
  await expect(tab(page).locator('input[type=file]')).toHaveAttribute('accept', '.csv,.txt,.tsv,.xlsx,.xls');
});

test('explains an Excel file, by name or by what is in it, and one with no rows (F9, F10)', async ({ page }) => {
  await open(page, true);
  for (const [name, text] of [
    ['list.xlsx', 'any'],
    ['really-excel.csv', 'PK\u0003\u0004…'],
  ]) {
    await choose(page, name, text);
    await expect(tab(page).getByRole('alert')).toContainText(
      `${name} needs to be saved as CSV first. In Excel, choose File, then Save As, and pick CSV.`,
    );
    await expect(title(page, 'This Is an Excel File')).toBeVisible();
    await expect(tab(page)).toContainText('Downloading from MyEd? Choose CSV, not Excel, after the printer icon.');
    await expect(button(page, 'Choose Another File')).toBeFocused();
  }
  await choose(page, 'nothing.csv', '\n,,\n');
  await expect(title(page, 'This File Is Empty')).toBeVisible();
  await expect(tab(page)).toContainText('nothing.csv has no rows to read.');
  await button(page, 'Cancel').click();
  await expect(title(page, 'Add Your Students')).toBeVisible();
  await expect(button(page, 'Choose File')).toBeFocused();
});

test('says that a file couldn’t be read, not that it is empty', async ({ page }) => {
  await open(page, true);
  await page.evaluate(() => (File.prototype.text = () => Promise.reject(new DOMException('gone', 'NotFoundError'))));
  await choose(page, 'moved.csv', LIST);
  await expect(title(page, 'This File Couldn’t Be Read')).toBeVisible();
  await expect(tab(page).getByRole('alert')).toContainText('moved.csvChoose the class list again, or another file.');
  await expect(button(page, 'Choose Another File')).toBeFocused();
});

test('says when no column holds names, and the ways on', async ({ page }) => {
  await open(page, true);
  await choose(page, 'numbers.csv', 'Pupil #,Homeroom\n1234567,12A\n');
  await expect(title(page, 'No Names Found')).toBeVisible();
  await expect(tab(page)).toContainText('names in numbers.csv. Its columns are Pupil # and Homeroom.');
  await expect(button(page, 'Choose Another File')).toBeVisible();
  await expect(button(page, 'Cancel')).toBeVisible();
  await button(page, 'Choose the Name Column').click();
  await expect(title(page, 'Check How Your File Was Read')).toBeVisible();
  await expect(tab(page)).toContainText('choose the column that holds them');
  await expect(button(page, 'Add 0 Students')).toBeDisabled();
});

test('says that a name column is blank in every row, and never “0 Students Found”', async ({ page }) => {
  await open(page, true);
  await choose(page, 'blank.csv', 'First Name,Last Name,Student Number\n,,123\n');
  await expect(title(page, 'No Names Found')).toBeVisible();
  await expect(tab(page)).toContainText(
    'FullVision found no student names in blank.csv. Its columns are First Name, Last Name and Student Number.',
  );
  await expect(button(page, 'Choose the Name Column')).toBeVisible();
});

test('keeps and sends nothing from the file until it is saved, and never an email (F14, G1, G5)', async ({ page }) => {
  await open(page, true);
  const kept = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  const before = await kept();
  const sent = [];
  const said = [];
  page.on('request', request => sent.push(request.url() + (request.postData() ?? '')));
  page.on('console', message => said.push(message.text()));
  await choose(page, 'list.csv', LIST);
  await expect(title(page, 'Ready to Add 2 Students')).toBeVisible();
  await expect(tab(page)).toContainText('Left out: Grade and Student Email. FullVision doesn’t keep them.');
  await expect(tab(page)).toContainText(
    '2 students will be added to Science 8. Untick anyone who isn’t in this class.',
  );
  expect(await kept()).toBe(before);
  for (const words of [...sent, ...said, page.url()]) expect(words).not.toMatch(/marsh|rowan/i);
  await tab(page).getByRole('checkbox', { name: 'Add Rowan Lee' }).uncheck();
  await button(page, 'Add 1 Student').click();
  await expect(title(page, '✓ 1 Student Added to Science 8')).toBeFocused();
  expect(
    await page.evaluate(() => window.getStudents('sci8').map(({ firstName, email }) => [firstName, email])),
  ).toEqual([['Kit', '']]);
});

test('a file it has to guess at is checked, fixed and saved, and names who has a blank (G6-G8, G12, G13, G22, G23)', async ({
  page,
}) => {
  await open(page, true);
  await choose(page, 'odd.csv', 'Learner,Birthday\n"Marsh, Kit",2012-02-30\n"Lee, Rowan",2012-05-15\n,2012-05-16\n');
  await expect(title(page, 'Check How Your File Was Read')).toBeFocused();
  await expect(title(page, '2 Rows Need a Look')).toBeVisible();
  const name = tab(page).getByLabel('Type a name to add them');
  await name.fill('Osei, Ama');
  await name.press('Enter');
  await expect(tab(page).getByLabel('Birthday', { exact: true })).toBeFocused();
  await expect(tab(page)).toContainText('3 students will be added to Science 8. 1 with a blank birthday or number.');
  await button(page, 'What Birthday holds: Date of Birth').click();
  await page.getByRole('menuitem', { name: /^Don’t Import/ }).click();
  await expect(tab(page)).not.toContainText('with a blank birthday');
  await button(page, 'What Birthday holds: Don’t Import').click();
  await page.getByRole('menuitem', { name: /^Date of Birth/ }).click();
  await button(page, 'Add 3 Students').click();
  await expect(tab(page)).toContainText('1 has a blank to fill in: Kit Marsh’s birthday.');
  await button(page, 'Show Them').click();
  await expect(tab(page).getByRole('textbox', { name: /Last name/i })).toHaveCount(1);
  await button(page, 'Show All Students').click();
  await expect(tab(page).getByText('New', { exact: true })).toHaveCount(3);
});

test('in a class with students, only what is ticked changes, and an undo spares one with work (G14-G21, G25, G26, G30)', async ({
  page,
}) => {
  await open(page);
  const [first, second] = await page.evaluate(() => window.getStudents('sci8').slice(0, 2));
  const count = await page.evaluate(() => window.getStudents('sci8').length);
  await button(page, 'Import Roster').click();
  await choose(
    page,
    'again.csv',
    `Student Number,First Name,Last Name,Preferred Name\n${first.studentNumber},Zed,${first.lastName},\n` +
      `${second.studentNumber},${second.firstName},${second.lastName},Zee\n990001,New,One,\n990002,New,Two,\n`,
  );
  await expect(title(page, 'What This File Will Change')).toBeVisible();
  await expect(tab(page)).toContainText('Add 2, rename 1, update 1. No one is withdrawn.');
  await tab(page).getByRole('checkbox', { name: /Zed/ }).uncheck();
  await button(page, 'Save Changes').click();
  await expect(tab(page)).toContainText('2 added, 1 updated.');
  const now = await page.evaluate(() => window.getStudents('sci8'));
  expect(now.length).toBe(count + 2);
  expect(now.find(({ id }) => id === first.id).firstName).toBe(first.firstName);
  expect(now.find(({ id }) => id === second.id).preferred).toBe('Zee');
  await page.evaluate(() => {
    const { id } = window.getStudents('sci8').find(({ lastName }) => lastName === 'One');
    window.saveFlags('sci8', { ...window.getFlags('sci8'), [id]: true });
  });
  await button(page, 'Undo This Import').click();
  await expect(tab(page)).toContainText('1 student was withdrawn. New One stays: they already have');
  // What it changed on others stays changed.
  expect((await page.evaluate(() => window.getStudents('sci8'))).find(({ id }) => id === second.id).preferred).toBe(
    'Zee',
  );
  expect(await page.evaluate(() => window.getStudents('sci8').length)).toBe(count + 1);
});

test('what is unticked stays so when a column is read another way (G20)', async ({ page }) => {
  await open(page);
  await button(page, 'Import Roster').click();
  await choose(page, 'code.csv', 'First Name,Last Name,Code\nNew,One,990001\nNew,Two,990002\n');
  const one = tab(page).getByRole('checkbox', { name: /New One/ });
  await one.uncheck();
  await tab(page)
    .getByRole('button', { name: /^What Code holds/ })
    .click();
  await page.getByRole('menuitem', { name: /^Student Number/ }).click();
  await expect(tab(page).getByRole('checkbox', { name: /New Two 990002/ })).toBeChecked();
  await expect(one).not.toBeChecked();
  await button(page, 'Save Changes').click();
  await expect(title(page, '✓ 1 Student Added to Science 8')).toBeVisible();
  const added = await page.evaluate(() =>
    window
      .getStudents('sci8')
      .filter(({ firstName }) => firstName === 'New')
      .map(each => [each.lastName, each.studentNumber]),
  );
  expect(added).toEqual([['Two', '990002']]);
});

test('pronouns suggested from Gender can be changed, on to the next student and then Add (G4 G29)', async ({
  page,
}) => {
  await open(page, true);
  await choose(
    page,
    'gender.csv',
    'Legal Surname,Legal First Name,Pupil #,Gender\nBains,Arjun,1203400,M\nCastillo,Maya,1203407,F\n',
  );
  const of = name => tab(page).getByRole('combobox', { name: `Pronouns for ${name}` });
  await expect(of('Arjun Bains')).toHaveValue('he/him');
  await of('Arjun Bains').selectOption('they/them');
  await expect(of('Maya Castillo')).toBeFocused();
  await of('Maya Castillo').selectOption('none');
  await expect(button(page, 'Add 2 Students')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title(page, '✓ 2 Students Added to Science 8')).toBeVisible();
  const saved = await page.evaluate(() => window.getStudents('sci8').map(each => [each.firstName, each.pronouns]));
  expect(saved.sort()).toEqual([
    ['Arjun', 'they/them'],
    ['Maya', ''],
  ]);
});

test('a student not in the file is withdrawn only when their row, which says so, is ticked (G18)', async ({ page }) => {
  await open(page);
  const [listed, ticked, ...others] = await page.evaluate(() => window.getStudents('sci8'));
  await button(page, 'Import Roster').click();
  const { studentNumber, firstName, lastName } = listed;
  await choose(page, 'short.csv', `Student Number,First Name,Last Name\n${studentNumber},${firstName},${lastName}\n`);
  const rows = tab(page).getByRole('checkbox', { name: /· Withdraw from this class/ });
  await expect(rows).toHaveCount(others.length + 1);
  await expect(tab(page).getByRole('checkbox', { checked: true })).toHaveCount(0);
  await rows.and(page.getByRole('checkbox', { name: `${ticked.firstName} ${ticked.lastName}` })).check();
  await button(page, 'Save Changes').click();
  await expect(tab(page)).toContainText('1 withdrawn.');
  const left = await page.evaluate(() => window.getStudents('sci8').map(({ id }) => id));
  expect(left.sort()).toEqual([listed, ...others].map(({ id }) => id).sort());
});

test('a withdrawn student is offered Re-enrol, and the same name with a different number is asked about (G15)', async ({
  page,
}) => {
  await open(page);
  const { gone, asked, scores, month, count } = await page.evaluate(() => {
    const all = window.getStudents('sci8');
    const [first, second] = all;
    const kept = JSON.stringify(window.getScores('sci8')[first.id]);
    window.withdrawStudent('sci8', first.id);
    const now = new Date().toLocaleDateString('en-CA', { month: 'long' });
    return { gone: first, asked: second, scores: kept, month: now, count: all.length };
  });
  await button(page, 'Import Roster').click();
  const row = (number, { firstName, lastName }) => `${number},${firstName},${lastName}\n`;
  await choose(
    page,
    'october.csv',
    `Student Number,First Name,Last Name\n${row(gone.studentNumber, gone)}${row('990009', asked)}`,
  );
  await expect(tab(page)).toContainText(`Withdrawn in ${month}`);
  await expect(button(page, 'Save Changes')).toBeDisabled();
  await tab(page)
    .getByRole('checkbox', { name: `Re-enrol ${gone.firstName} ${gone.lastName}` })
    .check();
  await expect(tab(page)).toContainText('Re-enrol 1. Row 3 is left out until you choose.');
  await button(page, 'New Student').click();
  await expect(tab(page)).toContainText('Add 1, re-enrol 1.');
  await button(page, 'Same Student').click();
  await expect(tab(page)).toContainText('Re-enrol 1, update 1.');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  await button(page, 'Save Changes').click();
  await expect(tab(page)).toContainText('1 re-enrolled, 1 updated.');
  const now = await page.evaluate(
    id => ({ all: window.getStudents('sci8'), kept: JSON.stringify(window.getScores('sci8')[id]) }),
    gone.id,
  );
  expect(now.all.length).toBe(count);
  expect(now.kept).toBe(scores);
  expect(now.all.find(({ id }) => id === asked.id).studentNumber).toBe('990009');
});

test('fits at every width and in the wide font, and has no accessibility fault', async ({ page }) => {
  await open(page, true);
  const check = async what => {
    for (const width of [1440, 800, 400])
      for (const font of FONTS) {
        await page.setViewportSize({ width, height: 900 });
        await useFont(page, font);
        const over = await tab(page).evaluate(panel =>
          [panel, ...panel.querySelectorAll('section, div, p, button, a')]
            .filter(each => each.scrollWidth > each.clientWidth + 1 && getComputedStyle(each).display !== 'inline')
            .map(each => each.outerHTML.slice(0, 90)),
        );
        expect(over, `${what}, ${width} in the ${font} font`).toEqual([]);
      }
    await useFont(page, 'page');
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes[0].html])).toEqual([]);
  };
  await check('no students');
  await choose(page, `${'a-long-name-'.repeat(9)}.csv`, LIST);
  await check('a file read');
});
