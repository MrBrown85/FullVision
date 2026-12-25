// The rebuilt Add Work for the Class (features/add-work/): a pile dropped on the page finds its students, a scan of it
// is split, and it is all added. Each test names the lines of the Add Work list it holds.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { mockAuth, TEST_COURSE, TEST_STUDENTS } from './helpers.js';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const PHOTO = 'assets/sample-work/cell-lab-cece-1.jpg';
const photo = (name, type = 'image/jpeg') => ({ name, mimeType: type, buffer: readFileSync(PHOTO) });
const rows = page => page.locator('[data-student]');
const row = (page, name) => rows(page).filter({ has: page.getByRole('rowheader', { name, exact: true }) });
const waiting = page => page.getByRole('region', { name: 'Waiting for a Student' });
const waits = (page, name) => waiting(page).locator('[data-file]').filter({ hasText: name });
const button = (within, name) => within.getByRole('button', { name, exact: true });

async function choose(page, opener, files) {
  const chooser = page.waitForEvent('filechooser');
  await opener.click();
  await (await chooser).setFiles(files);
}
async function twoPages(browser) {
  const paper = await browser.newPage();
  await paper.setContent('<style>@page wide { size: 11in 5in }</style><p>One</p><p style="page: wide">Two</p>');
  const pdf = await paper.pdf({ preferCSSPageSize: true });
  await paper.close();
  return pdf;
}
/** Chrome saves each picture of a page when the browser is idle, or after a second if it never is. From here on it never
 * is, and is six times slower, so a two-page PDF takes over five seconds. A test waits for the reading to end instead. */
async function neverIdle(page) {
  const chrome = await page.context().newCDPSession(page);
  await chrome.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.evaluate(() => {
    setInterval(() => {
      const until = performance.now() + 15;
      while (performance.now() < until);
    }, 0);
  });
}
/** A scan of this many pages. */
async function pages(browser, count) {
  const paper = await browser.newPage();
  const page = (_, at) =>
    `<div style="break-after: page"><h1>Name ${at + 1}</h1>${'<p>Some work.</p>'.repeat(20)}</div>`;
  await paper.setContent(
    Array.from({ length: count }, page)
      .join('')
      .replace(/break-after: page(?!.*break-after)/s, ''),
  );
  const pdf = await paper.pdf();
  await paper.close();
  return pdf;
}
/** Drags a page of the scan onto another piece. */
async function dragPage(page, no, onto) {
  await page.locator(`[data-sheet="${no}"]`).dragTo(onto, { sourcePosition: { x: 20, y: 80 } });
}
/** Drops files on it, as a drag from the computer would. The page must stop the browser from opening them. */
async function drop(onto, names, type = 'image/jpeg', bytes = readFileSync(PHOTO)) {
  const isStopped = await onto.evaluate(
    (element, [data, all, type]) => {
      const bytes = Uint8Array.from(atob(data), each => each.charCodeAt(0));
      const dataTransfer = new DataTransfer();
      for (const name of all) dataTransfer.items.add(new File([bytes], name, { type }));
      const send = what =>
        !element.dispatchEvent(new DragEvent(what, { bubbles: true, cancelable: true, dataTransfer }));
      return [send('dragover'), send('drop')];
    },
    [bytes.toString('base64'), names, type],
  );
  expect(isStopped).toEqual([true, true]);
}

