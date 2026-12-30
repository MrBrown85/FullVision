// A student's work is not lost: what they choose for Check and Hand In stays, though the page is drawn again while the
// chooser is open. It is, the first time each piece's screen opens: the page asks about groups, and draws again when it
// hears (s/team.ts). The choice then went to a button no longer on the page, and nothing was said.
import { expect, test } from '@playwright/test';
import { WORK } from '../tests/helpers/fake-student-submit.js';
import { wav } from './audio-squeeze-helpers.js';
import { openFair, PHOTO } from './send-screens.js';
import { PHONE } from './student-card-fake.js';

test.use(PHONE);

const NO_GROUPS = { state: 'none', members: [], can_start: false, needs_ok: false, max: null, by_teacher: false };
const GROUPS = { ...NO_GROUPS, can_start: true };
const TICKS = { photos: true, files: true, writing: true, recording: false, link: false };

/** Check and Hand In, with the answer about groups held until `hear()`, which waits for the page to be drawn again. */
async function openHeld(page, team, takes = TICKS, more = {}) {
  let tell;
  const held = new Promise(resolve => (tell = resolve));
  const settings = { takes_recording: takes.recording, takes_link: false, minutes: null, per: 'all', open: true };
  const summary = { status: 'none', parts: 0, ms: 0, last_at: null, new_from_partner: 0 };
  const empty = { ok: true, assessment_id: WORK.fair, status: 'none', settings, me: 'cece', members: [], parts: [] };
  const answers = { rec: empty, 'rec-links': { ok: true, links: {} } };
  const { errors, posts } = await openFair(
    page,
    { students_send: 'photos_files', takes },
    {
      more,
      recList: { ok: true, recordings: [{ assessment_id: WORK.fair, settings, summary }] },
      serve: {
        answer: async ({ route }) => {
          if (answers[route]) return { status: 200, json: answers[route] };
          if (route !== 'team') return null;
          await held;
          return { status: 200, json: { ok: true, team } };
        },
      },
    },
  );
  const hear = async () => {
    const before = await page.locator('main.sp-send').elementHandle();
    tell();
    await expect.poll(() => before.evaluate(each => each.isConnected)).toBe(false);
    await expect(page.getByRole('button', { name: 'Create Group' })).toHaveCount(team.can_start ? 1 : 0);
  };
  return { hear, answers, errors, posts };
}

/** Presses the button, as a student does, and answers the chooser it opens. */
async function choose(page, name) {
  const opened = page.waitForEvent('filechooser');
  await page.locator('label', { hasText: name }).click();
  return opened;
}
const pages = page => page.locator('.sp-send-page');
const handIn = page => page.getByRole('button', { name: 'Hand In', exact: true });

async function hasOnePhoto(page) {
  const anyway = page.getByRole('button', { name: 'Use It Anyway' });
  await expect(anyway.or(pages(page)).first()).toBeVisible();
  if (await anyway.isVisible()) await anyway.click();
  await expect(pages(page)).toHaveCount(1);
  await expect(handIn(page)).toBeEnabled();
}

for (const [kind, team] of [
  ['with groups', GROUPS],
  ['without', NO_GROUPS],
])
  for (const button of ['Use Camera', 'Choose File'])
    test(`work ${kind}: a photo from ${button} is there, though the page heard about groups meanwhile`, async ({
      page,
    }) => {
      const { hear, errors } = await openHeld(page, team);
      const chooser = await choose(page, button);
      await hear();
      await chooser.setFiles(PHOTO);
      await hasOnePhoto(page);
      expect(errors).toEqual([]);
    });

test('a photo is there when the answer about groups never comes', async ({ page }) => {
  await openHeld(page, NO_GROUPS);
  await (await choose(page, 'Choose File')).setFiles(PHOTO);
  await hasOnePhoto(page);
});

test('an audio file chosen for a recording is taken, though the page heard about groups meanwhile', async ({
  page,
}) => {
  const { hear, posts } = await openHeld(page, NO_GROUPS, { ...TICKS, recording: true });
  const chooser = await choose(page, 'Choose Audio File');
  await hear();
  await chooser.setFiles({ name: 'my-talk.wav', mimeType: 'audio/wav', buffer: wav(3) });
  await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
  // It goes up, as a part of this work's recording, and once.
  const parts = () => posts.map(({ body }) => body).filter(({ route }) => route === 'rec-part-start');
  await expect.poll(parts).toMatchObject([{ assessment_id: WORK.fair, ms: 3000 }]);
});

test('a note being typed goes on where it was, though the page heard about groups meanwhile', async ({ page }) => {
  const { hear } = await openHeld(page, GROUPS);
  const note = page.locator('#sp-send-note');
  await note.fill('I can fix the end');
  for (let step = 0; step < 4; step++) await note.press('ArrowLeft');
  await hear();
  await page.keyboard.type(' very');
  await expect(note).toHaveValue('I can fix the very end');
});

/** The photo is on nothing the page shows. */
async function hasNoPhoto(page) {
  await page.waitForTimeout(1000); // longer than a photo takes to come up
  await expect(pages(page)).toHaveCount(0);
  await expect(handIn(page)).toBeDisabled();
}

test('a photo chosen as the sign-in ended goes to nobody, though the same work is open again', async ({ page }) => {
  const { answers } = await openHeld(page, NO_GROUPS);
  await (await choose(page, 'Choose File')).setFiles(PHOTO);
  await hasOnePhoto(page);
  const chooser = await choose(page, 'Add Page or File');
  answers['send-start'] = { ok: false, error: 'signed_out' };
  await handIn(page).click();
  await page.locator('#sp-code').fill('P3R8-WDK4');
  await page.locator('#sp-code').press('Enter');
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page.getByRole('button', { name: 'Hand In Work' }).filter({ visible: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
  await chooser.setFiles(PHOTO);
  await hasNoPhoto(page);
});

test('a photo chosen for one piece of work never lands on another', async ({ page }) => {
  const takesFiles = { open: true, students_send: 'photos_files', takes: TICKS };
  const both = { sendWork: { [WORK.fair]: takesFiles, [WORK.quick]: takesFiles } };
  await openHeld(page, NO_GROUPS, TICKS, both);
  const chooser = await choose(page, 'Choose File');
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: /^To Do/ }).click();
  const quick = page.locator('.sp-piece', { hasText: 'Immune System Quick Check' });
  await quick.getByRole('button', { name: 'Hand In Work' }).click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
  await expect(page.locator('main')).toContainText('Immune System Quick Check');
  await chooser.setFiles(PHOTO);
  await hasNoPhoto(page);
});
