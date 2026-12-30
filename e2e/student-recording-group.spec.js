import { test, expect } from '@playwright/test';
import { fits, named, contrast } from './student-card-fake.js';

/* A recording by a group of more than two, on the student's page (docs/plans/audio-submissions-plan.md, slice G4s;
   artboards 55 and 56): Demo Mode with the `recordings` flag on, on the `group` preset (8 people, 11 parts, 18:20,
   3 new) and the `crowd` preset (12 people, 30 parts, one very long name). The timing parts run again with the CPU
   slowed four times, and every fit runs in a wide font. */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function start(page, preset, { flag = true, slow = false, wide = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.goto('/s/#demo-card-' + preset);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  if (wide) await page.addStyleTag({ content: WIDE });
  return errors;
}

const open = async page => {
  await page
    .locator('.sp-piece', { hasText: 'The Conscription Crisis' })
    .locator('button[data-act="send-open"], button[data-act="rc-open"]')
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
};
const rows = page => page.locator('.sp-rec-grow');
const numbered = async page =>
  (await page.locator('.sp-rec-grow .sp-rec-row-name').allInnerTexts()).map(t => t.replace(/\s*New$/, ''));

/** Nothing sticks out sideways and no words are cut off inside a box. */
async function fit(page, what) {
  await fits(page);
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('#app button, #app .sp-rec-row-name, #app .sp-rec-who-name, #app .sp-rec-gnew-words')]
      .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
      .map(el => el.textContent.trim().slice(0, 40)),
  );
  expect(clipped, what).toEqual([]);
}

