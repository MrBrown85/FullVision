import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* The Assignments page's grading list on group work whose rows split (teacher/assign-group-lines.ts;
   docs/plans/graded-for-plan.md). Found Dec 2 in Demo Mode on Light Refraction Lab, Aiden and Olivia's pair piece:
   a row ticked Grade Individually was drawn as one row for the pair, and a level chosen there was saved for Aiden
   alone. Now each member has their own line on such a row, and on a row one member is apart on; the group's line
   writes only for the members with the group. */

const AIDEN = 'st16';
const OLIVIA = 'st17';
const AID = 'sci8a21';
const INQUIRY = 'crit_sci8_lab_inquiry';
const DATA = 'crit_sci8_lab_data';
const COMM = 'crit_sci8_lab_comm';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const SHOTS = 'test-results/group-lines-shots/';

/* Demo Mode with Scientific Inquiry Graded Individually and Olivia apart on Data & Analysis. `checklists`: whether
   the Advanced rubric's checklists are open (the list's default) or hidden. */
async function setUp(page, { checklists = 'hide', apart = true } = {}) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/\/dashboard/);
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const ok = await page.evaluate(
    ({ aid, olivia, inquiry, data, apart, checklists }) => {
      localStorage.setItem('rsg-checklists', checklists);
      const each = setRowForEachStudent('sci8', aid, inquiry, true);
      return each && (!apart || setApartOnRow('sci8', aid, olivia, data, true));
    },
    { aid: AID, olivia: OLIVIA, inquiry: INQUIRY, data: DATA, apart, checklists },
  );
  expect(ok).toBe(true);
  await page.goto('/assignments?course=sci8');
  await page.locator(`[data-action="toggleAssess"][data-aid="${AID}"]`).click();
  const block = page.locator(`#ac-${AID} .rsg-student`).first();
  await expect(block.locator('.rsg-student-head .rsg-student-name')).toHaveText('Group 1');
  return block;
}

const row = (block, sid, crit) => block.locator(`.rsg-criterion-row[data-student="${sid}"][data-criterion="${crit}"]`);
const held = page =>
  page.evaluate(
    ({ aid, ids }) =>
      ids.map(sid =>
        Object.fromEntries(
          (getScores('sci8')[sid] || [])
            .filter(e => e.assessmentId === aid)
            .map(e => [e.tagId, e.score + (e.mod > 0 ? '+' : e.mod < 0 ? '-' : '')]),
        ),
      ),
    { aid: AID, ids: [AIDEN, OLIVIA] },
  );

test.use({ viewport: { width: 1440, height: 1000 } });

test('a level on a row Graded Individually is the member’s alone; the group’s row reaches both', async ({ page }) => {
  const block = await setUp(page, { apart: false });
  const each = block.locator('.gfl-rows.is-each');
  await expect(each).toHaveAttribute('aria-label', 'Scientific Inquiry, Graded Individually');
  await expect(each.locator('.gfl-who')).toHaveText(['ASAiden Singh', 'OTOlivia Tam']);

  await row(block, OLIVIA, INQUIRY).locator('.rsg-level.l3').click();
  expect(await held(page)).toEqual([{}, { [INQUIRY]: '3' }]);
  await row(block, AIDEN, INQUIRY).locator('.rsg-level.l2').click();
  await row(block, AIDEN, COMM).locator('.rsg-level.l4').click();
  expect(await held(page)).toEqual([
    { [INQUIRY]: '2', [COMM]: '4' },
    { [INQUIRY]: '3', [COMM]: '4' },
  ]);
  await expect(row(block, OLIVIA, INQUIRY).locator('.rsg-level.active')).toHaveClass(/\bl3\b/);
  const separately = await page.evaluate(aid => getAssessments('sci8').find(a => a.id === aid).gradedSeparately, AID);
  expect(separately || []).toEqual([]);

  // Olivia's comment there is her line of her own (critOwn), the field the graders write on such a row.
  await row(block, OLIVIA, INQUIRY).locator('.rsg-crit-comment').click();
  await page.keyboard.type('Name the variable you changed');
  await page.keyboard.press('Escape');
  const notes = await page.evaluate(
    ({ aid, ids, crit }) =>
      ids.map(sid => {
        const e = (getScores('sci8')[sid] || []).find(x => x.assessmentId === aid && x.tagId === crit) || {};
        return [e.critOwn || '', e.critNote || ''];
      }),
    { aid: AID, ids: [AIDEN, OLIVIA], crit: INQUIRY },
  );
  expect(notes).toEqual([
    ['', ''],
    ['Name the variable you changed', ''],
  ]);
  await expect(row(block, OLIVIA, INQUIRY).locator('.rsg-crit-note')).toHaveText('Name the variable you changed');
});