test.describe('in Demo Mode', () => {
  test.beforeEach(async ({ page }) => {
    await openDemo(page);
    await page.goto(NEW_APP + '/add-work?class=sci8&assessment=sci8a1');
    await expect(rows(page).first()).toBeVisible();
  });

  test('opens on the assessment’s students, with what each has in, and goes back (A8 A9 B6)', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Work for the Class');
    await expect(page.getByText(/ · \d+ Students$/)).toBeVisible();
    await expect(page.getByText(/\d+ Photos?, \w+/).first()).toBeVisible();
    await expect(page.getByText('Nothing is added until you press Add Work.')).toBeVisible();
    await button(page, 'Back').click();
    await expect(page).toHaveURL(/assignments/);
  });

  test('files find their students by name, and the rest wait to be placed by hand (F11 H1 H3)', async ({ page }) => {
    const [first, second] = await page.getByRole('rowheader').allTextContents();
    await choose(page, button(page, 'Choose Files…'), [photo(`${first}.jpg`), photo('IMG_4471.jpg')]);
    await expect(row(page, first).getByText(`${first}.jpg`)).toBeVisible();
    await expect(waits(page, 'IMG_4471.jpg')).toContainText('No name in the file name.');
    const picture = waits(page, 'IMG_4471.jpg').locator('img');
    await expect.poll(() => picture.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    await expect(page.getByText('1 ready to add · 1 file waiting')).toBeVisible();

    await button(waits(page, 'IMG_4471.jpg'), 'Choose a Student').click();
    const box = page.getByRole('textbox', { name: 'Type to find a student' });
    await expect(box).toBeFocused();
    await box.fill(second);
    await box.press('Enter');
    await expect(row(page, second).getByText('IMG_4471.jpg')).toBeVisible();
    await expect(waits(page, 'IMG_4471.jpg')).toHaveCount(0);
  });

  test('a file dropped on a student is theirs, moves by the menu or a drag, and comes off (C6 C7 C8)', async ({
    page,
  }) => {
    const names = await page.getByRole('rowheader').allTextContents();
    const [first, second] = names;
    // The menu scrolls, or the last of a whole class can't be reached.
    const [near, last] = names.slice(-2);
    await drop(row(page, first), [`${second}.jpg`]);
    const file = `${second}.jpg`;
    await expect(row(page, first).getByText(file)).toBeVisible();
    await button(row(page, first), `Move to… ${file}`).click();
    await page.getByRole('menuitemradio', { name: last, exact: true }).click();
    await expect(row(page, last).getByText(file)).toBeVisible();
    await expect(button(row(page, last), `Move to… ${file}`)).toBeFocused();
    await row(page, last).getByText(file).dragTo(row(page, near));
    await expect(row(page, near).getByText(file)).toBeVisible();
    await button(row(page, near), `Take this file off: ${file}`).click();
    await expect(page.getByText(file)).toHaveCount(0);
    await expect(button(row(page, near), /^Choose files for /)).toBeFocused();
  });

  test('a folder dropped on a student is matched by its files’ names, not given to that student (C12)', async ({
    page,
  }) => {
    const [first, second] = await page.getByRole('rowheader').allTextContents();
    // Only a real drag gives a browser a folder, so this one is made.
    await page.evaluate(name => {
      const file = {
        isDirectory: false,
        isFile: true,
        name,
        file: done => fetch('/favicon.svg').then(() => done(new File(['x'], name, { type: 'image/jpeg' }))),
      };
      const createReader = () => {
        const batches = [[file], []];
        return { readEntries: done => done(batches.shift()) };
      };
      DataTransferItem.prototype.webkitGetAsEntry = () => ({
        isDirectory: true,
        isFile: false,
        name: 'Block A',
        createReader,
      });
    }, `${first}.jpg`);
    await drop(row(page, second), ['Block A']);
    // It is no real photo, so it waits with its reason: with the class's files, not on the student under it.
    await expect(waits(page, `${first}.jpg`)).toBeVisible();
    await expect(row(page, second)).not.toContainText('.jpg');
  });

  test('a long student name shows whole, in the table and in the list', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 900 });
    await drop(page.getByRole('heading', { level: 1 }), ['IMG_4471.jpg']);
    await button(page, 'Choose a Student').click();
    const list = page.getByRole('list', { name: 'Students', exact: true }).getByRole('button');
    for (const name of [page.getByRole('rowheader').first(), list.first()]) {
      const cut = await name.evaluate(box => {
        box.textContent = 'Maximiliana-Alexandrina Featherstonehaugh-Montgomery';
        const words = document.createRange();
        words.selectNodeContents(box);
        const [inner, outer] = [words.getBoundingClientRect(), box.getBoundingClientRect()];
        return inner.right > outer.right + 1 || inner.bottom > outer.bottom + 1;
      });
      expect(cut).toBe(false);
    }
  });

  test('files dropped off every student are matched, and none opens in the browser (F3 F4)', async ({ page }) => {
    const [first] = await page.getByRole('rowheader').allTextContents();
    await drop(page.getByRole('heading', { level: 1 }), [`${first}.jpg`]);
    await expect(row(page, first).getByText(`${first}.jpg`)).toBeVisible();
    await expect(page).toHaveURL(/add-work/);
  });

  test('a PDF is added whole and in order, however busy the computer is (E11)', async ({ page, browser }) => {
    const pdf = await twoPages(browser); // a tall page, then a wide one
    await page.bringToFront();
    const who = rows(page).filter({ hasText: 'Nothing in' }).first();
    const id = await who.getAttribute('data-student');
    const them = page.locator(`[data-student="${id}"]`);
    const name = await them.getByRole('rowheader').textContent();
    await neverIdle(page);
    await choose(page, button(page, 'Choose Files…'), [
      { name: `${name}.pdf`, mimeType: 'application/pdf', buffer: pdf },
    ]);
    await them.locator('[data-placed]').waitFor(); // it is read
    await button(page, 'Add Work for 1 Student').click();
    await page.getByRole('heading', { name: 'Added Work for 1 Student' }).waitFor();
    await page.reload();
    await them.waitFor();
    const stored = await page.evaluate(
      student =>
        window.getStudentSubmission('sci8', student, 'sci8a1').files.map(({ width, height }) => width > height),
      id,
    );
    expect(stored).toEqual([false, true]);
  });

  test('the PDF reader is not kept on every device', async ({ page }) => {
    const worker = await (await page.request.get(NEW_APP + '/sw.js')).text();
    expect(worker).toContain('/vendor/exceljs.min.js');
    expect(worker).not.toContain('pdfjs');
  });

  test('with no internet the PDF reader’s own line shows, not one that blames the file', async ({ page }) => {
    await page.route('**/vendor/pdfjs/**', route => route.abort());
    const [first] = await page.getByRole('rowheader').allTextContents();
    await choose(page, button(page, 'Choose Files…'), [
      { name: `${first}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    ]);
    await expect(waits(page, `${first}.pdf`)).toContainText("The PDF reader couldn't load. Check the connection");
  });

  test('files are added with one press, and who is still Not In is listed (R2 S1 S2 V1)', async ({ page }) => {
    const nothingIn = rows(page).filter({ hasText: 'Nothing in' });
    const [first, second] = await nothingIn.getByRole('rowheader').allTextContents();
    const count = await nothingIn.count();
    await drop(row(page, first), ['1.jpg', '2.jpg']);
    await expect(row(page, first)).toContainText('2.jpg');
    await button(row(page, second), 'On Paper').click();
    await expect(row(page, second)).toContainText('Handed in on paper when you press Add Work');
    await button(page, 'Add Work for 2 Students').click();
    await expect(page.getByRole('heading', { name: 'Added Work for 1 Student' })).toBeVisible();
    await expect(page.getByText('1 set to Handed in on paper')).toBeVisible();
    await expect(page.getByText(`Still Not In (${count - 2})`)).toBeVisible();
    const paper = page.getByRole('button', { name: /^On Paper, / }).first();
    const third = (await paper.getAttribute('aria-label')).replace('On Paper, ', '');
    await paper.click();
    await expect(page.locator('[data-still]').filter({ hasText: third })).toContainText('Handed in on paper');
    await button(page, 'Done').click();
    await page.goto(NEW_APP + '/add-work?class=sci8&assessment=sci8a1');
    await expect(row(page, first)).toContainText('2 Photos');
    for (const name of [second, third]) await expect(row(page, name)).toContainText('Handed in on paper');
  });

  test('replacing a student’s own photos asks first, and Cancel adds nothing (D1 D4)', async ({ page }) => {
    // Two photos in, so what comes after can be told from them.
    const who = await rows(page).filter({ hasText: '2 Photos, ' }).first().getByRole('rowheader').textContent();
    const them = row(page, who);
    await drop(them, ['new.jpg']);
    await button(them, 'Replace Them').click();
    await expect(them).toContainText('Deleted photos can’t come back.');
    await button(page, 'Add Work for 1 Student').click();
    const box = page.getByRole('alertdialog');
    await expect(box).toContainText('will be deleted, and the page you added will take');
    await expect(button(box, 'Cancel')).toBeFocused();
    await button(box, 'Cancel').click();
    await expect(them).toContainText('new.jpg');
    await button(page, 'Add Work for 1 Student').click();
    await button(box, 'Replace Photos').click();
    await expect(page.getByRole('heading', { name: 'Added Work for 1 Student' })).toBeVisible();
    await page.goto(NEW_APP + '/add-work?class=sci8&assessment=sci8a1');
    await expect(row(page, who)).toContainText('1 Photo, ');
  });

  test('leaving with files placed asks first (T1 T2)', async ({ page }) => {
    await drop(rows(page).first(), ['a.jpg']);
    await expect(rows(page).first()).toContainText('a.jpg');
    await page.keyboard.press('Escape');
    const box = page.getByRole('alertdialog');
    await expect(box).toContainText('1 file is waiting.');
    await button(box, 'Keep Adding').click();
    await expect(rows(page).first()).toContainText('a.jpg');
    await button(page, 'Cancel').click();
    await button(box, 'Leave').click();
    await expect(page).toHaveURL(/assignments/);
  });

  test('leaving while a file is still being read asks first, and so does closing the tab (T1 T3)', async ({ page }) => {
    // The PDF reader never comes.
    await page.route('**/vendor/pdfjs/**', () => {});
    const asks = () =>
      page.evaluate(() => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      });
    expect(await asks()).toBe(false);
    await drop(rows(page).first(), ['essay.pdf'], 'application/pdf', Buffer.from('%PDF-1.4'));
    await expect(rows(page).first()).toContainText('Reading…');
    await expect(button(page, 'Reading Files…')).toBeDisabled(); // in place of Add Work
    expect(await asks()).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toContainText('1 file is waiting.');
    await button(page.getByRole('alertdialog'), 'Leave').click();
    await expect(page).toHaveURL(/assignments/);
  });

  test('a press in the very moment a file shows, or goes, is answered by what is there then', async ({ page }) => {
    /** Presses Escape, or looks, as the page is changed: before anything React leaves for later. */
    const atOnce = (words, isThere) =>
      page.evaluate(
        ([words, isThere]) =>
          new Promise(done => {
            const look = () => {
              const row = document.querySelector('[data-student]');
              if (row?.textContent.includes(words) !== isThere) return;
              watch.disconnect();
              const held = window._autoUpdate.held.has('add work');
              if (isThere) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
              done(held);
            };
            const watch = new MutationObserver(look);
            watch.observe(document.body, { childList: true, subtree: true, characterData: true });
          }),
        [words, isThere],
      );
    const shown = atOnce('a.jpg', true);
    await drop(rows(page).first(), ['a.jpg']);
    expect(await shown).toBe(true);
    await expect(page.getByRole('alertdialog')).toContainText('1 file is waiting.');
    await button(page.getByRole('alertdialog'), 'Keep Adding').click();
    const gone = atOnce('a.jpg', false);
    await button(page, 'Take this file off: a.jpg').click();
    expect(await gone).toBe(false);
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/assignments/);
    expect(await page.evaluate(() => window._autoUpdate.held.size)).toBe(0);
  });

  test('a scan is cut, named by typing, and its pieces go to their students (I2 J2 L7 M2 O1 O2)', async ({
    page,
    browser,
  }) => {
    // Every piece in view, to drag a page between two.
    await page.setViewportSize({ width: 1280, height: 1400 });
    const [first, second] = await page.getByRole('rowheader').allTextContents();
    const pdf = await pages(browser, 6);
    // The page the scan was made on was in front.
    await page.bringToFront();
    await drop(page.getByRole('heading', { level: 1 }), ['Period 2.pdf'], 'application/pdf', pdf);
    await expect(page.getByRole('heading', { name: 'Split the Scan' })).toBeVisible();
    await page.locator('[data-piece]').first().waitFor(); // the scan is read
    await expect(page.getByText('6 pages make 6 pieces of 1.')).toBeVisible();
    await button(page, 'One more page per student').click();
    await expect(page.getByText('6 pages make 3 pieces of 2.')).toBeVisible();
    const pieces = page.locator('[data-piece]');
    const name = at => pieces.nth(at).getByRole('combobox');
    await name(0).fill(first);
    await name(0).press('Enter');
    await expect(name(1)).toBeFocused();
    await page.keyboard.type(second);
    await page.keyboard.press('Enter');
    await expect(name(2)).toBeFocused();
    // Letters never taken name nobody.
    await page.keyboard.type(first.slice(0, 3));
    await expect(name(2)).toHaveValue(first.slice(0, 3));
    await page.getByRole('heading', { name: 'Split the Scan' }).click();
    await expect(name(2)).toHaveValue('');
    await name(2).focus();
    // Space shows the piece full size, and gives the keyboard back.
    await page.keyboard.press(' ');
    await expect(page.getByRole('dialog')).toContainText('Page 5 · 1 of 2');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('dialog')).toContainText('Page 6 · 2 of 2');
    await page.keyboard.press(' ');
    await expect(name(2)).toBeFocused();
    await button(pieces.nth(2), 'Page 6: See Full Size or Move').click();
    await page
      .getByRole('menuitem', { name: /^Make It .*Page 3$/ })
      .first()
      .click();
    await expect(page.getByText(/^Page 6 is now .*Page 3\.$/)).toBeVisible();
    await dragPage(page, 5, pieces.nth(1));
    await expect(page.getByText(/^Page 5 is now .* Piece 3 had no pages left and went\.$/)).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.map(({ id, nodes }) => `${id} ${nodes[0].target}`)).toEqual([]);
    await button(page, 'Match the Named Pieces').click();
    await expect(row(page, first)).toContainText('Scan, pages 1–2, 6');
    await expect(row(page, first)).toContainText('3 Pages');
    await expect(row(page, second)).toContainText('Scan, pages 3–5');
    await expect(button(page, 'Choose Files…')).toBeFocused();
  });

  test('a sticker names its piece and says so, and two on one page name no one (N3 N8)', async ({ page, browser }) => {
    const [who, other] = await page.evaluate(async () => {
      const { labels } = (await window.issueScanLabels('sci8')).data;
      return window
        .getStudents('sci8')
        .slice(0, 2)
        .map(({ id }) => ({
          id,
          code: labels.find(each => each.enrollment_id === id).code,
        }));
    });
    const paper = await browser.newPage();
    await paper.addScriptTag({ path: 'vendor/qrcode.js' });
    await paper.evaluate(
      sheets => {
        const sticker = code => {
          const qr = window.qrcode(1, 'Q');
          qr.addData(`FVS${code}`, 'Alphanumeric');
          qr.make();
          return `<div style="margin: 24px">${qr.createSvgTag({ cellSize: 3, margin: 12 })}</div>`;
        };
        document.body.innerHTML = sheets
          .map(
            (codes, at) =>
              `<div style="${at ? 'break-before: page' : ''}">${codes.map(sticker).join('')}<p>Work</p></div>`,
          )
          .join('');
      },
      [[who.code], [who.code, other.code]],
    );
    const pdf = await paper.pdf();
    await paper.close();
    await page.bringToFront();
    await drop(page.getByRole('heading', { level: 1 }), ['Period 2.pdf'], 'application/pdf', pdf);
    const pieces = page.locator('[data-piece]');
    await pieces.first().waitFor(); // the scan is read
    await expect(pieces).toHaveCount(2);
    await expect(pieces.first()).toContainText('By Sticker');
    await expect(pieces.nth(1)).not.toContainText('By Sticker');
    await expect(pieces.nth(1).getByRole('combobox')).toHaveValue('');
    await button(page, 'Match the Named Pieces').click();
    await expect(page.locator(`[data-student="${who.id}"]`)).toContainText('Scan, page 1');
  });

  test('Grid shows a card for each student, and is kept (B2 B3)', async ({ page }) => {
    await button(page, 'Grid').click();
    await drop(rows(page).first(), ['a.jpg']);
    await expect(rows(page).first().locator('img').first()).toBeVisible();
    await button(page, /^Take this file off/).click();
    await page.reload();
    await expect(button(page, 'Grid')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Nothing is waiting.')).toBeVisible();
  });

  test('one pile, two classes: each file goes to its own class, and a name in both waits (P1 P4 P6 P7 P10 P12)', async ({
    page,
  }) => {
    const [first] = await page.getByRole('rowheader').allTextContents();
    await expect(page.getByText('This Pile Has Two Classes')).toHaveCount(0);
    await page.evaluate(name => {
      const { id } = window.createCourse({ name: 'Block C', gradeLevel: '8' });
      const [firstName, ...last] = name.split(' ');
      window.saveStudents(id, [
        { id: 's1', firstName: 'Ximena', lastName: 'Quill' },
        { id: 's2', firstName, lastName: last.join(' ') },
      ]);
      const lab = window.getAssessments('sci8').find(each => each.id === 'sci8a1');
      window.saveAssessments(id, [{ ...lab, id: 'their-lab', title: ' cell microscope  LAB' }]);
    }, first);
    await page.getByText('This Pile Has Two Classes').click();
    await expect(page.getByText('Both classes are listed.')).toBeVisible();
    await expect(page.getByText('Block C', { exact: true })).toBeVisible();
    await choose(page, button(page, 'Choose Files…'), [photo(`${first}.jpg`), photo('Ximena Quill.jpg')]);
    await expect(waits(page, `${first}.jpg`)).toContainText(`${first} · Block C`);
    await expect(row(page, 'Ximena Quill')).toContainText('Ximena Quill.jpg');
    await page.getByText('This Pile Has Two Classes').click();
    await expect(page.getByText('1 file from Block C went back to Waiting for a Student.')).toBeVisible();
    await expect(page.locator('[data-placed]')).toHaveCount(0);
    await page.getByText('This Pile Has Two Classes').click();
    await expect(page.getByText('1 waiting file was placed.')).toBeVisible();
    await button(waits(page, `${first}.jpg`), /^Take this file off/).click();
    await button(page, 'Add Work for 1 Student').click();
    await expect(page.getByRole('heading', { name: 'Added Work for 1 Student' })).toBeVisible();
    const sent = await page.evaluate(() => {
      const other = Object.keys(window.COURSES).find(id => window.COURSES[id].name === 'Block C');
      return window.getStudentSubmission(other, 's1', 'their-lab').files.length;
    });
    expect(sent).toBe(1);
  });

  test('Return places the one file it was pressed for, however long it is held', async ({ page }) => {
    const [first, , third] = await page.getByRole('rowheader').allTextContents();
    // One letter short, so it asks "Is this …?" and its first button is a yes.
    const close = `${third.replace('nn', 'n')}.jpg`;
    await choose(page, button(page, 'Choose Files…'), [photo('1.jpg'), photo(close), photo(`2 ${close}`)]);
    await expect(waiting(page).getByRole('button', { name: /^Yes, / })).toHaveCount(2);
    await button(waits(page, '1.jpg'), 'Choose a Student').click();
    await page.getByRole('textbox', { name: 'Type to find a student' }).fill(first);
    await page.keyboard.down('Enter');
    await page.keyboard.down('Enter'); // held: the key repeats
    await page.keyboard.up('Enter');
    await expect(row(page, first).getByText('1.jpg')).toBeVisible();
    await expect(waiting(page).locator('[data-file]')).toHaveCount(2);
    await expect(page.getByRole('button', { name: /^Yes, / }).first()).toBeFocused();
  });

  test('a double-click on a yes, or on ×, acts on one file', async ({ page }) => {
    const [, , third] = await page.getByRole('rowheader').allTextContents();
    const close = `${third.replace('nn', 'n')}.jpg`;
    await choose(page, button(page, 'Choose Files…'), [photo(close), photo(`2 ${close}`), photo(`3 ${close}`)]);
    const yes = waiting(page).getByRole('button', { name: /^Yes, / });
    await expect(yes).toHaveCount(3);
    await yes.first().dblclick();
    await expect(row(page, third).locator('[data-placed]')).toHaveCount(1);
    await expect(yes).toHaveCount(2);
    await waiting(page)
      .getByRole('button', { name: /^Take this file off/ })
      .first()
      .dblclick();
    await expect(yes).toHaveCount(1);
  });

  test('a double-click on × in a student’s row takes off one file', async ({ page }) => {
    const placed = rows(page).first().locator('[data-placed]');
    await drop(rows(page).first(), ['1.jpg', '2.jpg', '3.jpg']);
    await expect(placed).toHaveCount(3);
    await placed
      .first()
      .getByRole('button', { name: /^Take this file off/ })
      .dblclick();
    await expect(placed).toHaveCount(2);
  });

  test('Back finds a class by the id it had before the server named it, with another class open since', async ({
    page,
  }) => {
    await page.evaluate(() => {
      const { entryId } = window._registerPendingCreate('sci8', 'course', 'sci8', 'create_course');
      window._onCreateLanded(entryId, 'e2e00000-0000-4000-8000-000000000020');
    });
    await expect(rows(page).first()).toBeVisible();
    await button(page, 'Account menu').click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/settings/);
    await page.evaluate(() => window.switchActiveCourse(window.createCourse({ name: 'Another Class' }).id));
    await page.goBack();
    await expect(page).toHaveURL(/course=sci8/);
    await expect(rows(page).first()).toBeVisible();
  });

  test('a student the server names meanwhile keeps their file, what is said of it, and the keyboard’s place', async ({
    page,
  }) => {
    const [ID, LAB_ID] = [1, 2].map(n => `e2e00000-0000-4000-8000-00000000001${n}`);
    const named = (kind, from, to) => page.evaluate(ids => window._rekey('sci8', ...ids), [kind, from, to]);
    const them = rows(page).first();
    const old = await them.getAttribute('data-student');
    let answer;
    const asked = new Promise(done => {
      void page.route('**/vendor/pdfjs/**', route => {
        answer ??= () => route.abort();
        done();
      });
    });
    await drop(them, ['essay.pdf'], 'application/pdf', Buffer.from('%PDF-1.4'));
    await asked;
    await them.getByRole('button').first().focus();
    await named('student', old, ID);
    await expect(them).toHaveAttribute('data-student', ID);
    await expect(them).toContainText('Reading…');
    await expect(them.getByRole('button').first()).toBeFocused();
    await answer();
    await expect(them.getByRole('alert')).toContainText("The PDF reader couldn't load.");

    // Back to a page whose address has the assessment's first id.
    await named('assessment', 'sci8a1', LAB_ID);
    await expect(them).toBeVisible();
    await button(page, 'Account menu').click();
    await page.getByRole('menuitem', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/settings/);
    await page.goBack();
    await expect(them).toHaveAttribute('data-student', ID);
  });

  test('a new release waits while a file is on the page', async ({ page }) => {
    const held = () => page.evaluate(() => [...window._autoUpdate.held]);
    await drop(rows(page).first(), ['a.jpg']);
    await expect(rows(page).first()).toContainText('a.jpg');
    await expect.poll(held).toEqual(['add work']);
    await button(page, 'Take this file off: a.jpg').click();
    await expect.poll(held).toEqual([]);
  });

  test('a file held over its own row has nowhere to go, and over another says who gets it', async ({ page }) => {
    await drop(rows(page).first(), ['a.jpg']);
    await page.getByText('a.jpg').hover();
    await page.mouse.down();
    const over = async at => {
      const box = await rows(page).nth(at).boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
      await page.mouse.move(box.x + box.width / 2 + 5, box.y + box.height / 2);
    };
    await over(1);
    await expect(page.getByText(/^Drop to Move to /)).toHaveCount(1);
    await over(0);
    await expect(page.getByText(/^Drop to Move to /)).toHaveCount(0);
    await page.mouse.up();
    await expect(rows(page).first()).toContainText('a.jpg');
  });

  test('files dropped on one student go on in the order of their names', async ({ page }) => {
    await drop(rows(page).first(), ['Page 10.jpg', 'Page 2.jpg']);
    await expect(
      rows(page)
        .first()
        .getByText(/^Page \d+\.jpg$/),
    ).toHaveText(['Page 2.jpg', 'Page 10.jpg']);
  });

  test('an assessment that isn’t there says so, not that there are no students', async ({ page }) => {
    await page.goto(NEW_APP + '/add-work?class=sci8&assessment=gone');
    await expect(page.getByText('Work Can’t Be Added Here')).toBeVisible();
  });
});

test('work added from the Work Wall is on the wall and in the Grader, as the teacher’s (V1)', async ({ page }) => {
  test.setTimeout(60_000);
  await openDemo(page);
  await page.goto(NEW_APP + '/assignments?course=sci8&open=sci8a1');
  await button(page, 'More for Cell Microscope Lab').click();
  await page.getByRole('menuitem', { name: 'Work Wall' }).click();
  const wall = page.getByRole('dialog', { name: 'Work Wall' });
  await wall.getByRole('link', { name: 'Add Work' }).click();
  const empty = rows(page).filter({ hasText: 'Nothing in' }).first();
  const who = await empty.getByRole('rowheader').textContent();
  await drop(row(page, who), ['new.jpg']);
  await button(page, 'Add Work for 1 Student').click();
  await button(page, 'Done').click();
  const card = wall
    .getByRole('button')
    .filter({ hasText: who.split(' ')[0] })
    .first();
  await expect(card.getByRole('img').or(card.locator('img'))).toBeVisible();
  await card.click();
  await expect(page.getByText(/^Added by you/i).first()).toBeVisible();
});

/** A photo that says where it was taken, as a phone's does. */
function photoWithPlace() {
  const bytes = readFileSync(PHOTO);
  const note = Buffer.from('Exif\0\0TAKEN-AT-HOME');
  const size = Buffer.alloc(2);
  size.writeUInt16BE(note.length + 2);
  return Buffer.concat([bytes.subarray(0, 2), Buffer.from([0xff, 0xe1]), size, note, bytes.subarray(2)]);
}
/** Whether any photo kept on this device has these words in it. */
const isKeptWith = (page, words) =>
  page.evaluate(async words => {
    const all = await Promise.all(
      window.PhotoQueue.pages().map(async ({ id }) => (await window.PhotoQueue.blobs(id)).photo.text()),
    );
    if (!all.length) throw new Error('No photo is kept.');
    return all.some(text => text.includes(words));
  }, words);

/** A signed-in class of one student and one assessment, with nothing in. */
async function signedIn(page) {
  const [cid, sid, aid] = [1, 2, 3].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  await mockAuth(page);
  await page.addInitScript(
    ([course, student, lab]) => {
      localStorage.setItem('gb-courses', JSON.stringify({ [course.id]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: course.id }));
      localStorage.setItem('gb-students-' + course.id, JSON.stringify([student]));
      localStorage.setItem('gb-assessments-' + course.id, JSON.stringify([lab]));
    },
    [
      { ...TEST_COURSE, id: cid },
      { ...TEST_STUDENTS[0], id: sid },
      { id: aid, title: 'Leaf Lab', date: '2026-10-20' },
    ],
  );
  await page.goto(`${NEW_APP}/add-work?class=${cid}&assessment=${aid}`);
  await expect(rows(page)).toHaveCount(1);
  return { cid, sid, aid };
}

test('pages refused after the page was left are back on the student next time, and gone once taken off (E10 R3 U8)', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const ids = await signedIn(page);
  // The server says nothing of the upload until it is told to. By then the student has handed in.
  await page.evaluate(({ sid, aid }) => {
    const { rpc } = window._supabase;
    const submissions = [];
    const answers = {
      list_course_submissions_since: () => ({
        course: {},
        assessments: [],
        submissions,
        version: `v${submissions.length}`,
      }),
      start_work_upload: () =>
        new Promise(done => {
          window.__studentIsFirst = () => {
            const at = '2026-10-21T17:00:00Z';
            const files = [{ id: 'e2e00000-0000-4000-8000-000000000009', page: 1, added_by: 'student' }];
            const own = {
              assessment_id: aid,
              enrollment_id: sid,
              version: 1,
              state: 'sent',
              sent_by: 'student',
              files,
            };
            submissions.push({ ...own, id: 'e2e00000-0000-4000-8000-000000000008', sent_at: at, created_at: at });
            done({ result: 'already_sent' });
          };
        }),
    };
    window._supabase.rpc = async (name, params) =>
      answers[name] ? { data: await answers[name](), error: null } : rpc(name, params);
  }, ids);
  await button(page, 'Try Again').click();
  await expect(rows(page).first()).toContainText('Nothing in');
  await drop(rows(page).first(), ['a.jpg'], 'image/jpeg', photoWithPlace());
  await button(page, 'Add Work for 1 Student').click();
  // Nothing can be changed or closed while it runs.
  await expect(button(page, 'Cancel')).toBeDisabled();
  await expect(button(page, 'Back')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(rows(page).first().locator('xpath=ancestor::*[@inert]')).toHaveCount(1);
  await expect(rows(page).first()).toContainText('Adding…', { timeout: 15_000 });
  expect(await isKeptWith(page, 'TAKEN-AT-HOME')).toBe(false);
  await page.getByRole('link', { name: 'Assignments' }).click();
  await expect(rows(page)).toHaveCount(0);
  await page.evaluate(() => window.__studentIsFirst());
  await page.goBack();
  const first = TEST_STUDENTS[0].preferred || TEST_STUDENTS[0].firstName;
  await expect(rows(page).first()).toContainText(`Not added. Work from ${first} came in first.`);
  await expect(rows(page).first()).toContainText('1 Photo, ');
  const placed = rows(page).first().locator('[data-placed]');
  await expect(placed).toContainText('1 Page');
  await expect.poll(() => placed.locator('img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  // Nothing goes until the teacher says what to do with it.
  await expect(button(page, 'Add Work for 0 Students')).toBeDisabled();
  await placed.getByRole('button', { name: /^Take this file off/ }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('gb-work-uploads'))).toBeNull();
});

test('a class that didn’t load is not called one with no students, and Try Again brings it', async ({ page }) => {
  // Server ids: only those are sent.
  const [cid, sid, aid] = [1, 2, 3].map(n => `e2e00000-0000-4000-8000-00000000000${n}`);
  await mockAuth(page);
  await page.addInitScript(
    ([course, student, lab]) => {
      window.__e2eFailReads = true;
      localStorage.setItem('gb-courses', JSON.stringify({ [course.id]: course }));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: course.id }));
      localStorage.setItem('gb-students-' + course.id, JSON.stringify([student]));
      localStorage.setItem('gb-assessments-' + course.id, JSON.stringify([lab]));
    },
    [
      { ...TEST_COURSE, id: cid },
      { ...TEST_STUDENTS[0], id: sid },
      { id: aid, title: 'Leaf Lab', date: '2026-10-20' },
    ],
  );
  await page.goto(`${NEW_APP}/add-work?class=${cid}&assessment=${aid}`);
  await expect(page.getByRole('alert')).toContainText('This Class Didn’t Load');
  await expect(page.getByText('No Students Yet')).toHaveCount(0);
  const { firstName, lastName } = TEST_STUDENTS[0];
  await drop(page.getByRole('alert'), [`${firstName} ${lastName}.jpg`]);
  const cursor = await page.getByRole('alert').evaluate(element => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([], 'a.jpg'));
    // Chrome ignores what is set on one a script made, so this one keeps it.
    Object.defineProperty(dataTransfer, 'dropEffect', { value: 'copy', writable: true });
    element.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer }));
    return dataTransfer.dropEffect;
  });
  expect(cursor).toBe('none');
  await page.evaluate(() => (window.__e2eFailReads = false));
  await button(page, 'Try Again').click();
  await expect(rows(page)).toHaveCount(1);
  // Dropped while there was no class to match it to.
  await expect(page.locator('[data-file], [data-placed]')).toHaveCount(0);
  // This server has no answer yet for what is in, so nobody is said to have nothing.
  await expect(page.getByRole('alert')).toContainText('What’s already in didn’t load.');
  await expect(page.getByText('Nothing in')).toHaveCount(0);
  await page.evaluate(() => {
    const { rpc } = window._supabase;
    window._supabase.rpc = (name, params) =>
      name === 'list_course_submissions_since'
        ? Promise.resolve({ data: { course: {}, assessments: [], submissions: [], version: 'v1' }, error: null })
        : rpc(name, params);
  });
  await button(page, 'Try Again').click();
  await expect(page.getByText('Nothing in')).toHaveCount(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
