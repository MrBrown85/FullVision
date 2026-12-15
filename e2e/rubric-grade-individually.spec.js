import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { clickToolbarItem } from './helpers.js';
import { appBooted } from './app-booted.js';

/* A rubric keeps Grade Individually as a default, G6 (docs/plans/graded-for-plan.md): the tick on each criterion in
   the Rubric Bank's editor window, saved with the rubric; a new Group piece takes a copy when the rubric is attached,
   and editing the rubric later never changes that piece. Demo Mode, Science 8, the Science Fair Proposal's rubric cut
   to two criteria. At 1280 wide, and at 820 and 744, in the page’s font and a wide one. Screenshots go to G6_SHOTS when it is set. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const SHOTS = process.env.G6_SHOTS || '';

test.beforeEach(({ page }) => demoStudentPageOff(page));

async function setUp(page, { wide = false, throttled = false, width = 1280 } = {}) {
  if (throttled) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.setViewportSize({ width, height: 900 });
  if (wide)
    await page.addInitScript(css => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = css;
        document.head.appendChild(s);
      });
    }, WIDE);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  return page.evaluate(() => {
    const a = getAssessments('sci8').find(x => x.title === 'Science Fair Proposal');
    const rubrics = getRubrics('sci8');
    const rubric = rubrics.find(r => r.id === a.rubricId);
    rubric.criteria = rubric.criteria.slice(0, 2);
    saveRubrics('sci8', rubrics);
    return { rid: rubric.id, name: rubric.name, crits: rubric.criteria.map(c => c.id) };
  });
}

async function openEditor(page, name) {
  await page.evaluate(() => window.Router.navigate('/assignments?course=sci8'));
  await clickToolbarItem(page, 'more', 'openRubricBank');
  const bank = page.getByRole('dialog', { name: 'Rubric Bank' });
  await expect(bank).toBeVisible();
  await bank.locator('.rb-row', { hasText: name }).click();
  await expect(bank.locator('.rb-title')).toHaveText(name);
  return bank;
}
const defaults = page => page.locator('#rubric-modal .af-each[data-each-default]');
const rubricTicks = (page, rid) =>
  page.evaluate(id => getRubricById('sci8', id).criteria.map(c => !!c.gradeIndividually), rid);
async function shot(page, locator, name) {
  if (SHOTS) await locator.screenshot({ path: `${SHOTS}/${name}.png` });
}

for (const throttled of [false, true]) {
  test(`the Rubric Bank’s editor keeps the default; a new Group piece takes a copy${throttled ? ', CPU slowed 4×' : ''}`, async ({
    page,
  }) => {
    const info = await setUp(page, { throttled });
    let bank = await openEditor(page, info.name);
    await bank.getByRole('button', { name: 'Edit Rubric' }).click();
    await expect(page.locator('#rubric-modal')).toBeVisible();
    await expect(defaults(page)).toHaveCount(2);
    await expect(defaults(page).first()).toHaveAttribute('role', 'checkbox');
    await expect(defaults(page).first()).toHaveAttribute('aria-checked', 'false');
    await expect(defaults(page).first()).toHaveAttribute('title', 'Used when this rubric is on pair or group work.');
    await expect(page.locator('#rubric-modal .af-each[data-each-row]')).toHaveCount(0);
    await defaults(page).nth(1).click();
    await expect(defaults(page).nth(1)).toHaveAttribute('aria-checked', 'true');
    // The keyboard: Space unticks and ticks again, and focus stays on it.
    await defaults(page).nth(1).focus();
    await page.keyboard.press('Space');
    await expect(defaults(page).nth(1)).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Space');
    await expect(defaults(page).nth(1)).toHaveAttribute('aria-checked', 'true');
    await expect(defaults(page).nth(1)).toBeFocused();
    if (!throttled) await shot(page, page.locator('#rubric-modal .af-ge-card'), 'bank-editor-ticked');
    // Not saved until Save.
    expect(await rubricTicks(page, info.rid)).toEqual([false, false]);
    await page.locator('#rubric-modal [data-action="geSave"]').click();
    await expect(page.locator('#rubric-modal')).toHaveCount(0);
    expect(await rubricTicks(page, info.rid)).toEqual([false, true]);

    // A new piece with this rubric, made Group: its rows start from the defaults.
    bank = await openEditor(page, info.name);
    await bank.getByRole('button', { name: 'Use in New Assessment' }).click();
    await expect(page.locator('#af-title')).toBeVisible();
    await page.fill('#af-title', 'Jigsaw G6');
    await page.locator('#af-category').selectOption({ index: 1 });
    await page.locator('.af-collab-btn[data-collab="group"]').click();
    const ticks = page.locator('.af-card-scoring .af-each[data-each-row]');
    await expect(ticks).toHaveCount(2);
    await expect(ticks.nth(0)).toHaveAttribute('aria-checked', 'false');
    await expect(ticks.nth(1)).toHaveAttribute('aria-checked', 'true');
    if (!throttled) await shot(page, page.locator('.af-card-scoring'), 'new-group-piece-seeded');
    const scores = await page.evaluate(() => JSON.stringify(getScores('sci8')));
    await page.locator('[data-action="saveNewAssess"]:not([data-draft])').click();
    await expect(page.locator('#af-title')).toHaveCount(0);
    const made = () => page.evaluate(() => getAssessments('sci8').find(a => a.title === 'Jigsaw G6'));
    expect((await made()).eachStudent).toEqual([info.crits[1]]);
    expect(await page.evaluate(() => JSON.stringify(getScores('sci8')))).toBe(scores);

    // Editing the rubric's defaults later never changes the piece.
    bank = await openEditor(page, info.name);
    await bank.getByRole('button', { name: 'Edit Rubric' }).click();
    await defaults(page).nth(0).click();
    await defaults(page).nth(1).click();
    await page.locator('#rubric-modal [data-action="geSave"]').click();
    await expect(page.locator('#rubric-modal')).toHaveCount(0);
    expect(await rubricTicks(page, info.rid)).toEqual([true, false]);
    expect((await made()).eachStudent).toEqual([info.crits[1]]);
    const aid = (await made()).id;
    await page.evaluate(() => window.Router.navigate('/assignments?course=sci8'));
    await page.waitForSelector('#ac-' + aid);
    await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), aid);
    await expect(ticks.nth(0)).toHaveAttribute('aria-checked', 'false');
    await expect(ticks.nth(1)).toHaveAttribute('aria-checked', 'true');
  });
}

test('a rubric built on the form for Group work keeps the piece’s ticks as its own defaults', async ({ page }) => {
  await setUp(page);
  await page.goto('/assignments?course=sci8');
  await page.locator('[data-action="showNewForm"]').first().click();
  await page.fill('#af-title', 'Jigsaw Built');
  await page.locator('#af-category').selectOption({ index: 1 });
  await page.locator('.af-collab-btn[data-collab="group"]').click();
  await page.locator('[data-action="geAddCrit"]').click();
  const ticks = page.locator('.af-ge-card .af-each[data-each-row]');
  await expect(ticks).toHaveCount(2);
  await expect(ticks.nth(0)).toHaveAttribute('aria-checked', 'false');
  await ticks.nth(0).click();
  await expect(ticks.nth(0)).toHaveAttribute('aria-checked', 'true');
  await page.locator('[data-action="saveNewAssess"]:not([data-draft])').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  const out = await page.evaluate(() => {
    const a = getAssessments('sci8').find(x => x.title === 'Jigsaw Built');
    const r = getRubricById('sci8', a.rubricId);
    return {
      each: a.eachStudent,
      ids: r.criteria.map(c => c.id),
      ticks: r.criteria.map(c => !!c.gradeIndividually),
      r,
    };
  });
  expect(out.each).toEqual([out.ids[0]]);
  expect(out.ticks).toEqual([true, false]);
  expect(JSON.stringify(out.r)).not.toContain('_heldCopy');
});

test('Edit a Copy on a Group piece: the copy keeps the defaults it was copied with, whatever the form ticks', async ({
  page,
}) => {
  const info = await setUp(page);
  const aid = await page.evaluate(rid => {
    const list = getAssessments('sci8');
    const a = list.find(x => x.rubricId === rid);
    const rubrics = getRubrics('sci8');
    rubrics.find(r => r.id === rid).criteria[1].gradeIndividually = true;
    saveRubrics('sci8', rubrics);
    const sc = getScores('sci8');
    Object.keys(sc).forEach(sid => (sc[sid] = sc[sid].filter(e => e.assessmentId !== a.id)));
    saveScores('sci8', sc);
    const ids = sortStudents(getStudents('sci8'), 'lastName').map(s => s.id);
    a.collaboration = 'group';
    a.groups = [ids.slice(0, 4), ids.slice(4, 8)];
    a.eachStudent = [];
    saveAssessments('sci8', list);
    return a.id;
  }, info.rid);
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('#ac-' + aid);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), aid);
  await expect(page.locator('#af-title')).toBeVisible();
  await page.locator('[data-action="editRubricFromForm"]').click();
  await page.locator('.af-dialog-card button', { hasText: 'Edit a Copy for' }).click();
  await page.locator('#rubric-modal [data-action="geSave"]').click();
  await expect(page.locator('#rubric-modal')).toHaveCount(0);
  const ticks = page.locator('.af-card-scoring .af-each[data-each-row]');
  await expect(ticks).toHaveCount(2);
  // The piece's own ticks (none), not the copied defaults.
  await expect(ticks.nth(1)).toHaveAttribute('aria-checked', 'false');
  await ticks.nth(0).click();
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  const out = await page.evaluate(id => {
    const a = getAssessments('sci8').find(x => x.id === id);
    const r = getRubricById('sci8', a.rubricId);
    return { each: a.eachStudent, ids: r.criteria.map(c => c.id), ticks: r.criteria.map(c => !!c.gradeIndividually) };
  }, aid);
  expect(out.ids).not.toContain(info.crits[0]);
  expect(out.each).toEqual([out.ids[0]]);
  expect(out.ticks).toEqual([false, true]);
  expect(await rubricTicks(page, info.rid)).toEqual([false, true]);
});

for (const width of [1280, 820, 744])
  for (const wide of [false, true]) {
    test(`the tick fits its criterion cell at ${width}${wide ? ', in a wide font' : ''}`, async ({ page }) => {
      const info = await setUp(page, { wide, width });
      const bank = await openEditor(page, info.name);
      await bank.getByRole('button', { name: 'Edit Rubric' }).click();
      await expect(defaults(page)).toHaveCount(2);
      // The window pops in (scale 0.98 to 1): measure once it is still.
      await page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().map(a => a.finished)]));
      // As the form's tick is held (e2e/graded-for-form.spec.js): inside its cell, never clipped or squeezed, its box
      // inside it; in the app's font one line and 32 px tall, ticked (bolder) or not.
      const check = () =>
        page.evaluate(() =>
          [...document.querySelectorAll('#rubric-modal .af-each[data-each-default]')].map(b => {
            const cell = b.closest('th, td').getBoundingClientRect();
            const r = b.getBoundingClientRect();
            const name = b.querySelector('.af-sw-kind-name');
            const nameH = name.getBoundingClientRect().height;
            const box = b.querySelector('.af-sw-box').getBoundingClientRect();
            const bad = [];
            if (r.left < cell.left - 0.5 || r.right > cell.right + 0.5) bad.push('outside its cell');
            if (name.scrollWidth > name.clientWidth + 1) bad.push('clipped');
            if (box.right > r.right - 4 || box.top < r.top || box.bottom > r.bottom) bad.push('box outside the tick');
            if (r.height < 14 + nameH - 0.5) bad.push('squeezed ' + r.height);
            return { bad, lines: Math.round(nameH / 18), h: r.height };
          }),
        );
      for (const pass of ['unticked', 'ticked']) {
        if (pass === 'ticked') {
          await defaults(page).nth(0).click();
          await defaults(page).nth(1).click();
          await expect(page.locator('#rubric-modal .af-each.is-on')).toHaveCount(2);
        }
        const out = await check();
        expect(
          out.map(t => t.bad),
          pass,
        ).toEqual([[], []]);
        if (!wide && width === 1280) {
          expect(
            out.map(t => t.lines),
            JSON.stringify(out),
          ).toEqual([1, 1]);
          expect(
            out.every(t => Math.abs(t.h - 32) < 0.5),
            JSON.stringify(out),
          ).toBe(true);
        }
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(page, page.locator('#rubric-modal .af-ge-card'), `bank-editor-${width}${wide ? '-wide' : ''}`);
    });
  }
