import { test, expect } from '@playwright/test';
import { demoStudentPageOff } from './demo-student-page-off.js';
import { appBooted } from './app-booted.js';

/* Group work graded two ways, G2 (docs/plans/graded-for-plan.md; board "Group Work Graded Two Ways", Form,
   FormChosen, FormWide, FormIndividual): the Grade Individually tick under each row on the assessment form. Demo
   Mode, Science 8: the Science Fair Proposal (a rubric) is made Group work with three groups of four, its rubric cut
   to two criteria and its marks cleared. Screenshots go to G2_SHOTS when it is set. */

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const SHOTS = process.env.G2_SHOTS || '';

test.beforeEach(({ page }) => demoStudentPageOff(page));

async function setUp(page, { width = 1440, height = 1000 } = {}) {
  await page.setViewportSize({ width, height });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  return page.evaluate(() => {
    const list = getAssessments('sci8');
    const a = list.find(x => x.title === 'Science Fair Proposal');
    const rubrics = getRubrics('sci8');
    const rubric = rubrics.find(r => r.id === a.rubricId);
    rubric.criteria = rubric.criteria.slice(0, 2);
    saveRubrics('sci8', rubrics);
    const sc = getScores('sci8');
    Object.keys(sc).forEach(sid => (sc[sid] = sc[sid].filter(e => e.assessmentId !== a.id)));
    saveScores('sci8', sc);
    const ids = sortStudents(getStudents('sci8'), 'lastName').map(s => s.id);
    a.collaboration = 'group';
    a.groups = [ids.slice(0, 4), ids.slice(4, 8), ids.slice(8, 12)];
    saveAssessments('sci8', list);
    const [group, own] = rubric.criteria.map(c => c.id);
    const names = rubric.criteria.map(c => c.name);
    return { aid: a.id, ids, group, own, names };
  });
}

async function editForm(page, aid) {
  await page.goto('/assignments?course=sci8');
  await page.waitForSelector('#ac-' + aid);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), aid);
  await expect(page.locator('#af-title')).toBeVisible();
}

const tick = (page, row) => page.locator(`.af-each[data-each-row="${row}"]`);
const stored = (page, aid) => page.evaluate(id => getAssessments('sci8').find(a => a.id === id), aid);
const levelOn = (page, aid, sid, row) =>
  page.evaluate(
    ({ aid, sid, row }) =>
      ((getScores('sci8')[sid] || []).find(e => e.assessmentId === aid && e.tagId === row) || {}).score || 0,
    { aid, sid, row },
  );
async function save(page) {
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
}
async function shot(page, name) {
  if (!SHOTS) return;
  const card = page.locator('.af-card-scoring');
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: `${SHOTS}/${name}.png` });
}

test('the chosen rubric: a tick under each criterion, held until Save, changing no score', async ({ page }) => {
  const info = await setUp(page);
  await page.evaluate(({ aid, sid, row }) => upsertScore('sci8', sid, aid, row, 3, '2026-11-03', 'summative', ''), {
    aid: info.aid,
    sid: info.ids[0],
    row: info.group,
  });
  await editForm(page, info.aid);
  await expect(page.locator('.af-each')).toHaveCount(2);
  await expect(page.locator('.af-each .af-sw-kind-name')).toHaveText(['Grade Individually', 'Grade Individually']);
  await expect(tick(page, info.own)).toHaveAttribute('role', 'checkbox');
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'false');
  await shot(page, 'form-chosen-unticked');

  await tick(page, info.own).click();
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'true');
  await expect(tick(page, info.own)).toHaveClass(/is-on/);
  // Nothing is written until Save.
  expect((await stored(page, info.aid)).eachStudent).toBeUndefined();
  await shot(page, 'form-chosen-ticked');
  const before = await page.evaluate(() => JSON.stringify(getScores('sci8')));
  await save(page);
  expect((await stored(page, info.aid)).eachStudent).toEqual([info.own]);
  expect(await page.evaluate(() => JSON.stringify(getScores('sci8')))).toBe(before);
  await expect(page.locator('#undo-toast')).toHaveCount(0);

  // It opens again as saved, and Cancel after a change asks first.
  await editForm(page, info.aid);
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'true');
  await expect(tick(page, info.group)).toHaveAttribute('aria-checked', 'false');
  await tick(page, info.group).click();
  await page.locator('[data-action="cancelAssessForm"]').first().click();
  await expect(page.locator('.confirm-overlay, [role="dialog"]').filter({ hasText: 'Discard' }).first()).toBeVisible();
});

