// Observations written, changed and deleted on the phone, by the Observe tab and by Sweep, each read back from the
// database, which has each once: with its words, its student, its type and its tags.
import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { ask, quoted } from './local-database.js';
import { answerPage, signOut } from './saves.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const APP = `${STUDENT_PAGE}/teacher-mobile/index.html`;
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' };
/** What asks the server to keep a new observation, in either database's words. */
const ADDS = ['create_observation', 'observation here'];

/** Every observation with these words, one line for each student it is about: [student, type, tags]. */
async function stored(words) {
  const today = `select s.first_name as who, o.sentiment as type, o.dims as tags
    from public.observation o join public.observation_student about on about.observation_id = o.id
    join public.enrollment e on e.id = about.enrollment_id join public.student s on s.id = e.student_id
    where o.body = ${quoted(words)}`;
  const fresh = `select p.first_name as who, o.type, o.tags
    from fv.observation o join fv.student s on s.id = o.student_id join fv.person p on p.id = s.person_id
    where o.gone_at is null and o.words = ${quoted(words)}`;
  const said = `select coalesce(json_agg(json_build_array(who, type, tags) order by who), '[]')`;
  return JSON.parse(await ask(`${said} from (${IS_NEW ? fresh : today}) found`));
}

/** How many follow-ups with these words are kept. */
const followUps = words =>
  ask(
    IS_NEW
      ? `select count(*) from fv.followup f join fv.observation o on o.id = f.observation_id
          where f.gone_at is null and o.gone_at is null and f.words = ${quoted(words)}`
      : `select count(*) from public.observation where follow_up_of is not null and body = ${quoted(words)}`,
  );

const test = base.extend({
  saves: async ({}, use) => use({ sent: [], onSave: null }),
  /** The teacher's phone, signed in, on Observe. */
  phone: async ({ browser, contextOptions, saves }, use, info) => {
    const context = await browser.newContext({ ...contextOptions, ...PHONE });
    const page = await context.newPage();
    await answerPage(page, saves);
    await page.goto(APP);
    await page.locator('#m-si-email').fill(TEACHER);
    await page.locator('#m-si-password').fill(SERVER.password);
    await page.locator('#m-si-submit').click();
    await openTab(page, 'observe');
    await use(page);
    await signOut(page, info);
    await context.close();
  },
});
test.skip(IS_NEW, 'Until the phone app is built for the new database');

const openTab = (page, name) => page.locator(`.m-tab-item[data-tab="${name}"]`).click();
const card = (page, words) => page.locator('#m-obs-cards .m-obs-card', { hasText: words });
const allSaved = page => page.locator('#sync-indicator-dot[title="All changes saved"]').first();
const toast = page => page.locator('#m-toast');
const newWords = about => `${about} ${randomUUID()}`;

/** Picks rows in one of the sheet's lists, and goes back to the sheet. */
async function choose(page, kind, ...names) {
  await page.locator(`[data-action="m-obs-picker"][data-kind="${kind}"]`).first().click();
  for (const name of names) await page.locator('.m-pick-row', { hasText: name }).click();
  await page.locator('[data-action="m-obs-picker-back"]').last().click();
}

/** Writes one about these students, a Strength tagged Curiosity, and saves it. */
async function write(page, words, ...students) {
  await page.locator('[data-action="m-obs-new"]').click();
  await choose(page, 'students', ...students);
  await page.locator('#m-obs-edit .obs-band-tab', { hasText: 'Strength' }).click();
  await choose(page, 'tags', 'Curiosity');
  await page.locator('#m-obs-text').fill(words);
  await page.locator('#m-obs-submit').click();
  await expect(card(page, words)).toHaveCount(students.length);
}

const openSheet = (page, words) => card(page, words).locator('.m-obs-text').click();

async function deleteFromSheet(page, words) {
  await openSheet(page, words);
  await page.locator('#m-obs-edit [data-action="m-obs-delete"]').click();
}

test('one about two students is kept once for each, with its words, type and tags', async ({ phone }) => {
  const words = newWords('Asked why it floats');
  await write(phone, words, 'Ada Birch', 'Ben Cedar');
  const kept = [
    ['Ada', 'strength', ['curiosity']],
    ['Ben', 'strength', ['curiosity']],
  ];
  await expect.poll(() => stored(words)).toEqual(kept);
  await phone.reload();
  await openTab(phone, 'observe');
  await expect(card(phone, words)).toHaveCount(2);
  expect(await stored(words)).toEqual(kept);
});

test('one changed keeps the new words, type and tags, and is still one', async ({ phone }) => {
  const [before, after] = [newWords('Quiet today'), newWords('Quiet, then led the group')];
  await write(phone, before, 'Ada Birch');
  await expect.poll(() => stored(before)).toHaveLength(1);
  await openSheet(phone, before);
  await phone.locator('#m-obs-edit .obs-band-tab', { hasText: 'Growth' }).click();
  await choose(phone, 'tags', 'Curiosity', 'Resilience');
  await phone.locator('#m-obs-text').fill(after);
  await phone.locator('#m-obs-submit').click();
  await expect.poll(() => stored(after)).toEqual([['Ada', 'growth', ['resilience']]]);
  expect(await stored(before)).toEqual([]);
});

