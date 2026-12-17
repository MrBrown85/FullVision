/**
 * Group work graded two ways in the desktop grader (G3; docs/plans/graded-for-plan.md, the board Colin approved
 * Dec 2 2026). Demo Mode, Science 8: Cell Microscope Lab, cut to two criteria named as on the board (Notes and
 * Highlights, Simulation), with Students Send on and One per Group, made Group work: Group 2 is Priya Kaur, Jordan
 * Kim and Liam Chen (each sent their pages in the sample), Group 4 is six. Notes and Highlights is Graded
 * Individually. Each test names the board state it draws; FV_SHOTS=<dir> keeps a picture of each.
 */
import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

test.beforeEach(async ({ page }) => {
  await demoStudentPageOff(page);
  // FV_CPU=4 (or 6): the CPU slowed as on GitHub's runners (docs/testing.md, Timing).
  if (process.env.FV_CPU) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
  }
});
test.use({ viewport: { width: 1440, height: 1000 } });

const LAB = 'sci8a1';
const SHOTS = process.env.FV_SHOTS || '';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
// The BC six-point scoring guide's columns (shared/rubric-scale.ts, BC_SIX).
const SIX = [
  { k: 1, name: 'Unacceptable', level: 1, mod: 0 },
  { k: 2, name: 'Inadequate', level: 1, mod: 1 },
  { k: 3, name: 'Barely Adequate', level: 2, mod: 0 },
  { k: 4, name: 'Competent', level: 3, mod: 0 },
  { k: 5, name: 'Proficient', level: 3, mod: 1 },
  { k: 6, name: 'Superior', level: 4, mod: 0 },
];
const shot = (page, name) =>
  SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png', animations: 'disabled' }) : null;

/* The piece as on the board. `levels`: sid → Notes and Highlights level; `sim`: Simulation's group level for
   Group 2 and Group 4; `noWork`: students whose sends are taken out; `advanced`: keep the rubric's checklists;
   `six`: the BC six-point columns; `single`: a Single-Point rubric. */
async function setUp(page, { noWork = [], advanced = false, each = true, six = false, single = false } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').some(a => a.id === 'sci8a1'));
  const info = await page.evaluate(
    ({ LAB, noWork, advanced, each, six, single, SIX }) => {
      const cid = 'sci8';
      const list = getAssessments(cid);
      const a = list.find(x => x.id === LAB);
      const rubrics = getRubrics(cid);
      const rubric = rubrics.find(r => r.id === a.rubricId);
      rubric.criteria = rubric.criteria.slice(0, 2);
      rubric.criteria[0].name = 'Notes and Highlights';
      rubric.criteria[1].name = 'Simulation';
      if (!advanced) {
        rubric.style = 'standard';
        rubric.criteria.forEach(c => {
          delete c.checks;
          c.levels = {};
        });
      }
      if (six) rubric.scale = SIX;
      if (single) rubric.style = 'single_point';
      saveRubrics(cid, rubrics);
      const sc = getScores(cid);
      Object.keys(sc).forEach(sid => (sc[sid] = sc[sid].filter(e => e.assessmentId !== LAB)));
      saveScores(cid, sc);
      const checks = getRubricChecks(cid);
      Object.keys(checks).forEach(k => k.endsWith(':' + LAB) && delete checks[k]);
      saveRubricChecks(cid, checks);
      a.title = 'Jigsaw';
      a.collaboration = 'group';
      a.groups = [
        ['st2', 'st3', 'st5'],
        ['st9', 'st10', 'st4'],
        ['st8', 'st11', 'st13'],
        ['st27', 'st25', 'st12', 'st7', 'st6', 'st1'],
      ];
      saveAssessments(cid, list);
      setStudentPageSwitch(cid, true, 'on_return');
      const work = getCourseSubmissions(cid);
      work.course.send_work = true;
      work.assessments.find(x => x.id === LAB).group_work = 'group';
      work.submissions = work.submissions.filter(s => !(s.assessment_id === LAB && noWork.includes(s.enrollment_id)));
      saveDemoStudentWork(cid, work);
      const [notes, sim] = rubric.criteria.map(c => c.id);
      if (each) setRowForEachStudent(cid, LAB, notes, true);
      const lv = { st9: 3, st10: 4, st4: 2, st27: 3, st25: 2, st12: 4, st7: 3, st6: 1, st1: 3 };
      if (each) Object.keys(lv).forEach(sid => Grader.setLevel(cid, sid, LAB, notes, lv[sid], 0));
      Grader.setLevel(cid, 'st9', LAB, sim, 3, 0);
      Grader.setLevel(cid, 'st27', LAB, sim, 3, 0);
      return { cid, notes, sim };
    },
    { LAB, noWork, advanced, each, six, single, SIX },
  );
  await page.goto('/gradebook?course=sci8');
  await appBooted(page);
  return info;
}

