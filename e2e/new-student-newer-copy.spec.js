// Where a teacher types on the rebuilt Student page, and a newer copy of the same thing comes from another device: the
// words being typed stay, and a box opened and saved with nothing typed doesn't put the old words back over the newer.
// Every answer is read back from what is stored.
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const CID = 'sci8';
const ANA = 'st2';
const panel = page => page.getByRole('tabpanel');
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function openTab(page, tab) {
  await page.goto(`${NEW_APP}/student?${new URLSearchParams({ id: ANA, course: CID, tab })}`);
  await expect(panel(page).getByRole('heading').first()).toBeVisible();
}

/** What is stored of this part of the class. */
const kept = (page, part) => page.evaluate(([cid, name]) => window._cache[name][cid], [CID, part]);

/** The server's newer copy of one part of the class comes, then a change made here draws the page again. */
async function comesIn(page, part, value) {
  await page.evaluate(
    async ([cid, name, newer]) => {
      window._persistLoadedField(cid, name, newer);
      window._invalidateAndRerender();
      window.toggleFlag(cid, 'st5');
      for (let i = 0; i < 3; i += 1) await new Promise(requestAnimationFrame);
    },
    [CID, part, value],
  );
}

/** Each of the class's first competencies, by id and name. */
const competencies = page =>
  page.evaluate(
    cid =>
      window
        .getSections(cid)
        .slice(0, 2)
        .map(({ id, name }) => ({ id, name })),
    CID,
  );

test.beforeEach(({ page }) => openDemo(page));

test('a goal and a reflection being typed stay when a newer one comes, and are what is saved', async ({ page }) => {
  await openTab(page, 'profile');
  const [one, two] = await competencies(page);
  await button(page, 'Add Goal').click();
  await button(page, `+ Goal: ${one.name}`).click();
  const goal = page.getByLabel(`Goal for ${one.name}`);
  await goal.fill('Half a thought');
  await comesIn(page, 'goals', { ...(await kept(page, 'goals')), [ANA]: { [one.id]: 'From the other computer' } });
  await expect(goal).toHaveValue('Half a thought');
  await goal.press('Enter');
  await expect(goal).toHaveCount(0);
  expect((await kept(page, 'goals'))[ANA][one.id]).toBe('Half a thought');

  await button(page, `+ Reflection: ${two.name}`).click();
  const said = page.getByLabel(`Self-reflection for ${two.name}`);
  await said.fill('I can plan a test');
  const newer = { confidence: 2, text: 'From the other computer', date: '2026-11-02T18:00:00Z' };
  await comesIn(page, 'reflections', { ...(await kept(page, 'reflections')), [ANA]: { [two.id]: newer } });
  await expect(said).toHaveValue('I can plan a test');
  await said.press('Enter');
  await expect(said).toHaveCount(0);
  expect((await kept(page, 'reflections'))[ANA][two.id].text).toBe('I can plan a test');
});

test('a goal box opened and saved with nothing typed leaves the newer goal, there before or not', async ({ page }) => {
  await openTab(page, 'profile');
  const [one] = await competencies(page);
  for (const [was, opens] of [
    ['', `+ Goal: ${one.name}`],
    ['The old goal', `Edit Goal: ${one.name}`],
  ]) {
    await comesIn(page, 'goals', { [ANA]: { [one.id]: was } });
    if (!was) await button(page, 'Add Goal').click();
    await button(page, opens).click();
    await comesIn(page, 'goals', { [ANA]: { [one.id]: 'The newer goal' } });
    await page.getByLabel(`Goal for ${one.name}`).press('Enter');
    await expect(page.getByLabel(`Goal for ${one.name}`)).toHaveCount(0);
    expect((await kept(page, 'goals'))[ANA][one.id]).toBe('The newer goal');
    await expect(page.getByText('Goal removed')).toHaveCount(0);
  }
});

test('a reflection box opened and saved with nothing typed leaves the newer one', async ({ page }) => {
  await openTab(page, 'profile');
  const [one] = await competencies(page);
  const said = text => ({ confidence: 2, text, date: '2026-11-02T18:00:00Z' });
  await comesIn(page, 'reflections', { [ANA]: { [one.id]: said('The old words') } });
  await button(page, `Edit Reflections: ${one.name}`).click();
  await comesIn(page, 'reflections', { [ANA]: { [one.id]: said('The newer words') } });
  await page.getByLabel(`Self-reflection for ${one.name}`).press('Enter');
  await expect(page.getByLabel(`Self-reflection for ${one.name}`)).toHaveCount(0);
  expect((await kept(page, 'reflections'))[ANA][one.id]).toEqual(said('The newer words'));
});

