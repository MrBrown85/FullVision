import { test, expect } from '@playwright/test';

/* Work Together on the teacher's desktop (docs/plans/audio-submissions-plan.md, G3; artboards 58, 71, 73): Change
   Groups from the assignment card's ⋯ menu, Groups Asking from the card's "3 Groups Asking" and the Dashboard
   Inbox's card. Demo Mode, Science 8's Light Refraction Lab, with three groups asking. */

test.use({ viewport: { width: 1440, height: 900 } });

const AID = 'sci8a21';
const ON = () => localStorage.setItem('fv-build-workTogether', '1');

async function setUp(page, { flag = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (flag) await page.addInitScript(ON);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => getAssessments('sci8').length > 0, null, { timeout: 15000 });
  return errors;
}

async function openCard(page) {
  await page.goto('/assignments?course=sci8');
  const card = page.locator(`#ac-${AID}`);
  await card.locator('[data-action="toggleAssess"]').first().click();
  return card;
}

async function openChange(page, card) {
  await card.locator('.assess-more-btn').click();
  await card.getByRole('menuitem', { name: 'Change Groups' }).click();
  const dlg = page.getByRole('dialog', { name: 'Change Groups' });
  await expect(dlg).toBeVisible();
  return dlg;
}

// Drag events dispatched straight to the elements, as the other drag specs do (a mouse drag can miss while the dialog settles).
async function drag(page, sid, drop) {
  const dt = await page.evaluateHandle(() => new DataTransfer());
  await page.locator(`#team-change [data-team-sid="${sid}"]`).dispatchEvent('dragstart', { dataTransfer: dt });
  const target = page.locator(`#team-change [data-team-drop="${drop}"]`);
  await target.dispatchEvent('dragover', { dataTransfer: dt });
  await target.dispatchEvent('drop', { dataTransfer: dt });
}

const groupsOf = page => page.evaluate(id => getAssessments('sci8').find(a => a.id === id).groups, AID);

test('flag off: no menu item, no card button, no Inbox card', async ({ page }) => {
  const errors = await setUp(page, { flag: false });
  const card = await openCard(page);
  await card.locator('.assess-more-btn').click();
  await expect(card.getByRole('menuitem', { name: 'Change Groups' })).toHaveCount(0);
  await expect(page.locator('.team-ask-btn')).toHaveCount(0);
  await page.goto('/dashboard');
  await expect(page.locator('.team-ask-card')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Groups Asking: OK one, say no to one, OK All; the card button goes', async ({ page }) => {
  const errors = await setUp(page);
  const card = await openCard(page);
  const btn = card.getByRole('button', { name: '3 Groups Asking' });
  await expect(btn).toBeVisible();
  await btn.click();
  const dlg = page.getByRole('dialog', { name: '3 Groups Asking to Work Together' });
  await expect(dlg).toBeVisible();
  await expect(dlg.locator('.team-ask-row')).toHaveCount(3);
  await expect(dlg.locator('.team-ask-row').first()).toContainText('Priya');
  await expect(dlg.locator('.team-ask-note').first()).toContainText(/^Asked \w{3} \d{1,2}:\d{2} · /);
  await dlg.locator('.team-ask-row').first().getByRole('button', { name: 'OK', exact: true }).click();
  await expect(page.getByRole('dialog', { name: '2 Groups Asking to Work Together' })).toBeVisible();
  const second = page.locator('.team-ask-row').first();
  await expect(second).toContainText('Noor');
  await second.getByRole('button', { name: 'Say No' }).click();
  await expect(page.getByRole('dialog', { name: '1 Group Asking to Work Together' })).toBeVisible();
  // The group that was told no is off the piece's groups; the OK'd one is on.
  const kept = (await groupsOf(page)).map(g => g.join());
  expect(kept).toContain('st9,st10,st4');
  expect(kept).not.toContain('st2,st3');
  await page.getByRole('button', { name: 'OK', exact: true }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.team-ask-btn')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('OK All closes the list and the card button and the Inbox card go', async ({ page }) => {
  const errors = await setUp(page);
  await page.goto('/dashboard');
  const inbox = page.locator('.team-ask-card');
  await expect(inbox).toHaveCount(1);
  await expect(inbox).toContainText('Asking to Work Together');
  await expect(inbox.getByRole('button', { name: 'See 3 Groups' })).toBeVisible();
  await inbox.getByRole('button', { name: 'See 3 Groups' }).click();
  await page.getByRole('button', { name: 'OK All 3' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.team-ask-card')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Change Groups: move by drag and by menu, a graded student cannot move, Save', async ({ page }) => {
  const errors = await setUp(page);
  // One student of the first group has been graded.
  await page.evaluate(aid => {
    const sc = getScores('sci8');
    sc.st4 = (sc.st4 || [])
      .filter(e => e.assessmentId !== aid)
      .concat([{ assessmentId: aid, score: 3, type: 'summative' }]);
    saveScores('sci8', sc);
  }, AID);
  const card = await openCard(page);
  const dlg = await openChange(page, card);
  await expect(dlg.getByText('Made by Students')).toHaveCount(3);
  // The first group is graded together, so none of its three students can move.
  for (const sid of ['st9', 'st10', 'st4']) {
    const row = dlg.locator(`[data-team-sid="${sid}"]`);
    await expect(row).toContainText('Graded');
    await expect(row).not.toHaveAttribute('draggable', 'true');
    await expect(row.getByRole('button', { name: /Move/ })).toHaveCount(0);
  }
  // By drag: a student out of the five-student group.
  await drag(page, 'st7', 'none');
  await expect(dlg.locator('[data-team-drop="none"] [data-team-sid="st7"]')).toBeVisible();
  // By menu: Sam out of Noor's pair, into a new group.
  await dlg.locator('[data-team-sid="st3"]').getByRole('button', { name: /Move/ }).click();
  await page.getByRole('menuitem', { name: 'New Group' }).click();
  await expect(dlg.locator('[data-team-sid="st3"]')).toBeVisible();
  await dlg.getByRole('button', { name: 'Save Groups' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const groups = (await groupsOf(page)).map(g => g.join());
  // The graded group stays as it was; the two students moved are out of their groups.
  expect(groups).toContain('st9,st10,st4');
  expect(groups.join(' ')).not.toContain('st7');
  expect(groups.join(' ')).not.toContain('st3');
  expect(errors).toEqual([]);
});

test('Change Groups: Cancel changes nothing; Change on a group asking opens it', async ({ page }) => {
  const errors = await setUp(page);
  const before = await page.evaluate(id => getAssessments('sci8').find(a => a.id === id).groups, AID);
  const card = await openCard(page);
  const dlg = await openChange(page, card);
  await drag(page, 'st2', 'none');
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  expect(await groupsOf(page)).toEqual(before);
  await card.getByRole('button', { name: '3 Groups Asking' }).click();
  await page.locator('.team-ask-row').nth(1).getByRole('button', { name: 'Change' }).click();
  const change = page.getByRole('dialog', { name: 'Change Groups' });
  await expect(change.locator('.team-col.is-focus')).toContainText('Noor');
  await change.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('dialog', { name: '3 Groups Asking to Work Together' })).toBeVisible();
  expect(errors).toEqual([]);
});