async function openGroup(page, sid = 'st9') {
  const cell = page.locator(`.gb-scores-cell[data-sid="${sid}"][data-aid="${LAB}"]`);
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

const level = (page, sid, crit) =>
  page.evaluate(
    ({ sid, crit, LAB }) => {
      const e = (getScores('sci8')[sid] || []).find(x => x.assessmentId === LAB && x.tagId === crit);
      return e ? [Number(e.score) || 0, e.mod || 0] : [0, 0];
    },
    { sid, crit, LAB },
  );
const line = (dialog, sid, crit) => dialog.locator(`.gf-line[data-sid="${sid}"][data-row="${crit}"]`);
const cell = (dialog, sid, crit, lv) => line(dialog, sid, crit).locator(`[data-gr="level"][data-level="${lv}"]`);
const member = (dialog, name) => dialog.locator('.grader-member').filter({ hasText: name });

test('GraderMarked: a grid for the row Graded Individually, each member’s own grade, the group’s row as before', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const info = await setUp(page);
  const dialog = await openGroup(page);
  await expect(dialog.locator('.grader-student')).toHaveText('Group 2');
  const grid = dialog.locator(`.grdt-crit[data-critid="${info.notes}"] .gf-grid`);
  await expect(grid).toHaveAttribute('role', 'table');
  await expect(grid).toHaveAttribute('aria-label', 'Notes and Highlights, Graded Individually');
  await expect(grid.locator('.gf-grid-head')).toHaveText(['Emerging', 'Developing', 'Proficient', 'Extending']);
  await expect(grid.locator('.gf-name')).toHaveText(['Priya Kaur', 'Jordan Kim', 'Liam Chen']);
  // Priya, the first, is chosen: her pages are shown.
  await expect(line(dialog, 'st9', info.notes).locator('.gf-who')).toHaveAttribute('aria-pressed', 'true');
  await expect(cell(dialog, 'st9', info.notes, 3)).toHaveAttribute('aria-pressed', 'true');
  await expect(cell(dialog, 'st10', info.notes, 4)).toHaveAttribute('aria-pressed', 'true');
  await expect(cell(dialog, 'st4', info.notes, 2)).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('.grader-work-line')).toContainText('Sent by Priya K.');
  // The group's row is its four levels, as today, with ⋯.
  const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  await expect(sim.locator('.grdl-level.is-on')).toHaveText(/Proficient|PRF/);
  await expect(sim.locator('[data-gr="row-menu"]')).toBeVisible();
  // Each member's own grade, never "Same as group", and no "One grade for all".
  await expect(dialog.locator('.grader-member-same')).toHaveCount(0);
  await expect(dialog.locator('.grader-members-hint')).toHaveCount(0);
  await expect(member(dialog, 'Priya Kaur').locator('.gf-own-grade')).toHaveText(/Proficient/);
  await expect(member(dialog, 'Jordan Kim').locator('.gf-own-grade')).toHaveText(/Extending/);
  await expect(member(dialog, 'Liam Chen').locator('.gf-own-grade')).toHaveText(/Proficient/);
  const own = await page.evaluate(
    ({ LAB }) =>
      ['st9', 'st10', 'st4'].map(sid => AssignGraderNotes._graderGrade('sci8', _assessmentById('sci8', LAB), sid).text),
    { LAB },
  );
  await expect(dialog.locator('.gf-own-grade')).toHaveText(own);
  // The foot's one grade is not drawn: each member has their own above.
  await expect(dialog.locator('.grader-foot .grader-grade')).toBeHidden();
  await shot(page, 'GraderMarked');
  expect(errors).toEqual([]);
});

test('a cell sets that member alone; again clears it with Undo; nothing moves between states', async ({ page }) => {
  const info = await setUp(page);
  const dialog = await openGroup(page);
  const boxes = async () =>
    line(dialog, 'st10', info.notes)
      .locator('.gf-cell')
      .evaluateAll(els => els.map(el => JSON.stringify(el.getBoundingClientRect())));
  const was = await boxes();
  await cell(dialog, 'st10', info.notes, 2).click();
  expect(await level(page, 'st10', info.notes)).toEqual([2, 0]);
  expect(await level(page, 'st9', info.notes)).toEqual([3, 0]);
  expect(await level(page, 'st4', info.notes)).toEqual([2, 0]);
  expect(await boxes()).toEqual(was);
  await line(dialog, 'st10', info.notes).locator('[data-gr="mod"][data-mod="1"]').click();
  expect(await level(page, 'st10', info.notes)).toEqual([2, 1]);
  expect(await boxes()).toEqual(was);
  // The group's row still reaches all three.
  await dialog.locator(`[data-action="graderLevel"][data-critid="${info.sim}"][data-level="4"]`).click();
  for (const sid of ['st9', 'st10', 'st4']) expect(await level(page, sid, info.sim)).toEqual([4, 0]);
  // Picking the level held clears it (its edge: − and + fill the middle), and Undo puts it back.
  await cell(dialog, 'st10', info.notes, 2).click({ position: { x: 6, y: 20 } });
  expect(await level(page, 'st10', info.notes)).toEqual([0, 0]);
  expect(await boxes()).toEqual(was);
  await page.locator('.undo-toast').getByRole('button', { name: /Undo/ }).click();
  await expect.poll(() => level(page, 'st10', info.notes)).toEqual([2, 1]);
});

test('number keys grade a member’s line; ↓ and ↑ move through the lines and rows', async ({ page }) => {
  const info = await setUp(page);
  const dialog = await openGroup(page);
  await line(dialog, 'st10', info.notes).locator('.gf-who').focus();
  await page.keyboard.press('1');
  expect(await level(page, 'st10', info.notes)).toEqual([1, 0]);
  await expect(line(dialog, 'st10', info.notes).locator('.gf-who')).toBeFocused();
  await page.keyboard.press('+');
  expect(await level(page, 'st10', info.notes)).toEqual([1, 1]);
  await page.keyboard.press('ArrowDown');
  await expect(line(dialog, 'st4', info.notes).locator('.gf-who')).toBeFocused();
  await page.keyboard.press('4');
  expect(await level(page, 'st4', info.notes)).toEqual([4, 0]);
  expect(await level(page, 'st9', info.notes)).toEqual([3, 0]);
  await page.keyboard.press('ArrowDown');
  await expect(dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`)).toBeFocused();
  // The group's row takes keys as before: every member.
  await page.keyboard.press('2');
  for (const sid of ['st9', 'st10', 'st4']) expect(await level(page, sid, info.sim)).toEqual([2, 0]);
  await page.keyboard.press('ArrowUp');
  await expect(line(dialog, 'st4', info.notes).locator('.gf-who')).toBeFocused();
  // A key on a cell grades that cell's member.
  await cell(dialog, 'st9', info.notes, 1).focus();
  await page.keyboard.press('2');
  expect(await level(page, 'st9', info.notes)).toEqual([2, 0]);
});

test('GraderComment: a comment box each, only on that member’s sheet and page', async ({ page }) => {
  const info = await setUp(page);
  const dialog = await openGroup(page);
  const row = dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`);
  await expect(row.locator('.gf-note')).toHaveCount(0);
  await row.locator('[data-action="graderNote"]').click();
  const boxes = row.locator('textarea.gf-note');
  await expect(boxes).toHaveCount(3);
  await expect(boxes.first()).toBeFocused();
  await expect(boxes.nth(0)).toHaveAttribute('placeholder', 'Only on Priya’s sheet and page');
  await expect(boxes.nth(1)).toHaveAttribute('placeholder', 'Only on Jordan’s sheet and page');
  await expect(boxes.nth(2)).toHaveAttribute('placeholder', 'Only on Liam’s sheet and page');
  await expect(row.locator('.gf-notes-name')).toHaveText(['Priya Kaur', 'Jordan Kim', 'Liam Chen']);
  await shot(page, 'GraderComment');
  await boxes.nth(1).fill('Your summary of the reading was clear.');
  await boxes.nth(2).focus();
  const owns = await page.evaluate(
    ({ LAB, crit }) => {
      const a = _assessmentById('sci8', LAB);
      const c = _rubricCriterionById('sci8', a, crit);
      return ['st9', 'st10', 'st4'].map(sid => getRubricCriterionOwn('sci8', sid, LAB, c));
    },
    { LAB, crit: info.notes },
  );
  expect(owns).toEqual(['', 'Your summary of the reading was clear.', '']);
  await expect(row.locator('[data-action="graderNote"]')).toHaveClass(/has-comment/);
});

