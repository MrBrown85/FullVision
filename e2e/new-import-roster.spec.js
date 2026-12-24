// Import Roster in the new Class Settings (features/class-settings/web/ImportRoster.tsx): choosing a class list and what
// is said of it. Nothing is saved yet. Each test names the lines of docs/plans/class-settings-parity.md it holds. How a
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
const TODAY = /^https:\/\/fullvision\.ca\/dashboard\?manage=students&class=sci8$/;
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
  await expect(tab(page).getByRole('link', { name: 'Add Student' })).toHaveAttribute('href', TODAY);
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
  await expect(title(page, '2 Students Found')).toBeFocused();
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
  await expect(title(page, '2 Students Found')).toBeVisible();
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
  await expect(tab(page).getByRole('link', { name: 'Choose the Name Column' })).toHaveAttribute('href', TODAY);
  await expect(button(page, 'Choose Another File')).toBeVisible();
  await expect(button(page, 'Cancel')).toBeVisible();
});

test('says that a name column is blank in every row, and never “0 Students Found”', async ({ page }) => {
  await open(page, true);
  await choose(page, 'blank.csv', 'First Name,Last Name,Student Number\n,,123\n');
  await expect(title(page, 'No Names Found')).toBeVisible();
  await expect(tab(page)).toContainText(
    'FullVision found no student names in blank.csv. Its columns are First Name, Last Name and Student Number.',
  );
  await expect(tab(page).getByRole('link', { name: 'Choose the Name Column' })).toHaveAttribute('href', TODAY);
});

test('says how many students it found, and keeps nothing from the file anywhere', async ({ page }) => {
  await open(page, true);
  const kept = () => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  const before = await kept();
  const sent = [];
  const said = [];
  page.on('request', request => sent.push(request.url() + (request.postData() ?? '')));
  page.on('console', message => said.push(message.text()));
  await choose(page, 'list.csv', LIST);
  await expect(title(page, '2 Students Found')).toBeVisible();
  await expect(tab(page)).toContainText('Left out: Grade. FullVision doesn’t keep them. To add the students');
  await expect(tab(page).getByRole('link', { name: 'Open It in Today’s FullVision' })).toHaveAttribute('href', TODAY);
  expect(await kept()).toBe(before);
  for (const words of [...sent, ...said, page.url(), await tab(page).textContent()])
    expect(words).not.toMatch(/marsh|rowan/i);
  expect(await page.evaluate(() => window.getStudents('sci8'))).toEqual([]);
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