test('Undo keeps a deleted one and its follow-up, and deleted again both are gone', async ({ phone }) => {
  const [words, what] = [newWords('Left early'), newWords('Rang home')];
  await write(phone, words, 'Cleo Dale');
  await card(phone, words).locator('[data-fu-action="add"]').click();
  await phone.locator('#obs-fu-text').fill(what);
  await phone.locator('[data-fu-action="save"]').click();
  await phone.locator('#m-obs-edit [data-action="m-obs-edit-cancel"]').click();
  await expect.poll(() => followUps(what)).toBe('1');
  const askedDelete = async () => {
    await deleteFromSheet(phone, words);
    await phone.locator('.m-confirm-ok').click();
    await expect(card(phone, words)).toHaveCount(0);
    await expect(toast(phone)).toContainText('Observation deleted');
  };

  await askedDelete();
  await toast(phone).getByRole('button', { name: 'Undo' }).click();
  await expect(card(phone, words)).toHaveCount(1);
  await phone.waitForTimeout(7000); // past the six seconds a deletion waits
  await phone.reload();
  await openTab(phone, 'observe');
  await expect(card(phone, words)).toHaveCount(1);
  expect(await stored(words)).toEqual([['Cleo', 'strength', ['curiosity']]]);
  expect(await followUps(what)).toBe('1');

  await askedDelete();
  await expect.poll(() => stored(words), { timeout: 15_000 }).toEqual([]);
  expect(await followUps(what)).toBe('0');
  await phone.reload();
  await openTab(phone, 'observe');
  await expect(phone.locator('#m-obs-cards')).toBeVisible();
  await expect(card(phone, words)).toHaveCount(0);
});

test('Sweep keeps one for each student', async ({ phone }) => {
  await phone.getByRole('button', { name: 'Sweep' }).click();
  const said = {};
  for (const [who, type] of [
    ['Ada', 'Strength'],
    ['Ben', 'Concern'],
    ['Cleo', 'Note'],
  ]) {
    said[who] = newWords(`Sweep saw ${who}`);
    await phone.locator('.m-sweep-tile', { hasText: who }).click();
    await phone.locator('.m-sweep-type', { hasText: type }).click();
    await phone.locator('[data-action="m-sweep-write"]').click();
    await phone.locator('#m-sweep-text').fill(said[who]);
    await phone.locator('#m-sweep-save').click();
    await expect(toast(phone)).toContainText(`Saved for ${who}`);
  }
  await expect.poll(() => stored(said.Cleo)).toEqual([['Cleo', 'note', []]]);
  expect(await stored(said.Ada)).toEqual([['Ada', 'strength', []]]);
  expect(await stored(said.Ben)).toEqual([['Ben', 'concern', []]]);
});

test('one the server turns away for now goes again after a reload, and lands once', async ({ phone, saves }) => {
  const words = newWords('Turned away at first');
  let refused = 0;
  saves.onSave = async ({ name, route, land }) => {
    if (!ADDS.includes(name)) return (await land())();
    refused++;
    const headers = { 'access-control-allow-origin': '*' };
    await route.fulfill({ status: 503, headers, json: { message: 'Refused by the test' } });
  };
  await write(phone, words, 'Dev Elm');
  await expect.poll(() => refused).toBeGreaterThan(0);
  expect(await stored(words)).toEqual([]);
  saves.onSave = null;
  await phone.reload();
  await expect.poll(() => stored(words)).toEqual([['Dev', 'strength', ['curiosity']]]);
  await expect(allSaved(phone)).toHaveCount(1);
  expect(await stored(words)).toHaveLength(1);
});

test('a slow one still lands, once, when the teacher leaves before it is answered', async ({ phone, saves }) => {
  const words = newWords('Slow to go');
  const held = [];
  saves.onSave = async ({ name, land }) => {
    if (ADDS.includes(name)) return void held.push(name); // on its way, and never there
    await (
      await land()
    )();
  };
  await write(phone, words, 'Dev Elm');
  await expect.poll(() => held.length).toBe(1);
  await openTab(phone, 'students');
  expect(await stored(words)).toEqual([]);
  // The app is left too, and the request with it: what the phone kept is all that can send it now.
  saves.onSave = null;
  await phone.reload();
  await expect.poll(() => stored(words)).toEqual([['Dev', 'strength', ['curiosity']]]);
});

test('one whose answer is lost goes again, and counts once', async ({ phone, saves }) => {
  const words = newWords('Sent twice');
  let sent = 0;
  saves.onSave = async ({ name, route, land }) => {
    const tell = await land();
    if (!ADDS.includes(name) || sent++) return tell();
    await route.abort('connectionreset'); // the database has it; the phone never hears
  };
  await write(phone, words, 'Dev Elm');
  await expect.poll(() => sent, { timeout: 20_000 }).toBeGreaterThan(1);
  await expect(allSaved(phone)).toHaveCount(1);
  expect(await stored(words)).toEqual([['Dev', 'strength', ['curiosity']]]);
});