test('the keyboard: Space ticks and unticks, and focus stays on the tick', async ({ page }) => {
  const info = await setUp(page);
  await editForm(page, info.aid);
  await tick(page, info.group).focus();
  await page.keyboard.press('Space');
  await expect(tick(page, info.group)).toHaveAttribute('aria-checked', 'true');
  await expect(tick(page, info.group)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(tick(page, info.group)).toHaveAttribute('aria-checked', 'false');
});

test('only on Pair or Group work scored by rows: Individual and Points hide it', async ({ page }) => {
  const info = await setUp(page);
  await editForm(page, info.aid);
  await tick(page, info.own).click();
  await page.locator('.af-collab-btn[data-collab="individual"]').click();
  await expect(page.locator('.af-each')).toHaveCount(0);
  await shot(page, 'form-individual');
  await page.locator('.af-collab-btn[data-collab="pair"]').click();
  await expect(page.locator('.af-each')).toHaveCount(2);
  // What the teacher ticked is still held.
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'true');
  await page.locator('.af-scoremode-btn[data-mode="points"]').click();
  await expect(page.locator('.af-each:visible')).toHaveCount(0);
});

for (const throttled of [false, true]) {
  test(`back to the group with a mark on the row asks first, and Undo puts it back${throttled ? ', CPU slowed 4×' : ''}`, async ({
    page,
  }) => {
    if (throttled) {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    const info = await setUp(page);
    await page.evaluate(
      ({ aid, own, sid }) => {
        setRowForEachStudent('sci8', aid, own, true);
        upsertScore('sci8', sid, aid, own, 3, '2026-11-03', 'summative', '');
      },
      { aid: info.aid, own: info.own, sid: info.ids[0] },
    );
    const others = await page.evaluate(
      ids => ids.map(id => displayName(getStudents('sci8').find(s => s.id === id))),
      info.ids.slice(1, 4),
    );

    await editForm(page, info.aid);
    await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'true');
    // The press asks nothing: Save asks, on the groups it saves.
    await tick(page, info.own).click();
    await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'false');
    const dialog = page.locator('.confirm-overlay');
    await expect(dialog).toHaveCount(0);
    await page.locator('[data-action="saveEditAssess"]').click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(`Grade ${info.names[1]} as a Group?`);
    await expect(dialog).toContainText(
      `On “Science Fair Proposal”, ${others[0]}, ${others[1]} and ${others[2]} have nothing on ${info.names[1]} yet and will take the group’s mark when you save.`,
    );
    if (SHOTS && !throttled) await page.screenshot({ path: `${SHOTS}/form-ask.png`, animations: 'disabled' });
    // Cancel: the form stays open and nothing is written.
    await dialog.locator('.confirm-cancel').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#af-title')).toBeVisible();
    expect(await levelOn(page, info.aid, info.ids[1], info.own)).toBe(0);
    expect((await stored(page, info.aid)).eachStudent).toEqual([info.own]);

    await page.locator('[data-action="saveEditAssess"]').click();
    await page.locator('.confirm-overlay .confirm-ok').click();
    await expect(page.locator('#af-title')).toHaveCount(0);
    for (const sid of info.ids.slice(0, 4)) expect(await levelOn(page, info.aid, sid, info.own)).toBe(3);
    expect(await levelOn(page, info.aid, info.ids[4], info.own)).toBe(0);
    expect((await stored(page, info.aid)).eachStudent).toBeUndefined();

    const toast = page.locator('#undo-toast');
    await expect(toast).toContainText(`${info.names[1]} is graded as a group again.`);
    await toast.locator('.undo-toast-btn').click();
    await expect.poll(() => levelOn(page, info.aid, info.ids[1], info.own)).toBe(0);
    expect(await levelOn(page, info.aid, info.ids[0], info.own)).toBe(3);
    expect((await stored(page, info.aid)).eachStudent).toEqual([info.own]);
  });
}