for (const slow of [false, true]) {
  test.describe(slow ? 'with the CPU slowed 4×' : 'at full speed', () => {
    test.beforeEach(() => {
      test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
    });

    test('the group screen: header, banner, Play New, filter, rows with their faces, the foot', async ({ page }) => {
      test.setTimeout(slow ? 120_000 : 45_000);
      const errors = await start(page, 'rec-group', { slow });
      await open(page);
      await expect(page.getByText('8 People')).toBeVisible();
      await expect(page.locator('.sp-rec-gnew')).toContainText('3 New Parts from Sam, Ines and Ali since you looked');
      await expect(page.getByRole('button', { name: 'All 11 Parts' })).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: 'Mine · 2' })).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByRole('button', { name: 'Play all the parts' })).toHaveText('18:20 in All');
      await expect(rows(page)).toHaveCount(11);
      await expect(rows(page).locator('.sp-rec-new')).toHaveCount(3);
      expect((await numbered(page))[3]).toBe('4 · Interview, Part 1');
      // A row with three speakers: who recorded it, who speaks, three faces in three colours.
      const four = rows(page).nth(3);
      await expect(four.locator('.sp-rec-row-line')).toHaveText('Recorded by Ali · Ali, Noor, Mateo · 3:12');
      await expect(four.locator('.sp-rec-faces')).toHaveAttribute('aria-label', 'Speaking: Ali, Noor, Mateo');
      const colours = await four
        .locator('.sp-rec-face')
        .evaluateAll(f => f.map(x => getComputedStyle(x).backgroundColor));
      expect(new Set(colours).size).toBe(3);
      await expect(rows(page).nth(0).locator('.sp-rec-row-line')).toHaveText('You and Jordan Kim · 1:50');
      // You are blue on your own phone.
      await expect(rows(page).nth(0).locator('.sp-rec-face').first()).toHaveCSS('background-color', 'rgb(0, 102, 204)');
      // Record a Part and Send stay at the bottom of the screen.
      const foot = page.locator('.sp-rec-foot');
      await expect(foot.getByRole('button', { name: 'Record Part' })).toBeVisible();
      await expect(foot.getByRole('button', { name: 'Hand In', exact: true })).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 300));
      await expect
        .poll(async () => {
          const box = await foot.boundingBox();
          return Math.round(box.y + box.height);
        })
        .toBe(844);
      await page.evaluate(() => window.scrollTo(0, 0));

      // Play New plays only the new parts, one player at a time.
      const play = page.getByRole('button', { name: 'Play the new parts' });
      await play.click();
      await expect(page.getByRole('button', { name: 'Pause the new parts' })).toBeVisible();
      expect(await page.evaluate(() => window.RecPlay.playingKey())).toBe('new');
      await page.getByRole('button', { name: 'Pause the new parts' }).click();
      await expect(page.getByRole('button', { name: 'Play the new parts' })).toBeVisible();
      await page.getByRole('button', { name: 'Play all the parts' }).click();
      await expect(page.getByRole('button', { name: 'Pause all the parts' })).toBeVisible();
      await page.getByRole('button', { name: 'Pause all the parts' }).click();
      expect(errors).toEqual([]);
    });

    test('Mine keeps each part’s number, counts only the student’s time, and All comes back', async ({ page }) => {
      test.setTimeout(slow ? 90_000 : 30_000);
      await start(page, 'rec-group', { slow });
      await open(page);
      await page.getByRole('button', { name: 'Mine · 2' }).click();
      await expect(rows(page)).toHaveCount(2);
      expect(await numbered(page)).toEqual(['1 · Opening', '6 · My Take']);
      await expect(page.locator('.sp-rec-gtotal')).toHaveText('3:10 in Mine');
      await expect(page.locator('.sp-rec-handle')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Mine · 2' })).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'All 11 Parts' }).click();
      await expect(rows(page)).toHaveCount(11);
      await expect(page.locator('.sp-rec-handle')).toHaveCount(11);
    });

    test('Who’s Speaking: tick people, they are saved, the recorder stays ticked', async ({ page }) => {
      test.setTimeout(slow ? 120_000 : 45_000);
      const errors = await start(page, 'rec-group', { slow });
      await open(page);
      await page.getByRole('button', { name: 'Open Interview, Part 1' }).click();
      await page.getByRole('button', { name: /^Speakers/ }).click();
      await expect(page.getByRole('heading', { name: /^Speakers/ })).toBeFocused();
      await expect(page.getByText('Ali recorded this part. Select everyone who speaks in it.')).toBeVisible();
      await expect(page.getByText('Part 4 · Interview, Part 1 · 3:12')).toBeVisible();
      const boxes = page.getByRole('checkbox');
      await expect(boxes).toHaveCount(8);
      // Ali first, then Noor and Mateo (already ticked), then the rest; each box is a 44 px target.
      const names = await boxes.evaluateAll(b => b.map(x => x.getAttribute('aria-label')));
      expect(names.slice(0, 3)).toEqual([
        'Ali Hussein speaks in this part',
        'Noor Amin speaks in this part',
        'Mateo Castro speaks in this part',
      ]);
      for (const b of await boxes.all()) {
        const r = await b.boundingBox();
        expect(r.width).toBeGreaterThanOrEqual(44);
        expect(r.height).toBeGreaterThanOrEqual(44);
      }
      await expect(page.getByRole('checkbox', { name: 'Ali Hussein speaks in this part' })).toBeChecked();
      await expect(page.getByRole('checkbox', { name: 'Ali Hussein speaks in this part' })).toBeDisabled();
      await expect(page.getByText('Recorded It')).toBeVisible();
      await expect(page.getByRole('checkbox', { name: 'Noor Amin speaks in this part' })).toBeChecked();
      await expect(page.getByRole('checkbox', { name: 'Jordan Kim speaks in this part' })).not.toBeChecked();
      await page.getByRole('checkbox', { name: 'Jordan Kim speaks in this part' }).check();
      await page.getByRole('checkbox', { name: 'Sam Blackwood speaks in this part' }).check();
      await page.getByRole('checkbox', { name: 'Noor Amin speaks in this part' }).uncheck();
      await page.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      // Saved: the row names them, and the data holds them.
      await expect(rows(page).nth(3).locator('.sp-rec-row-line')).toHaveText(
        'Recorded by Ali · Ali, Mateo, Jordan, Sam · 3:12',
      );
      await expect(rows(page).nth(3).locator('.sp-rec-face')).toHaveCount(3 + 1);
      const saved = await page.evaluate(async () => (await window.RecData.load('demo-rec-1')).parts[3].speakers);
      expect(saved).toEqual(['dm-ali', 'st5', 'st10', 'st3']);
      // Opened again, the ticks are as they were left.
      await page.getByRole('button', { name: 'Open Interview, Part 1' }).click();
      await page.getByRole('button', { name: /^Speakers/ }).click();
      await expect(page.getByRole('checkbox', { name: 'Sam Blackwood speaks in this part' })).toBeChecked();
      await expect(page.getByRole('checkbox', { name: 'Noor Amin speaks in this part' })).not.toBeChecked();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  });
}