test('GraderMenu, GraderApart, GraderApartMenu, GraderAsk, GraderUndo: one member apart on a row, and back', async ({
  page,
}) => {
  const info = await setUp(page);
  const dialog = await openGroup(page);
  const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  await sim.locator('[data-gr="row-menu"]').click();
  const menu = sim.locator('.gf-menu');
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Grade Priya Kaur Separately on Simulation',
    'Grade Jordan Kim Separately on Simulation',
    'Grade Liam Chen Separately on Simulation',
  ]);
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await shot(page, 'GraderMenu');
  // The members card's ⋯ is the whole piece, in other words.
  await member(dialog, 'Jordan Kim').locator('.grader-member-more').click();
  await expect(member(dialog, 'Jordan Kim').getByRole('menuitem')).toHaveText(['Grade Separately']);
  await member(dialog, 'Jordan Kim').locator('.grader-member-more').click();
  await expect(member(dialog, 'Jordan Kim').getByRole('menuitem')).toBeHidden();
  await sim.locator('[data-gr="row-menu"]').click();
  await menu.getByRole('menuitem', { name: 'Grade Jordan Kim Separately on Simulation' }).click();
  const apart = sim.locator('.gf-apart .gf-grid');
  await expect(apart).toHaveAttribute('aria-label', 'Simulation, Graded Separately');
  await expect(apart.locator('.gf-name')).toHaveText(['Jordan Kim']);
  expect(
    await page.evaluate(
      LAB =>
        isApartOnRow(
          'sci8',
          _assessmentById('sci8', LAB),
          'st10',
          getRubricById('sci8', _assessmentById('sci8', LAB).rubricId).criteria[1].id,
        ),
      LAB,
    ),
  ).toBe(true);
  // Not the whole-student Graded Separately.
  expect(await page.evaluate(LAB => _assessmentById('sci8', LAB).gradedSeparately || [], LAB)).toEqual([]);
  // Jordan's line is his alone; the group's levels still reach Priya and Liam.
  await cell(dialog, 'st10', info.sim, 2).click();
  expect(await level(page, 'st10', info.sim)).toEqual([2, 0]);
  expect(await level(page, 'st9', info.sim)).toEqual([3, 0]);
  await shot(page, 'GraderApart');
  await line(dialog, 'st10', info.sim).locator('[data-gr="apart-menu"]').click();
  await expect(line(dialog, 'st10', info.sim).getByRole('menuitem')).toHaveText(['Back to Group Grade on Simulation']);
  await shot(page, 'GraderApartMenu');
  await line(dialog, 'st10', info.sim).getByRole('menuitem', { name: 'Back to Group Grade on Simulation' }).click();
  const ask = page.locator('.confirm-overlay');
  await expect(ask.locator('.confirm-title')).toHaveText('Back to Group Grade on Simulation in Jigsaw?');
  await expect(ask.locator('.confirm-message')).toHaveText(
    'Jordan’s Developing on Simulation becomes Group 2’s Proficient.',
  );
  await shot(page, 'GraderAsk');
  await ask.getByRole('button', { name: 'Back to Group Grade' }).click();
  expect(await level(page, 'st10', info.sim)).toEqual([3, 0]);
  await expect(sim.locator('.gf-apart')).toHaveCount(0);
  const toast = page.locator('.undo-toast');
  await expect(toast).toContainText('Jordan Kim Back to Group Grade on Simulation');
  await shot(page, 'GraderUndo');
  await toast.getByRole('button', { name: /Undo/ }).click();
  await expect.poll(() => level(page, 'st10', info.sim)).toEqual([2, 0]);
  await expect(sim.locator('.gf-apart .gf-name')).toHaveText(['Jordan Kim']);
  // Back again with nothing to move: not asked.
  await cell(dialog, 'st10', info.sim, 3).click();
  await line(dialog, 'st10', info.sim).locator('[data-gr="apart-menu"]').click();
  await line(dialog, 'st10', info.sim).getByRole('menuitem', { name: 'Back to Group Grade on Simulation' }).click();
  await expect(page.locator('.confirm-overlay')).toHaveCount(0);
  await expect(sim.locator('.gf-apart')).toHaveCount(0);
  await expect(page.locator('.undo-toast')).toContainText('Jordan Kim Back to Group Grade on Simulation');
});