test('back to the group with nothing that would move asks nothing', async ({ page }) => {
  const info = await setUp(page);
  await page.evaluate(({ aid, own }) => setRowForEachStudent('sci8', aid, own, true), info);
  await editForm(page, info.aid);
  await tick(page, info.own).click();
  await expect(page.locator('.confirm-overlay')).toHaveCount(0);
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'false');
  await save(page);
  expect((await stored(page, info.aid)).eachStudent).toBeUndefined();
  await expect(page.locator('#undo-toast')).toHaveCount(0);
});

test('back to the group where members only hold differing marks: nothing asked, a message after Save, Undo', async ({
  page,
}) => {
  const info = await setUp(page);
  await page.evaluate(({ aid, own, ids }) => {
    setRowForEachStudent('sci8', aid, own, true);
    upsertScore('sci8', ids[0], aid, own, 3, '2026-11-03', 'summative', '');
    upsertScore('sci8', ids[1], aid, own, 2, '2026-11-03', 'summative', '');
  }, info);
  const two = await page.evaluate(
    ids => ids.map(id => displayName(getStudents('sci8').find(s => s.id === id))),
    info.ids.slice(0, 2),
  );
  const before = await page.evaluate(() => JSON.stringify(getScores('sci8')));
  await editForm(page, info.aid);
  await tick(page, info.own).click();
  await expect(page.locator('.confirm-overlay')).toHaveCount(0);
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'false');
  await save(page);
  const toast = page.locator('#undo-toast');
  await expect(toast).toContainText(`${two[0]} and ${two[1]} keep their own marks on ${info.names[1]}.`);
  expect(await page.evaluate(() => JSON.stringify(getScores('sci8')))).toBe(before);
  expect((await stored(page, info.aid)).apart).toEqual({ [info.ids[0]]: [info.own], [info.ids[1]]: [info.own] });
  await toast.locator('.undo-toast-btn').click();
  await expect.poll(async () => (await stored(page, info.aid)).eachStudent).toEqual([info.own]);
  expect((await stored(page, info.aid)).apart).toBeUndefined();
});

test('a rubric unloaded before Save: Save stops at the tick and says why; pressing it back lets Save go ahead', async ({
  page,
}) => {
  const info = await setUp(page);
  await editForm(page, info.aid);
  await tick(page, info.own).click();
  const rid = await page.evaluate(id => {
    const a = getAssessments('sci8').find(x => x.id === id);
    saveRubrics(
      'sci8',
      getRubrics('sci8').filter(r => r.id !== a.rubricId),
    );
    return a.rubricId;
  }, info.aid);
  await page.locator('[data-action="saveEditAssess"]').click();
  await expect(page.locator('#af-title')).toBeVisible();
  const note = page.locator(`#af-each-note-${info.own}`);
  await expect(note).toHaveAttribute('aria-live', 'polite');
  await expect(note).toHaveText(
    'This assessment’s rubric isn’t loaded yet, so this can’t be changed. Try again in a moment.',
  );
  await expect(tick(page, info.own)).toBeFocused();
  // The focused tick reads the sentence as its description, from the live region drawn with it.
  await expect(tick(page, info.own)).toHaveAccessibleDescription(
    'This assessment’s rubric isn’t loaded yet, so this can’t be changed. Try again in a moment.',
  );
  expect((await stored(page, info.aid)).eachStudent).toBeUndefined();
  await tick(page, info.own).click();
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'false');
  await save(page);
  const after = await stored(page, info.aid);
  expect(after.eachStudent).toBeUndefined();
  expect(after.rubricId).toBe(rid);
});

test('a Factor change and a row back to the group in one Save: one message, and its Undo undoes both', async ({
  page,
}) => {
  const info = await setUp(page);
  await page.evaluate(({ aid, own, ids }) => {
    setRowForEachStudent('sci8', aid, own, true);
    upsertScore('sci8', ids[0], aid, own, 3, '2026-11-03', 'summative', '');
  }, info);
  const weight = await page.evaluate(
    id => getAssessmentWeight(getAssessments('sci8').find(a => a.id === id)),
    info.aid,
  );
  await editForm(page, info.aid);
  await page.fill('#af-weight', String(weight + 1));
  await page.locator('#af-weight').blur();
  await tick(page, info.own).click();
  await page.locator('[data-action="saveEditAssess"]').click();
  // Both ask before anything is written: the row first, then the Factor.
  await expect(page.locator('.confirm-overlay')).toContainText(`Grade ${info.names[1]} as a Group?`);
  await page.locator('.confirm-overlay .confirm-ok').click();
  await expect(page.locator('.confirm-overlay')).toContainText('Change the Factor?');
  await page.locator('.confirm-overlay .confirm-ok').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  expect(await levelOn(page, info.aid, info.ids[1], info.own)).toBe(3);
  const toast = page.locator('#undo-toast');
  await expect(toast).toContainText('Changed the Factor of “Science Fair Proposal”.');
  await expect(toast).toContainText(`${info.names[1]} is graded as a group again.`);
  await expect(page.locator('#undo-toast')).toHaveCount(1);
  await toast.locator('.undo-toast-btn').click();
  await expect.poll(() => levelOn(page, info.aid, info.ids[1], info.own)).toBe(0);
  expect(await levelOn(page, info.aid, info.ids[0], info.own)).toBe(3);
  const back = await stored(page, info.aid);
  expect(back.eachStudent).toEqual([info.own]);
  expect(await page.evaluate(a => getAssessmentWeight(a), back)).toBe(weight);
});