test('an override opened and saved with nothing changed leaves the newer level, reason and day', async ({ page }) => {
  await openTab(page, 'comps');
  const [one] = await competencies(page);
  const set = (level, reason, date) => ({ [ANA]: { [one.id]: { level, reason, date, calculated: 2 } } });
  await comesIn(page, 'overrides', set(4, 'The old reason', '2026-10-05'));
  await panel(page)
    .getByRole('button', { name: new RegExp(`^${one.name}`) })
    .click();
  await button(page, 'Edit Override').click();
  await comesIn(page, 'overrides', set(3, 'The newer reason', '2026-11-02'));
  await button(page, 'Save Override').click();
  await expect(button(page, 'Save Override')).toHaveCount(0);
  expect(await kept(page, 'overrides')).toEqual(set(3, 'The newer reason', '2026-11-02'));
});

test('a self-assessment opened and saved with nothing changed leaves the newer one', async ({ page }) => {
  await openTab(page, 'profile');
  const core = panel(page)
    .locator('section', { has: page.getByRole('heading', { name: 'Core Competencies' }) })
    .last();
  const words = core.getByRole('textbox').first();
  await core.getByRole('button', { name: /: / }).first().click();
  await words.fill('The old words');
  await button(core, 'Save').click();
  await expect(words).toHaveCount(0);
  const all = await kept(page, 'coreSelf');
  const newer = JSON.parse(JSON.stringify(all).replaceAll('The old words', 'The newer words'));
  expect(newer).not.toEqual(all);
  await core
    .getByRole('button', { name: /^Edit: / })
    .first()
    .click();
  await expect(words).toHaveValue('The old words');
  await comesIn(page, 'coreSelf', newer);
  await button(core, 'Save').click();
  await expect(words).toHaveCount(0);
  expect(await kept(page, 'coreSelf')).toEqual(newer);
});

test('Edit Student saves only what was changed in it, over a newer copy', async ({ page }) => {
  await openTab(page, 'overview');
  const ana = async () => (await kept(page, 'students')).find(({ id }) => id === ANA);
  const comes = async more =>
    comesIn(
      page,
      'students',
      (await kept(page, 'students')).map(each => (each.id === ANA ? { ...each, ...more } : each)),
    );
  await button(page, 'Edit Student').click();
  await comes({ studentNumber: 'NEWER-1' });
  await button(page.getByRole('dialog'), 'Save').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect((await ana()).studentNumber).toBe('NEWER-1');

  await button(page, 'Edit Student').click();
  await page.getByLabel(/^Preferred/).fill('Nono');
  await comes({ studentNumber: 'NEWER-2' });
  await expect(page.getByLabel(/^Preferred/)).toHaveValue('Nono');
  await button(page.getByRole('dialog'), 'Save').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await ana()).toMatchObject({ preferred: 'Nono', studentNumber: 'NEWER-2' });
});

test('a follow-up opened and saved with nothing changed leaves the newer one', async ({ page }) => {
  await openTab(page, 'evidence');
  const notes = text => ({
    [ANA]: [
      {
        ...{ id: 'n', text: 'Led the lab', dims: [], sentiment: 'growth', created: '2026-11-02T18:00:00Z' },
        followUps: [{ id: 'f', kind: null, text, date: '2026-11-03' }],
      },
    ],
  });
  await comesIn(page, 'observations', notes('The old words'));
  await panel(page)
    .getByRole('button', { name: /^1 Follow-Up/ })
    .click();
  await panel(page)
    .getByRole('button', { name: /The old words/ })
    .last()
    .click();
  const box = page.getByRole('dialog', { name: 'Edit Follow-Up' });
  await comesIn(page, 'observations', notes('The newer words'));
  await button(box, 'Save').click();
  await expect(box).toHaveCount(0);
  expect((await kept(page, 'observations'))[ANA][0].followUps[0].text).toBe('The newer words');
});