test('a member apart on a row has a line of their own; keys and Fill Row follow the lines', async ({ page }) => {
  const block = await setUp(page);
  // Data & Analysis: its name, the pair's line (drawn for Aiden, named for the group), then Olivia's own.
  await expect(block.locator(`.rsg-criterion-row[data-criterion="${DATA}"]`)).toHaveCount(2);
  await expect(block.locator('[aria-label="Data & Analysis, Graded for the Group"]')).toHaveCount(1);
  await expect(block.locator('[aria-label="Data & Analysis, Graded Separately"]')).toHaveCount(1);
  await expect(row(block, AIDEN, DATA).locator('.gfl-who.is-group')).toHaveText('Group 1');
  await expect(row(block, OLIVIA, DATA).locator('.gfl-who')).toContainText('Olivia Tam');
  await expect(row(block, OLIVIA, DATA).locator('.student-avatar')).toHaveCSS('width', '28px');

  await row(block, AIDEN, DATA).locator('.rsg-level.l3').click();
  expect(await held(page)).toEqual([{ [DATA]: '3' }, {}]);
  // The keys on Olivia's own line write for her.
  await row(block, OLIVIA, DATA).locator('.rsg-criterion-name').click();
  await page.keyboard.press('1');
  await row(block, OLIVIA, DATA).locator('.rsg-criterion-name').click();
  await page.keyboard.press('+');
  expect(await held(page)).toEqual([{ [DATA]: '3' }, { [DATA]: '1+' }]);

  // Fill Row on the pair: every line the block shows.
  await block.locator('.rsg-student-head .row-fill-btn').click();
  await block.locator('.col-fill-menu.open [data-score="2"]').click();
  const two = { [INQUIRY]: '2', [DATA]: '2', [COMM]: '2' };
  expect(await held(page)).toEqual([two, two]);
  await expect(page.locator('#undo-toast')).toContainText('Row filled');
});

test('with the CPU slowed, clicks and keys on the lines still land on the right student', async ({ page }) => {
  const block = await setUp(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await row(block, OLIVIA, INQUIRY).locator('.rsg-level.l4').click();
  await row(block, AIDEN, INQUIRY).locator('.rsg-level.l1').click();
  await row(block, AIDEN, DATA).locator('.rsg-criterion-name').click();
  await page.keyboard.press('3');
  // The key moved down to Olivia's own Data & Analysis line.
  await page.keyboard.press('2');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  expect(await held(page)).toEqual([
    { [INQUIRY]: '1', [DATA]: '3' },
    { [INQUIRY]: '4', [DATA]: '2' },
  ]);
});

for (const width of [1280, 1440, 1680]) {
  for (const face of ['page', 'wide']) {
    test(`the lines fit at ${width} in the ${face} font`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1000 });
      const block = await setUp(page);
      if (face === 'wide') await page.addStyleTag({ content: WIDE });
      await row(block, OLIVIA, INQUIRY).locator('.rsg-level.l3').click();
      await row(block, AIDEN, DATA).locator('.rsg-level.l2').click();
      await block.scrollIntoViewIfNeeded();
      // Each face and name (a member's, or the group's) stays inside the row's name column; the levels line up.
      const bad = await block.evaluate(el =>
        Array.from(el.querySelectorAll('.gfl-rows .rsg-criterion-row')).flatMap(r => {
          const side = r.querySelector('.rsg-criterion-side').getBoundingClientRect();
          const out = [];
          r.querySelectorAll('.gfl-who, .gfl-who .rsg-criterion-name').forEach(x => {
            const b = x.getBoundingClientRect();
            if (b.right > side.right + 0.5 || x.scrollWidth > x.clientWidth + 1) out.push(x.className);
          });
          const levels = r.querySelector('.rsg-levels').getBoundingClientRect();
          const group = el.querySelector('.rsg-criterion-row:not(.gfl-rows .rsg-criterion-row) .rsg-levels');
          if (Math.abs(levels.left - group.getBoundingClientRect().left) > 0.5) out.push('levels');
          return out;
        }),
      );
      expect(bad).toEqual([]);
      await page.screenshot({ path: `${SHOTS}list-${width}-${face}.png` });
    });
  }
}

test('dark mode, and the checklists open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  const block = await setUp(page, { checklists: 'show' });
  await row(block, OLIVIA, INQUIRY).locator('.rsg-level.l3').click();
  await block.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}list-dark.png` });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.screenshot({ path: `${SHOTS}list-checklists.png` });
  // Each member's checklist is their own.
  await row(block, OLIVIA, INQUIRY).locator('.rsg-checklist input').first().check();
  const ticks = await page.evaluate(({ aid, ids }) => ids.map(sid => getRubricCheckIds('sci8', sid, aid).length), {
    aid: AID,
    ids: [AIDEN, OLIVIA],
  });
  expect(ticks).toEqual([0, 1]);
});