for (const which of ['row', 'factor']) {
  test(`Edit a Copy on scored work, then No to the ${which === 'row' ? 'row’s' : 'Factor’s'} question: nothing is written, not even the copy`, async ({
    page,
  }) => {
    const info = await setUp(page);
    await page.evaluate(({ aid, own, ids }) => {
      setRowForEachStudent('sci8', aid, own, true);
      upsertScore('sci8', ids[0], aid, own, 3, '2026-11-03', 'summative', '');
    }, info);
    const count = () => page.evaluate(() => getRubrics('sci8').length);
    const rubrics = await count();
    const snap = () =>
      page.evaluate(id => JSON.stringify([getScores('sci8'), getAssessments('sci8').find(a => a.id === id)]), info.aid);
    const before = await snap();
    await editForm(page, info.aid);
    await page.locator('[data-action="editRubricFromForm"]').click();
    await page.locator('.af-dialog-card button', { hasText: 'Edit a Copy for' }).click();
    await page.locator('#rubric-modal [data-action="geSave"]').click();
    await expect(page.locator('#rubric-modal')).toHaveCount(0);
    const ticks = page.locator('.af-card-scoring .af-each');
    if (which === 'row') {
      await expect(ticks.nth(1)).toHaveAttribute('aria-checked', 'true');
      await ticks.nth(1).click();
    } else {
      await page.fill('#af-weight', '3');
      await page.locator('#af-weight').blur();
    }
    await page.locator('[data-action="saveEditAssess"]').click();
    const dialog = page.locator('.confirm-overlay');
    await expect(dialog).toContainText(which === 'row' ? `Grade ${info.names[1]} as a Group?` : 'Change the Factor?');
    await dialog.locator('.confirm-cancel').click();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('#af-title')).toBeVisible();
    expect(await count()).toBe(rubrics);
    expect(await snap()).toBe(before);
  });
}

test('Edit a Copy on unscored work: the copy’s criteria keep their ticks', async ({ page }) => {
  const info = await setUp(page);
  await page.evaluate(({ aid, own }) => setRowForEachStudent('sci8', aid, own, true), info);
  await editForm(page, info.aid);
  await page.locator('[data-action="editRubricFromForm"]').click();
  await page.locator('.af-dialog-card button', { hasText: 'Edit a Copy for' }).click();
  await page.locator('#rubric-modal [data-action="geSave"]').click();
  await expect(page.locator('#rubric-modal')).toHaveCount(0);
  const ticks = page.locator('.af-card-scoring .af-each');
  await expect(ticks).toHaveCount(2);
  await expect(ticks.nth(0)).toHaveAttribute('aria-checked', 'false');
  await expect(ticks.nth(1)).toHaveAttribute('aria-checked', 'true');
  await save(page);
  const after = await stored(page, info.aid);
  expect(after.rubricId).not.toBe(undefined);
  const crits = await page.evaluate(id => getRubricById('sci8', id).criteria.map(c => c.id), after.rubricId);
  expect(crits).not.toContain(info.own);
  expect(after.eachStudent).toContain(crits[1]);
  expect(after.eachStudent).not.toContain(crits[0]);
});