test('Escape and a click elsewhere close the row’s menu', async ({ page }) => {
  const info = await setUp(page);
  const dialog = await openGroup(page);
  const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  await sim.locator('[data-gr="row-menu"]').click();
  await expect(sim.locator('.gf-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sim.locator('.gf-menu')).toHaveCount(0);
  await expect(sim.locator('[data-gr="row-menu"]')).toBeFocused();
  await expect(dialog).toBeVisible();
  await sim.locator('[data-gr="row-menu"]').click();
  // (The menu covers the card's title now that its items name the row.)
  await member(dialog, 'Liam Chen').click({ position: { x: 20, y: 12 } });
  await expect(sim.locator('.gf-menu')).toHaveCount(0);
});

test('GraderAway: a member away for the group part has a blank line, and an overall from their other rows', async ({
  page,
}) => {
  const info = await setUp(page);
  await page.evaluate(
    ({ LAB, sim }) => {
      setApartOnRow('sci8', LAB, 'st10', sim, true);
      Grader.setLevel('sci8', 'st10', LAB, sim, 0, 0);
    },
    { LAB, sim: info.sim },
  );
  const dialog = await openGroup(page);
  await expect(line(dialog, 'st10', info.sim).locator('.gf-cell.is-on')).toHaveCount(0);
  const jordan = await page.evaluate(
    LAB => AssignGraderNotes._graderGrade('sci8', _assessmentById('sci8', LAB), 'st10').text,
    LAB,
  );
  expect(jordan).toMatch(/Extending/);
  await expect(member(dialog, 'Jordan Kim').locator('.gf-own-grade')).toHaveText(jordan);
  await shot(page, 'GraderAway');
});

test('GraderNoWork: choosing a member shows their own pages, or Not In and Add Work for them', async ({ page }) => {
  const info = await setUp(page, { noWork: ['st4'] });
  // Due long ago: today's chip for no work would say so many days late.
  await page.evaluate(LAB => {
    const list = getAssessments('sci8');
    list.find(x => x.id === LAB).dueDate = '2026-01-05';
    saveAssessments('sci8', list);
  }, LAB);
  const dialog = await openGroup(page);
  await expect(dialog.locator('.grader-work-line')).toContainText('Sent by Priya K.');
  await line(dialog, 'st10', info.notes).locator('.gf-who').click();
  await expect(dialog.locator('.grader-work-line')).toContainText('Sent by Jordan K.');
  await expect(line(dialog, 'st10', info.notes).locator('.gf-who')).toBeFocused();
  await line(dialog, 'st4', info.notes).locator('.gf-who').click();
  await expect(line(dialog, 'st4', info.notes).locator('.gf-who')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('.grader-work-line')).toContainText('Not In');
  // The group has sent: his own Not In, never Late (any member can send; Late is each student's own).
  await expect(dialog.locator('.grader-work-line .grader-chip.is-late')).toHaveCount(0);
  await expect(dialog.locator('.grader-addwork-title').first()).toHaveText('Add Work for Liam Chen');
  // Grade From Paper would set the group's rows too: not offered here.
  await expect(dialog.locator('.grader-setto')).toHaveCount(0);
  // Grading still goes where it did: the group's row reaches all three.
  await dialog.locator(`[data-action="graderLevel"][data-critid="${info.sim}"][data-level="1"]`).click();
  for (const sid of ['st9', 'st10', 'st4']) expect(await level(page, sid, info.sim)).toEqual([1, 0]);
  await shot(page, 'GraderNoWork');
});

for (const face of ['page', 'wide']) {
  test(`GraderSix${face === 'wide' ? ' and GraderWide' : ''}: six members fit, in the ${face} font`, async ({
    page,
  }) => {
    const info = await setUp(page);
    if (face === 'wide')
      await page.addInitScript(css => {
        addEventListener('DOMContentLoaded', () => {
          const s = document.createElement('style');
          s.textContent = css;
          document.head.appendChild(s);
        });
      }, WIDE);
    if (face === 'wide') await page.reload();
    for (const [sid, name] of [
      ['st27', 'GraderSix'],
      ['st9', 'GraderWide'],
    ]) {
      if (face === 'page' && name === 'GraderWide') continue;
      const dialog = await openGroup(page, sid);
      const grid = dialog.locator(`.grdt-crit[data-critid="${info.notes}"] .gf-grid`);
      const fit = await grid.evaluate(g => {
        const card = g.closest('.grdt-crit').getBoundingClientRect();
        const heads = [...g.querySelectorAll('.gf-grid-head')];
        const lines = [...g.querySelectorAll('.gf-line[data-sid]')].map(l => {
          const cells = [...l.querySelectorAll('.gf-cell')].map(c => c.getBoundingClientRect());
          const who = l.querySelector('.gf-who').getBoundingClientRect();
          const nm = l.querySelector('.gf-name');
          return {
            widths: cells.map(c => Math.round(c.width)),
            lefts: cells.map(c => Math.round(c.left)),
            inside: cells.every(c => c.left >= card.left && c.right <= card.right) && who.left >= card.left,
            nameFits: nm.scrollHeight <= nm.clientHeight + 1 && who.right <= cells[0].left,
          };
        });
        return {
          lines,
          headsFit: heads.every(h => h.scrollWidth <= h.clientWidth + 1),
          headLefts: heads.map(h => Math.round(h.getBoundingClientRect().left)),
        };
      });
      expect(fit.lines.length).toBe(sid === 'st27' ? 6 : 3);
      for (const l of fit.lines) {
        expect(l.inside).toBe(true);
        expect(new Set(l.widths).size).toBe(1);
        expect(l.lefts).toEqual(fit.lines[0].lefts);
        expect(l.nameFits).toBe(true);
      }
      expect(fit.headsFit).toBe(true);
      await shot(page, face === 'wide' ? name + '-wide' : name);
      if (face === 'wide' && sid === 'st27') {
        // At 1280 × 900 the row's ⋯ menu stays in view: every item can be clicked, none under the Overall Comment.
        await page.setViewportSize({ width: 1280, height: 900 });
        const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
        await sim.locator('[data-gr="row-menu"]').click();
        const items = sim.locator('.gf-menu [role="menuitem"]');
        await expect(items).toHaveCount(6);
        const hidden = await items.evaluateAll(
          els =>
            els.filter(el => {
              const r = el.getBoundingClientRect();
              const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
              return !at || !el.contains(at);
            }).length,
        );
        expect(hidden).toBe(0);
        await shot(page, 'GraderSixMenu-wide');
        await page.keyboard.press('Escape');
        await page.setViewportSize({ width: 1440, height: 1000 });
      }
      await page.keyboard.press('Escape');
      await expect(page.locator('#grader-overlay')).toHaveCount(0);
    }
  });
}

test('rows that cannot be read: a sentence says why, and the rows take no grade', async ({ page }) => {
  const info = await setUp(page);
  await page.evaluate(LAB => {
    // The rubric is not in the class (not loaded yet): G1 fails closed, and so does the grader.
    const list = getAssessments('sci8');
    list.find(a => a.id === LAB).rubricId = 'rub_not_loaded';
    saveAssessments('sci8', list);
  }, LAB);
  await page.reload();
  const dialog = await openGroup(page);
  await expect(dialog.locator('.gf-refused')).toContainText('can’t tell which rows are the group’s');
  const before = await level(page, 'st10', info.sim);
  const card = dialog.locator('.grader-body .grdl-card, .grader-body .grdt-crit').first();
  if (await card.count()) {
    await card.focus();
    await page.keyboard.press('4');
  }
  expect(await level(page, 'st10', info.sim)).toEqual(before);
});

test('a group piece with no row for each student is drawn as before', async ({ page }) => {
  await setUp(page, { each: false });
  const dialog = await openGroup(page);
  await expect(dialog.locator('.gf-grid')).toHaveCount(0);
  await expect(dialog.locator('[data-gr]')).toHaveCount(0);
  await expect(dialog.locator('.grader-member-same')).toHaveCount(3);
  await expect(dialog.locator('.grader-members-hint')).toHaveText(
    'One grade for all three. Change one student only when their part was different.',
  );
});

// The checklist chip opens its list (it stays as last left, so only a closed one is clicked).
const openList = async chip => {
  if ((await chip.getAttribute('aria-expanded')) !== 'true') await chip.click();
  await expect(chip).toHaveAttribute('aria-expanded', 'true');
};
const ticks = (page, sid) => page.evaluate(({ sid, LAB }) => getRubricCheckIds('sci8', sid, LAB), { sid, LAB });

test('GraderChecklist: an Advanced Rubric’s checklist on the row Graded Individually is the chosen member’s own', async ({
  page,
}) => {
  const info = await setUp(page, { advanced: true });
  const dialog = await openGroup(page);
  const notes = dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`);
  await expect(notes.locator('.gf-line[data-sid]')).toHaveCount(3);
  // The group's row keeps its own checklist, as before.
  await expect(dialog.locator(`.grdt-crit[data-critid="${info.sim}"] .rsg-checks-btn`)).toHaveCount(1);
  const chip = notes.locator('.rsg-checks-btn');
  await expect(chip).toHaveText('Checklist');
  await openList(chip);
  await expect(notes.locator('.gf-checks-who')).toHaveText('Priya Kaur’s Checklist');
  // Priya holds Proficient on it: that column is hers.
  await expect(notes.locator('.rsg-checklist-col.is-chosen')).toHaveAttribute('data-level', '3');
  const box = notes.locator('.rsg-checklist-col[data-level="1"] input[data-gr-tick]').first();
  const id = await box.getAttribute('data-gr-tick');
  await box.check();
  await expect.poll(() => ticks(page, 'st9')).toEqual([id]);
  expect(await ticks(page, 'st10')).toEqual([]);
  expect(await ticks(page, 'st4')).toEqual([]);
  await expect(chip).toHaveText('1');
  await expect(notes.locator(`input[data-gr-tick="${id}"][data-sid="st9"]`)).toBeFocused();
  // Her level was picked by hand: the tick keeps it (as the grader's checklist does).
  expect(await level(page, 'st9', info.notes)).toEqual([3, 0]);
  await shot(page, 'GraderChecklist');
  // Jordan's own ticks: none yet; his first tick is his alone.
  await line(dialog, 'st10', info.notes).locator('.gf-who').click();
  await expect(notes.locator('.gf-checks-who')).toHaveText('Jordan Kim’s Checklist');
  await expect(chip).toHaveText('Checklist');
  await expect(notes.locator(`input[data-gr-tick="${id}"][data-sid="st10"]`)).not.toBeChecked();
  await notes.locator(`input[data-gr-tick="${id}"][data-sid="st10"]`).check();
  await expect.poll(() => ticks(page, 'st10')).toEqual([id]);
  expect(await ticks(page, 'st9')).toEqual([id]);
  await notes.locator(`input[data-gr-tick="${id}"][data-sid="st10"]`).uncheck();
  await expect.poll(() => ticks(page, 'st10')).toEqual([]);
  expect(await ticks(page, 'st9')).toEqual([id]);
});

test('a tick on a member with no level sets theirs to the one the boxes suggest', async ({ page }) => {
  const info = await setUp(page, { advanced: true });
  await page.evaluate(({ LAB, crit }) => Grader.setLevel('sci8', 'st4', LAB, crit, 0, 0), { LAB, crit: info.notes });
  const dialog = await openGroup(page);
  const notes = dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`);
  await line(dialog, 'st4', info.notes).locator('.gf-who').click();
  await openList(notes.locator('.rsg-checks-btn'));
  await expect(notes.locator('.gf-checks-who')).toHaveText('Liam Chen’s Checklist');
  // Its one box at Emerging: all of that level ticked, so Emerging.
  await notes.locator('.rsg-checklist-col[data-level="1"] input[data-gr-tick]').first().check();
  await expect.poll(() => level(page, 'st4', info.notes)).toEqual([1, 0]);
  await expect(line(dialog, 'st4', info.notes).locator('.gf-cell.is-on [data-gr="level"]')).toHaveAttribute(
    'data-level',
    '1',
  );
  // The others keep theirs.
  expect(await level(page, 'st9', info.notes)).toEqual([3, 0]);
  expect(await level(page, 'st10', info.notes)).toEqual([4, 0]);
});

test('GraderSixPoint: a Six-Point rubric’s row Graded Individually has its six columns; a cell or a key stores what it counts as', async ({
  page,
}) => {
  const info = await setUp(page, { six: true });
  const dialog = await openGroup(page);
  const notes = dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`);
  const heads = notes.locator('.gf-grid-head');
  await expect(heads).toHaveCount(6);
  const order = await page.evaluate(() => levelOrderFor('sci8'));
  const ks = Number(order[0]) === 1 ? [1, 2, 3, 4, 5, 6] : [6, 5, 4, 3, 2, 1];
  await expect(heads).toHaveText(ks.map(k => k + SIX[k - 1].name));
  await expect(notes.locator('.gf-grid')).toHaveAttribute('style', /--gf-n:\s*6/);
  // Priya's Proficient (3) reads as 4 Competent; no − | + on a column.
  await expect(line(dialog, 'st9', info.notes).locator('.gf-cell.is-on')).toHaveText('4');
  await expect(notes.locator('[data-gr="mod"]')).toHaveCount(0);
  await cell(dialog, 'st10', info.notes, 5).click();
  expect(await level(page, 'st10', info.notes)).toEqual([3, 1]);
  expect(await level(page, 'st9', info.notes)).toEqual([3, 0]);
  await line(dialog, 'st4', info.notes).locator('.gf-who').focus();
  await page.keyboard.press('2');
  expect(await level(page, 'st4', info.notes)).toEqual([1, 1]);
  await page.keyboard.press('6');
  expect(await level(page, 'st4', info.notes)).toEqual([4, 0]);
  // + and − do nothing on a column.
  await page.keyboard.press('-');
  expect(await level(page, 'st4', info.notes)).toEqual([4, 0]);
  await expect(line(dialog, 'st4', info.notes).locator('.gf-cell.is-on')).toHaveText('6');
  // The group's row is the grader's own six buttons, reaching every member.
  await dialog.locator(`.grdt-crit[data-critid="${info.sim}"] [data-six="6"]`).click();
  for (const sid of ['st9', 'st10', 'st4']) expect(await level(page, sid, info.sim)).toEqual([4, 0]);
  await shot(page, 'GraderSixPoint');
  // Back to Group Grade on a row names the columns.
  await dialog.locator(`.grdt-crit[data-critid="${info.sim}"] [data-gr="row-menu"]`).click();
  await dialog.getByRole('menuitem', { name: 'Grade Jordan Kim Separately on Simulation' }).click();
  await cell(dialog, 'st10', info.sim, 3).click();
  await line(dialog, 'st10', info.sim).locator('[data-gr="apart-menu"]').click();
  await line(dialog, 'st10', info.sim).getByRole('menuitem', { name: 'Back to Group Grade on Simulation' }).click();
  await expect(page.locator('.confirm-overlay .confirm-message')).toHaveText(
    'Jordan’s 3 Barely Adequate on Simulation becomes Group 2’s 6 Superior.',
  );
});

test('GraderSinglePoint: a Single-Point rubric’s row Graded Individually has the levels, and Work On and Went Beyond for each member', async ({
  page,
}) => {
  const info = await setUp(page, { single: true });
  const dialog = await openGroup(page);
  const notes = dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`);
  await expect(notes.locator('.gf-grid-head')).toHaveCount(4);
  await expect(notes.locator('.gf-line[data-sid]')).toHaveCount(3);
  // The group's Work On and Went Beyond go; each member has their own two.
  await expect(notes.locator('.grsp-note')).toHaveCount(0);
  const work = notes.locator('textarea[data-gr-note="work"]');
  const beyond = notes.locator('textarea[data-gr-note="beyond"]');
  await expect(work).toHaveCount(3);
  await expect(beyond).toHaveCount(3);
  await expect(work.nth(1)).toHaveAttribute('placeholder', 'Only on Jordan’s sheet and page');
  await expect(beyond.nth(2)).toHaveAttribute('placeholder', 'Only on Liam’s sheet and page');
  await expect(beyond.nth(2)).toHaveAttribute('aria-label', 'Went Beyond for Liam Chen');
  await cell(dialog, 'st10', info.notes, 2).click();
  await line(dialog, 'st10', info.notes).locator('[data-gr="mod"][data-mod="1"]').click();
  expect(await level(page, 'st10', info.notes)).toEqual([2, 1]);
  expect(await level(page, 'st9', info.notes)).toEqual([3, 0]);
  await work.nth(1).fill('Cite the page for each fact.');
  await beyond.nth(0).fill('Added a diagram of her own.');
  await work.nth(2).focus();
  const marks = await page.evaluate(
    ({ LAB, crit }) => {
      const a = _assessmentById('sci8', LAB);
      const c = _rubricCriterionById('sci8', a, crit);
      return ['st9', 'st10', 'st4'].map(sid => [
        getRubricCriterionComment('sci8', sid, LAB, c) || '',
        getRubricCriterionBeyond('sci8', sid, LAB, c) || '',
      ]);
    },
    { LAB, crit: info.notes },
  );
  expect(marks).toEqual([
    ['', 'Added a diagram of her own.'],
    ['Cite the page for each fact.', ''],
    ['', ''],
  ]);
  // The group's row keeps the grader's own single-point marks, with ⋯ in its head.
  const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  await expect(sim.locator('.grsp-note')).not.toHaveCount(0);
  await expect(sim.locator('.grsp-standard [data-gr="row-menu"]')).toBeVisible();
  await shot(page, 'GraderSinglePoint');
});