test('anyone can rename and move a part, only the recorder gets Record Again and Delete', async ({ page }) => {
  await start(page, 'rec-group');
  await open(page);
  await page.getByRole('button', { name: 'Open Quebec Responds' }).click();
  await expect(page.getByRole('button', { name: 'Rename' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Move Up' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Delete Part' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Record Again' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Move Up' }).click();
  await expect.poll(async () => (await numbered(page))[1]).toBe('2 · Quebec Responds');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open Quebec Responds' }).click();
  await page.getByRole('button', { name: 'Rename' }).click();
  await page.locator('#sp-rec-name').fill('Quebec Answers');
  await page.getByRole('button', { name: 'Save Name' }).click();
  expect((await numbered(page))[1]).toBe('2 · Quebec Answers');
  // The part's own recorder can still delete (My Take is the student's).
  await page.getByRole('button', { name: 'Open My Take' }).click();
  await expect(page.getByRole('button', { name: 'Delete Part' })).toBeVisible();
});

test('a sent group keeps its list and faces, and can be unsent', async ({ page }) => {
  await start(page, 'rec-group');
  await open(page);
  await page.getByRole('button', { name: 'Hand In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
  await page.getByRole('button', { name: 'Withdraw' }).click();
  await page.getByRole('alertdialog', { name: 'Withdraw Work?' }).getByRole('button', { name: 'Withdraw' }).click();
  await expect(page.getByRole('button', { name: 'Hand In', exact: true })).toBeVisible();
  await expect(rows(page)).toHaveCount(11);
});

test('with the flag off nothing changes', async ({ page }) => {
  await start(page, 'rec-group', { flag: false });
  await expect(page.locator('.sp-piece', { hasText: 'The Conscription Crisis' })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => !!window.RecGroup && typeof window.RecStudent.on === 'function' && !window.RecStudent.on(),
    ),
  ).toBe(true);
  await expect(page.locator('.sp-rec-faces, .sp-rec-gnew, .sp-rec-below')).toHaveCount(0);
});

test.describe('thirty parts and twelve people', () => {
  for (const width of [320, 390, 430]) {
    for (const wide of [false, true]) {
      test(`everything fits at ${width} px${wide ? ' in a wide font' : ''}`, async ({ page }) => {
        test.setTimeout(60_000);
        await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
        await start(page, 'rec-crowd', { wide });
        await open(page);
        await expect(page.getByText('12 People')).toBeVisible();
        await expect(rows(page)).toHaveCount(30);
        await fit(page, 'your recording');
        // The cue says how many rows sit under the foot, and goes when there are none.
        const cue = page.locator('[data-gbelow]');
        await expect(cue).toBeVisible();
        const first = parseInt(await cue.innerText(), 10);
        expect(first).toBeGreaterThan(10);
        expect(first).toBeLessThan(30);
        await expect(cue).toHaveText(/^\d+ More Parts Below$/);
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(cue).toBeHidden();
        const last = rows(page).last();
        await expect(last).toBeInViewport();
        const above = await last.boundingBox();
        const footTop = (await page.locator('.sp-rec-foot').boundingBox()).y;
        expect(above.y + above.height).toBeLessThanOrEqual(footTop + 1);
        await fit(page, 'the end of the list');
        // The long name wraps inside its row.
        const long = page.locator('.sp-rec-grow', { hasText: 'Li Wei Zhang-Fernandez Okonkwo' }).first();
        await long.scrollIntoViewIfNeeded();
        await fit(page, 'a long name');
        // Who's Speaking with twelve people: every row reachable, Done in view.
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.getByRole('button', { name: 'Open Reactions Across the Prairies' }).click();
        await page.getByRole('button', { name: /^Speakers/ }).click();
        await expect(page.getByRole('checkbox')).toHaveCount(12);
        await expect(page.getByRole('button', { name: 'Done' })).toBeInViewport();
        await fit(page, 'who is speaking');
        await page.getByRole('checkbox', { name: /Li Wei Zhang-Fernandez Okonkwo speaks/ }).scrollIntoViewIfNeeded();
        await page.getByRole('checkbox', { name: /Li Wei Zhang-Fernandez Okonkwo speaks/ }).check();
        await expect(page.getByRole('checkbox', { name: /Li Wei Zhang-Fernandez Okonkwo speaks/ })).toBeChecked();
        await fit(page, 'who is speaking, ticked');
      });
    }
  }

  test('a ninth person repeats a colour, and the names and controls are all named', async ({ page }) => {
    await start(page, 'rec-crowd');
    await open(page);
    const colours = await page.evaluate(() => {
      const M = window.RecordingModel;
      const rec = { members: Array.from({ length: 12 }, (_, i) => ({ id: 'm' + i })), me: 'm0' };
      return rec.members.map(m => M.colour(rec.members, m.id, rec.me).solid);
    });
    expect(colours[0]).toBe('#0066cc');
    expect(colours[8]).toBe(colours[1]);
    await named(page);
  });

  test('the colours pass contrast on the group screen and on Who’s Speaking', async ({ page }) => {
    await start(page, 'rec-group');
    await open(page);
    await contrast(page);
    await page.getByRole('button', { name: 'Open Interview, Part 1' }).click();
    await page.getByRole('button', { name: /^Speakers/ }).click();
    await contrast(page);
  });
});