test('unsaved ticks do not outlive the form: leave the page, come back, and Edit starts from what is saved', async ({
  page,
}) => {
  const info = await setUp(page);
  await editForm(page, info.aid);
  await tick(page, info.own).click();
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'true');
  // Leave in the app, as a teacher does (no reload): the page's state stays in memory.
  await page.evaluate(() => window.Router.navigate('/gradebook?course=sci8'));
  await page.waitForURL(/\/gradebook/);
  await page.evaluate(() => window.Router.navigate('/assignments?course=sci8'));
  await page.waitForSelector('#ac-' + info.aid);
  await page.evaluate(id => document.querySelector(`[data-action="editAssess"][data-aid="${id}"]`).click(), info.aid);
  await expect(tick(page, info.own)).toHaveAttribute('aria-checked', 'false');
  // Nothing changed, so Cancel closes without asking, and Save writes nothing.
  await page.locator('[data-action="cancelAssessForm"]').first().click();
  await expect(page.locator('.confirm-overlay')).toHaveCount(0);
  await expect(page.locator('#af-title')).toBeHidden();
  await editForm(page, info.aid);
  await save(page);
  expect((await stored(page, info.aid)).eachStudent).toBeUndefined();
});

test('a new piece: the tick in the rubric editor is saved with the piece', async ({ page }) => {
  await setUp(page);
  await page.goto('/assignments?course=sci8');
  await page.locator('[data-action="showNewForm"]').first().click();
  await page.fill('#af-title', 'Jigsaw');
  await page.locator('#af-category').selectOption({ index: 1 });
  await expect(page.locator('.af-ge-card .af-each')).toHaveCount(0);
  await page.locator('.af-collab-btn[data-collab="group"]').click();
  await page.locator('[data-action="geAddCrit"]').click();
  const ticks = page.locator('.af-ge-card .af-each');
  await expect(ticks).toHaveCount(2);
  // In the criterion column, between the name and + Competency.
  const order = await page.evaluate(() => {
    const th = document.querySelector('.af-ge-card .af-ge-crit');
    return [...th.children].map(el => el.className.split(' ')[0]);
  });
  expect(order.indexOf('af-ge-crit-name')).toBeLessThan(order.indexOf('af-sw-kind'));
  expect(order.indexOf('af-sw-kind')).toBeLessThan(order.indexOf('af-ge-tools'));
  await ticks.first().click();
  await expect(ticks.first()).toHaveAttribute('aria-checked', 'true');
  await shot(page, 'form-editor-ticked');
  const first = await ticks.first().getAttribute('data-each-row');
  await page.locator('[data-action="saveNewAssess"]:not([data-draft])').click();
  await expect(page.locator('#af-title')).toHaveCount(0);
  const made = await page.evaluate(() => getAssessments('sci8').find(a => a.title === 'Jigsaw'));
  expect(made.collaboration).toBe('group');
  expect(made.eachStudent).toEqual([first]);
  const rubric = await page.evaluate(id => getRubricById('sci8', id), made.rubricId);
  expect(rubric.criteria.map(c => c.id)).toContain(first);
  // The setting is the piece's, not the rubric's.
  expect(JSON.stringify(rubric)).not.toContain('eachStudent');
});

test('a piece scored by competencies: a tick under each competency', async ({ page }) => {
  await setUp(page);
  const aid = await page.evaluate(() => {
    const list = getAssessments('sci8');
    const a = list.find(
      x => !x.rubricId && !isPointsScored(x) && !isDibelsScored(x) && scoreTagIds(x, 'sci8').length > 1,
    );
    const ids = sortStudents(getStudents('sci8'), 'lastName').map(s => s.id);
    a.collaboration = 'pair';
    a.pairs = [ids.slice(0, 2), ids.slice(2, 4)];
    saveAssessments('sci8', list);
    return a.id;
  });
  const rows = await page.evaluate(
    id =>
      scoreTagIds(
        getAssessments('sci8').find(a => a.id === id),
        'sci8',
      ),
    aid,
  );
  await editForm(page, aid);
  const ticks = page.locator('.af-tag-rubric-card .af-each');
  await expect(ticks).toHaveCount(rows.length);
  await tick(page, rows[1]).click();
  await save(page);
  expect((await stored(page, aid)).eachStudent).toEqual([rows[1]]);
});