/* Every member apart on some row, so nobody is with the group on every row: `apart` is sid → rows. */
async function apartOn(page, apart) {
  await page.evaluate(
    ({ LAB, apart }) => {
      Object.keys(apart).forEach(sid => apart[sid].forEach(row => Grader.apartOnRow('sci8', LAB, sid, row, true)));
    },
    { LAB, apart },
  );
}
const comments = (page, sids, crit) =>
  page.evaluate(
    ({ LAB, sids, crit }) => {
      const a = _assessmentById('sci8', LAB);
      const c = _rubricCriterionById('sci8', a, crit);
      return sids.map(sid => getRubricCriterionComment('sci8', sid, LAB, c) || '');
    },
    { LAB, sids, crit },
  );

test('GraderAllApart: with nobody with the group on every row, a group’s row is graded for the group, never the member apart', async ({
  page,
}) => {
  const info = await setUp(page, { each: false, advanced: true });
  await page.evaluate(
    ({ LAB, notes }) => ['st9', 'st10', 'st4'].forEach(s => Grader.setLevel('sci8', s, LAB, notes, 2, 0)),
    {
      LAB,
      notes: info.notes,
    },
  );
  // Priya apart on Simulation; Jordan and Liam on Notes and Highlights.
  await apartOn(page, { st9: [info.sim], st10: [info.notes], st4: [info.notes] });
  const dialog = await openGroup(page);
  const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  await expect(sim).toHaveClass(/gf-lead-apart/);
  await expect(sim.locator('.gf-grid[aria-label="Simulation, Graded for the Group"] .gf-name')).toHaveText(['Group 2']);
  // By key: ↓ from the row above onto the card, then 1: the group's (Jordan's and Liam's), not Priya's own.
  await dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`).focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(sim).toBeFocused();
  await page.keyboard.press('1');
  expect(await level(page, 'st10', info.sim)).toEqual([1, 0]);
  expect(await level(page, 'st4', info.sim)).toEqual([1, 0]);
  expect(await level(page, 'st9', info.sim)).toEqual([3, 0]);
  // By click on the group's line.
  await cell(dialog, 'st10', info.sim, 4).click();
  for (const sid of ['st10', 'st4']) expect(await level(page, sid, info.sim)).toEqual([4, 0]);
  expect(await level(page, 'st9', info.sim)).toEqual([3, 0]);
  // The comment: the group's, written for Jordan and copied to Liam; Priya's stays hers.
  await sim.locator('[data-action="graderNote"]').click();
  const box = sim.locator('textarea[data-gr-note="work"][data-sid="st10"]');
  await expect(box).toHaveAttribute('aria-label', 'Comment on Simulation for Group 2');
  await box.fill('Your model ran every case.');
  await sim.locator('.gf-grid-head').first().click();
  await expect
    .poll(() => comments(page, ['st9', 'st10', 'st4'], info.sim))
    .toEqual(['', 'Your model ran every case.', 'Your model ran every case.']);
  // The checklist: the group's ticks.
  await openList(sim.locator('.rsg-checks-btn'));
  await expect(sim.locator('.gf-checks-who')).toHaveText(['Group 2’s Checklist', 'Priya Kaur’s Checklist']);
  const tickBox = sim.locator('.rsg-checklist-col[data-level="1"] input[data-gr-tick]').first();
  const id = await tickBox.getAttribute('data-gr-tick');
  await tickBox.check();
  await expect.poll(() => ticks(page, 'st10')).toContain(id);
  expect(await ticks(page, 'st4')).toContain(id);
  expect(await ticks(page, 'st9')).not.toContain(id);
  // Nothing of Priya's is drawn as the group's: no grader level bar, no comment of hers, no Suggested.
  await expect(sim.locator('[data-action="graderLevel"], [data-action="graderTick"], .grdr-note')).toHaveCount(0);
  // The Overall Comment is the group's: named for the group, not for Priya, who is apart on Simulation.
  const overall = dialog.locator('textarea[data-action-blur="rsgOverallComment"]');
  await expect(overall).toHaveAttribute('placeholder', 'Add an overall comment for Group 2');
  await shot(page, 'GraderAllApart');
  // Everyone apart on Simulation: no group line to grade, no chips, and a key does nothing.
  await page.keyboard.press('Escape');
  await apartOn(page, { st10: [info.sim], st4: [info.sim] });
  const again = await openGroup(page);
  const sim2 = again.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  await expect(sim2.locator('.gf-all-apart')).toHaveText('Everyone in Group 2 is graded separately on this row.');
  await expect(sim2.locator('[data-action="graderLevel"], .grdr-checklist:not(.gf-apart-checks)')).toHaveCount(0);
  // Jordan and Liam went apart holding the group's comment and tick: each member's own now, shown and clearable.
  const notesOf = sid => sim2.locator(`.gf-notes textarea[data-gr-note="work"][data-sid="${sid}"]`);
  await expect(notesOf('st9')).toHaveValue('');
  await expect(notesOf('st10')).toHaveValue('Your model ran every case.');
  await notesOf('st4').fill('');
  await sim2.locator('.gf-all-apart').click();
  await expect
    .poll(() => comments(page, ['st9', 'st10', 'st4'], info.sim))
    .toEqual(['', 'Your model ran every case.', '']);
  const chip2 = sim2.locator('.rsg-checks-btn');
  await expect(chip2).toHaveText('Checklist');
  await openList(chip2);
  await expect(sim2.locator('.gf-checks-who')).toHaveText([
    'Priya Kaur’s Checklist',
    'Jordan Kim’s Checklist',
    'Liam Chen’s Checklist',
  ]);
  const tickOf = sid => sim2.locator(`.gf-apart-checks input[data-gr-tick="${id}"][data-sid="${sid}"]`);
  await expect(tickOf('st9')).not.toBeChecked();
  await expect(tickOf('st10')).toBeChecked();
  await tickOf('st10').uncheck();
  await expect.poll(() => ticks(page, 'st10')).not.toContain(id);
  expect(await ticks(page, 'st4')).toContain(id);
  // The Overall Comment, written here, reaches all three: none is apart from it.
  const overall2 = again.locator('textarea[data-action-blur="rsgOverallComment"]');
  await expect(overall2).toHaveAttribute('placeholder', 'Add an overall comment for Group 2');
  await overall2.fill('Well done, all three.');
  await sim2.locator('.gf-all-apart').click();
  await expect
    .poll(() => page.evaluate(LAB => ['st9', 'st10', 'st4'].map(s => getScoreComment('sci8', s, LAB)), LAB))
    .toEqual(['Well done, all three.', 'Well done, all three.', 'Well done, all three.']);
  const before = await Promise.all(['st9', 'st10', 'st4'].map(s => level(page, s, info.sim)));
  await sim2.focus();
  await page.keyboard.press('2');
  expect(await Promise.all(['st9', 'st10', 'st4'].map(s => level(page, s, info.sim)))).toEqual(before);
});

const beyonds = (page, sids, crit) =>
  page.evaluate(
    ({ LAB, sids, crit }) => {
      const a = _assessmentById('sci8', LAB);
      const c = _rubricCriterionById('sci8', a, crit);
      return sids.map(sid => getRubricCriterionBeyond('sci8', sid, LAB, c) || '');
    },
    { LAB, sids, crit },
  );

test('GraderApartOwn: a member apart on a group’s row keeps the group’s comment, Went Beyond and ticks as their own, shown and clearable', async ({
  page,
}) => {
  const info = await setUp(page, { each: false, advanced: true });
  // The group's comment, Went Beyond and a tick on Simulation, written for Priya and copied to the group.
  const id = await page.evaluate(
    ({ LAB, sim }) => {
      Grader.setCriterionComment('sci8', 'st9', LAB, sim, 'Your model ran every case.');
      Grader.setWentBeyond('sci8', 'st9', LAB, sim, 'Tested a third variable.');
      const crit = _rubricCriterionById('sci8', _assessmentById('sci8', LAB), sim);
      const check = RubricChecks.checksAt(crit, 1)[0];
      Grader.setTick('sci8', 'st9', LAB, check.id, true);
      return check.id;
    },
    { LAB, sim: info.sim },
  );
  expect(await ticks(page, 'st10')).toContain(id);
  // Going apart copies nothing away: Jordan keeps all three.
  await apartOn(page, { st10: [info.sim] });
  const dialog = await openGroup(page);
  const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  await expect(sim).not.toHaveClass(/gf-lead-apart/);
  // He holds a comment there, so his boxes show without opening Comment.
  const box = sim.locator('.gf-notes textarea[data-gr-note="work"][data-sid="st10"]');
  await expect(box).toHaveValue('Your model ran every case.');
  await expect(box).toHaveAttribute('aria-label', 'Comment on Simulation for Jordan Kim');
  const beyond = sim.locator('.gf-notes textarea[data-gr-note="beyond"][data-sid="st10"]');
  await expect(beyond).toHaveValue('Tested a third variable.');
  // Changed and cleared for Jordan only: the copy skips him there, and the group keeps theirs.
  await box.fill('Jordan’s own model.');
  await beyond.fill('');
  await sim.locator('.gf-grid-head').first().click();
  await expect
    .poll(() => comments(page, ['st9', 'st10', 'st4'], info.sim))
    .toEqual(['Your model ran every case.', 'Jordan’s own model.', 'Your model ran every case.']);
  expect(await beyonds(page, ['st9', 'st10', 'st4'], info.sim)).toEqual([
    'Tested a third variable.',
    '',
    'Tested a third variable.',
  ]);
  // His ticks: under the group's list while the checklist is open, his own.
  await openList(sim.locator('.rsg-checks-btn'));
  await expect(sim.locator('.gf-checks-who')).toHaveText(['Group 2’s Checklist', 'Jordan Kim’s Checklist']);
  const his = sim.locator(`.gf-apart-checks input[data-gr-tick="${id}"][data-sid="st10"]`);
  await expect(his).toBeChecked();
  await his.scrollIntoViewIfNeeded();
  await shot(page, 'GraderApartOwn');
  await his.uncheck();
  await expect.poll(() => ticks(page, 'st10')).not.toContain(id);
  expect(await ticks(page, 'st9')).toContain(id);
  expect(await ticks(page, 'st4')).toContain(id);
});

test('a pair, each apart on one row: each group row is graded for the one with the group on it', async ({ page }) => {
  const info = await setUp(page, { each: false, advanced: true });
  // Group 2 becomes a pair: Priya and Jordan (Liam goes to Group 1).
  await page.evaluate(LAB => {
    const list = getAssessments('sci8');
    const a = list.find(x => x.id === LAB);
    a.groups[0].push('st4');
    a.groups[1] = ['st9', 'st10'];
    saveAssessments('sci8', list);
  }, LAB);
  await page.evaluate(({ LAB, notes }) => Grader.setLevel('sci8', 'st9', LAB, notes, 2, 0), { LAB, notes: info.notes });
  await apartOn(page, { st9: [info.sim], st10: [info.notes] });
  const dialog = await openGroup(page);
  const sim = dialog.locator(`.grdt-crit[data-critid="${info.sim}"]`);
  const notes = dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`);
  // Simulation is drawn for Jordan; Notes and Highlights for Priya.
  await expect(sim).toHaveAttribute('data-gf-for', 'st10');
  await sim.focus();
  await page.keyboard.press('4');
  expect(await level(page, 'st10', info.sim)).toEqual([4, 0]);
  expect(await level(page, 'st9', info.sim)).toEqual([3, 0]);
  await cell(dialog, 'st10', info.sim, 2).click();
  expect(await level(page, 'st10', info.sim)).toEqual([2, 0]);
  expect(await level(page, 'st9', info.sim)).toEqual([3, 0]);
  await sim.locator('[data-action="graderNote"]').click();
  await sim.locator('textarea[data-gr-note="work"][data-sid="st10"]').fill('Clear model.');
  await sim.locator('.gf-grid-head').first().click();
  await expect.poll(() => comments(page, ['st9', 'st10'], info.sim)).toEqual(['', 'Clear model.']);
  await openList(sim.locator('.rsg-checks-btn'));
  const tickBox = sim.locator('.rsg-checklist-col[data-level="1"] input[data-gr-tick]').first();
  const id = await tickBox.getAttribute('data-gr-tick');
  await tickBox.check();
  await expect.poll(() => ticks(page, 'st10')).toContain(id);
  expect(await ticks(page, 'st9')).not.toContain(id);
  // Notes and Highlights is Priya's with the group: the grader's own, as before; Jordan keeps his.
  await expect(notes).not.toHaveClass(/gf-lead-apart/);
  await notes.focus();
  await page.keyboard.press('3');
  expect(await level(page, 'st9', info.notes)).toEqual([3, 0]);
  expect(await level(page, 'st10', info.notes)).toEqual([2, 0]);
});