for (const [width, height] of [
  [1280, 800],
  [1440, 1000],
  [1680, 1000],
]) {
  for (const wide of [false, true]) {
    test(`the tick fits its column at ${width} × ${height}${wide ? ' in a wide font' : ''}`, async ({ page }) => {
      const info = await setUp(page, { width, height });
      await editForm(page, info.aid);
      if (wide) await page.addStyleTag({ content: WIDE });
      await tick(page, info.own).click();
      const check = () =>
        page.evaluate(() => {
          const bad = [];
          document.querySelectorAll('.af-each').forEach(btn => {
            const r = btn.getBoundingClientRect();
            const cell = btn.closest('th').getBoundingClientRect();
            const name = btn.querySelector('.af-sw-kind-name');
            const box = btn.querySelector('.af-sw-box').getBoundingClientRect();
            if (r.left < cell.left - 0.5 || r.right > cell.right + 0.5) bad.push('outside its column');
            if (r.height < 31.5) bad.push('height ' + r.height);
            if (name.scrollWidth > name.clientWidth + 1) bad.push('clipped ' + name.textContent);
            if (box.right > r.right - 4 || box.top < r.top || box.bottom > r.bottom) bad.push('box outside the tick');
            if (
              name.getBoundingClientRect().height > 18.5 &&
              r.height < 7 + 7 + name.getBoundingClientRect().height - 0.5
            )
              bad.push('squeezed ' + r.height);
          });
          // One line, and what it had to fit in: the name's room and the words' own width.
          const sizes = [...document.querySelectorAll('.af-each')].map(b => {
            const name = b.querySelector('.af-sw-kind-name');
            const words = document.createRange();
            words.selectNodeContents(name);
            return {
              h: b.getBoundingClientRect().height,
              lines: Math.round(name.getBoundingClientRect().height / 18),
              room: name.getBoundingClientRect().width,
              words: words.getBoundingClientRect().width,
              font: getComputedStyle(name).fontFamily.split(',')[0],
            };
          });
          return { bad, sizes };
        });
      const out = await check();
      expect(out.bad).toEqual([]);
      // In the app's font the name fits on one line, and the tick is 32 px (any font, any machine).
      if (!wide && width >= 1440) {
        await page.evaluate(() => document.fonts.ready);
        const sizes = (await check()).sizes;
        expect(
          sizes.map(t => t.lines),
          JSON.stringify(sizes),
        ).toEqual(sizes.map(() => 1));
        expect(sizes.every(t => Math.abs(t.h - 32) < 0.5)).toBe(true);
        // Ticked, the name is bolder and wider: both ticked, each still fits one line.
        await tick(page, info.group).click();
        await expect(page.locator('.af-each.is-on')).toHaveCount(2);
        const on = (await check()).sizes;
        expect(
          on.map(t => t.lines),
          JSON.stringify(on),
        ).toEqual(on.map(() => 1));
        expect(on.every(t => Math.abs(t.h - 32) < 0.5)).toBe(true);
      }
      if (width === 1440) await shot(page, wide ? 'form-wide-chosen' : 'form-chosen-1440');
    });
  }
}

test('a new piece in a wide font: the editor tick grows with its name', async ({ page }) => {
  await setUp(page, { width: 1440, height: 1000 });
  await page.goto('/assignments?course=sci8');
  await page.locator('[data-action="showNewForm"]').first().click();
  await page.addStyleTag({ content: WIDE });
  await page.fill('#af-title', 'Jigsaw');
  await page.locator('.af-collab-btn[data-collab="group"]').click();
  await page.locator('[data-action="geAddCrit"]').click();
  const ticks = page.locator('.af-ge-card .af-each');
  await ticks.first().click();
  const out = await page.evaluate(() =>
    [...document.querySelectorAll('.af-ge-card .af-each')].map(btn => {
      const name = btn.querySelector('.af-sw-kind-name');
      return {
        h: btn.getBoundingClientRect().height,
        nameH: name.getBoundingClientRect().height,
        clipped: name.scrollWidth > name.clientWidth + 1,
        inCell: btn.getBoundingClientRect().right <= btn.closest('th').getBoundingClientRect().right + 0.5,
      };
    }),
  );
  for (const t of out) {
    expect(t.clipped).toBe(false);
    expect(t.inCell).toBe(true);
    expect(t.h).toBeGreaterThanOrEqual(Math.min(32, 14 + t.nameH) - 0.5);
    expect(t.h).toBeGreaterThanOrEqual(14 + t.nameH - 0.5);
  }
  await shot(page, 'form-wide-editor');
});