test('GraderEarlier: a comment a member already holds on a row Graded Individually is shown under theirs, and can be cleared', async ({
  page,
}) => {
  const info = await setUp(page);
  // Given to the group before the row was set to Each Student: every member holds it.
  await page.evaluate(
    ({ LAB, notes }) => {
      const sc = getScores('sci8');
      ['st9', 'st10', 'st4'].forEach(sid => {
        const e = sc[sid].find(x => x.assessmentId === LAB && x.tagId === notes);
        e.critNote = 'Good highlights.';
      });
      saveScores('sci8', sc);
    },
    { LAB, notes: info.notes },
  );
  const dialog = await openGroup(page);
  const row = dialog.locator(`.grdt-crit[data-critid="${info.notes}"]`);
  await expect(row.locator('[data-action="graderNote"]')).toHaveClass(/has-comment/);
  await row.locator('[data-action="graderNote"]').click();
  const was = row.locator('textarea[data-gr-note="work"]');
  await expect(was).toHaveCount(3);
  await expect(was.nth(1)).toHaveValue('Good highlights.');
  await expect(row.locator('.gf-notes-was').first()).toHaveText('Comment');
  await shot(page, 'GraderEarlier');
  await was.nth(1).fill('');
  await row.locator('.gf-grid-head').first().click();
  await expect
    .poll(() => comments(page, ['st9', 'st10', 'st4'], info.notes))
    .toEqual(['Good highlights.', '', 'Good highlights.']);
});

test('the grid is a table: ← and → stay the grader’s next and previous student', async ({ page }) => {
  const info = await setUp(page);
  const dialog = await openGroup(page);
  const grid = dialog.locator(`.grdt-crit[data-critid="${info.notes}"] .gf-grid`);
  await expect(grid).toHaveAttribute('role', 'table');
  await expect(grid.locator('[role="gridcell"], [role="grid"]')).toHaveCount(0);
  await expect(line(dialog, 'st10', info.notes).locator('[role="cell"]')).toHaveCount(4);
  await line(dialog, 'st10', info.notes).locator('.gf-who').focus();
  await page.keyboard.press('ArrowRight');
  // The next student in the class, as from any row of the grader; nothing was graded.
  await expect(dialog.locator('.grader-student')).not.toHaveText('Group 2');
  expect(await level(page, 'st10', info.notes)).toEqual([4, 0]);
});
