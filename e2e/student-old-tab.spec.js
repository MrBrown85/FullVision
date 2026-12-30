import { expect, test } from '@playwright/test';
import {
  CECE,
  OMAR,
  WORK,
  fakeStudentSubmit,
  id,
  sampleCard,
  samplePage,
} from '../tests/helpers/fake-student-submit.js';
import { PHOTO } from './send-screens.js';
import { KEY, PHONE, SIGNED_OUT, TODAY, logOut, openLearning, serve, signIn } from './student-card-fake.js';

/* Who can see what, and a save. Cece leaves a tab open and signs out in another; Omar signs in there.
   - The old tab never signs Omar out, and never takes work of his waiting on the device (live-faults.md, G34).
     A browser puts a tab nobody looks at to sleep: it hears of the sign-out only once it is looked at again (sleepy).
   - The old tab closes, whatever she was working on in it (G29). A sign-in that ends by itself closes no work. */

test.use({ ...PHONE, serviceWorkers: 'block' });

const omar = () =>
  sampleCard(TODAY, {
    code: 'ABCDEFGH',
    enrollment: OMAR,
    first: 'Omar',
    birthday: null,
    number: '7654321',
    page: { ...samplePage(TODAY), student: { enrollment_id: OMAR, first_name: 'Omar' } },
  });
// Cece's card for a second class.
const humanities = () => {
  const base = samplePage(TODAY);
  const course = { ...base.course, name: 'Humanities 8', block: 'A' };
  const student = { enrollment_id: id(3), first_name: 'Cece' };
  return sampleCard(TODAY, { code: 'K7M4QX2P', enrollment: id(3), course, page: { ...base, student, course } });
};
const TICKS = { photos: true, files: true, writing: true, recording: true, link: false };
const school = more =>
  fakeStudentSubmit({
    ...more,
    cards: [sampleCard(TODAY), omar(), humanities()],
    sendWork: { [WORK.fair]: { open: true, students_send: 'photos_files', takes: TICKS } },
  });

/* A tab that can sleep: while it does, it hears nothing. */
async function sleepy(page) {
  await page.addInitScript(() => {
    window.asleep = false;
    ['storage', 'focus', 'pageshow', 'visibilitychange'].forEach(name =>
      window.addEventListener(name, e => window.asleep && e.stopImmediatePropagation(), true),
    );
  });
}
const sleep = page => page.evaluate(() => void (window.asleep = true));
const wake = page =>
  page.evaluate(() => {
    window.asleep = false;
    window.dispatchEvent(new Event('focus'));
  });

async function openWork(page) {
  await page.getByRole('button', { name: 'Coming Up 1' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Hand In Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
}
async function addPhoto(page) {
  await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(PHOTO);
  const anyway = page.getByRole('button', { name: 'Use It Anyway' });
  await expect(anyway.or(page.locator('.sp-send-page')).first()).toBeVisible();
  if (await anyway.isVisible()) await anyway.click();
  await expect(page.locator('.sp-send-page')).toHaveCount(1);
}

/* Cece's tab, and another on the same browser with her page open. */
async function twoTabs(page, { answer, lost = [] } = {}) {
  const fn = school();
  await sleepy(page);
  const posts = await serve(page, fn, { answer });
  await signIn(page);
  const other = await page.context().newPage();
  let down = false;
  await serve(other, fn, { fail: body => lost.includes(body.route) || (down && body.route === 'send-start') });
  await other.goto('/s/');
  await expect(other.getByRole('heading', { name: 'Assignments' })).toBeAttached();
  return { fn, other, posts, cut: on => (down = on) };
}
async function omarSignsIn(tab) {
  await tab.goto('/s/#ABCD-EFGH');
  await tab.getByLabel('Student Number').fill('7654321');
  await tab.getByRole('button', { name: 'Yes' }).click();
  await expect(tab.getByRole('heading', { name: 'Assignments' })).toBeAttached();
}
/* Omar hands a photo in with no internet: it waits on the device. */
async function omarsPhotoWaits({ other, cut }) {
  cut(true);
  await openWork(other);
  await addPhoto(other);
  await other.getByRole('button', { name: 'Hand In', exact: true }).click();
  await expect(other.getByRole('heading', { name: 'Not Handed In Yet' })).toBeVisible();
  await expect.poll(() => waiting(other)).toEqual([OMAR]);
}

const closed = page => expect(page.getByText(SIGNED_OUT)).toBeVisible();
// Whose sign-in the device holds, and whose photos wait on it.
const holds = page => page.evaluate(key => (JSON.parse(localStorage.getItem(key) || 'null') || {}).e || '', KEY);
const waiting = page =>
  page.evaluate(async () => {
    if (!(await indexedDB.databases()).some(d => d.name === 'fv-s-send')) return [];
    const db = await new Promise((yes, no) => {
      const r = indexedDB.open('fv-s-send');
      r.onsuccess = () => yes(r.result);
      r.onerror = () => no(r.error);
    });
    const rows = await new Promise((yes, no) => {
      const r = db.transaction('meta', 'readonly').objectStore('meta').getAll();
      r.onsuccess = () => yes(r.result);
      r.onerror = () => no(r.error);
    });
    db.close();
    return rows.map(r => r.enrollment);
  });

/* Omar's page opens again by itself, and his photo is still there to hand in. */
async function omarKeepsAll(tab, cut) {
  expect(await holds(tab)).toBe(OMAR);
  expect(await waiting(tab)).toEqual([OMAR]);
  cut(true);
  await tab.goto('/s/');
  await expect(tab.getByRole('heading', { name: 'Not Handed In Yet' })).toBeVisible();
  await expect(tab.locator('.sp-send-page')).toHaveCount(1);
}

test('Hand In pressed in Cece’s old tab: Omar stays signed in, and his photo still waits', async ({ page }) => {
  const { other, cut } = await twoTabs(page);
  await openWork(page);
  await addPhoto(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await omarsPhotoWaits({ other, cut });
  await page.bringToFront();
  await page.getByRole('button', { name: 'Hand In', exact: true }).click();
  await closed(page);
  await omarKeepsAll(other, cut);
});

test('Cece’s old tab looked at again: it closes, and Omar’s photo still waits', async ({ page }) => {
  const { other, cut } = await twoTabs(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await omarsPhotoWaits({ other, cut });
  await page.bringToFront();
  await wake(page);
  await closed(page);
  await omarKeepsAll(other, cut);
});

test('Sign Out pressed in Cece’s old tab: she is signed out there, Omar isn’t', async ({ page }) => {
  const { other, cut } = await twoTabs(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await omarsPhotoWaits({ other, cut });
  await page.bringToFront();
  await logOut(page);
  await expect(page.locator('.sp-piece')).toHaveCount(0);
  await omarKeepsAll(other, cut);
});

test('Cece’s old tab closing leaves Omar’s recording on the device, and takes hers', async ({ page }) => {
  const { other } = await twoTabs(page);
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  // A part going, as the recorder keeps it: the student, the piece, the take (s/rec-safety.ts).
  await other.evaluate(
    keys => Promise.all(keys.map(k => window.AudioRecStore.put(k, 0, new Blob(['sound']), 'audio/mp4', 3000))),
    ['fvrec:' + CECE + ':piece:t1', 'fvrec:' + OMAR + ':piece:t2'],
  );
  await page.bringToFront();
  await wake(page);
  await closed(page);
  await expect.poll(() => other.evaluate(() => window.AudioRecStore.keys())).toEqual(['fvrec:' + OMAR + ':piece:t2']);
});

test('another class opened in Cece’s old tab never puts her sign-in back over Omar’s', async ({ page }) => {
  const { other } = await twoTabs(page);
  // Her second class, joined to her sign-in.
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Add Card' }).click();
  await page.getByLabel('Card Code').fill('K7M4-QX2P');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.locator('.sp-head-class')).toHaveText('Humanities 8Block A');
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await page.bringToFront();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.locator('.sp-class', { hasText: 'Science 8' }).click();
  await closed(page);
  expect(await holds(other)).toBe(OMAR);
  await other.goto('/s/');
  await expect(other.getByRole('heading', { name: 'Assignments' })).toBeAttached();
});

const HERS = /Science Fair|My note|Saved words|Cece/;
const settings = { takes_recording: true, takes_link: false, minutes: null, per: 'all', open: true };
const ANSWERS = {
  team: {
    ok: true,
    team: { state: 'none', members: [], can_start: true, needs_ok: false, max: null, by_teacher: false },
  },
  rec: { ok: true, assessment_id: WORK.fair, status: 'none', settings, me: 'cece', members: [], parts: [] },
  'rec-list': {
    ok: true,
    recordings: [
      {
        assessment_id: WORK.fair,
        settings,
        summary: { status: 'none', parts: 0, ms: 0, last_at: null, new_from_partner: 0 },
      },
    ],
  },
};
const answer = body => (ANSWERS[body.route] ? { status: 200, json: ANSWERS[body.route] } : null);

/* Each screen a student works on, opened from Check and Hand In. */
const SCREENS = {
  'Check and Hand In': async page => {
    await page.locator('#sp-send-note').fill('My note.');
    await addPhoto(page);
  },
  'Write in FullVision': async page => {
    await page.getByRole('button', { name: 'Write in FullVision' }).click();
    await page.getByRole('textbox', { name: 'Your writing' }).click();
    await page.keyboard.type('Saved words.');
  },
  'a group’s screen': async page => {
    await page.getByRole('button', { name: 'Join Group' }).click();
    await expect(page.locator('.sp-tm-foot, .sp-tm-text-btn').first()).toBeVisible();
  },
  'a recording': async page => {
    await page
      .getByRole('button', { name: /Record/ })
      .first()
      .click();
    await expect(page.locator('#sp-rec-title')).toBeVisible();
  },
};

for (const [name, work] of Object.entries(SCREENS))
  test(`Cece signs out in another tab: ${name} closes, and Omar never sees it there`, async ({ page }) => {
    const { other } = await twoTabs(page, { answer });
    await openWork(page);
    await work(page);
    await logOut(other);
    await closed(page);
    expect(await page.locator('body').innerText()).not.toMatch(HERS);
    // Omar signs in on that same tab, and opens the same work.
    await omarSignsIn(page);
    await openWork(page);
    await expect(page.locator('#sp-send-note')).toHaveValue('');
    await expect(page.locator('.sp-send-page')).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toMatch(/My note|Saved words|Cece/);
  });

/* The rest of what she writes from her page. */
const FORM = '00000091-0000-4000-8000-000000000000';
const about = { id: FORM, title: 'November Reflection', description: '', minutes: null, sent_at: null };
const question = { id: 'q1', kind: 'text', prompt: 'How did it go?', options: {}, core_ids: [] };
const HER_PAGE = {
  feedback: {
    ok: true,
    v: 1,
    reflect_on_feedback: true,
    show_my_learning: false,
    assessments: [],
    last_plan: null,
  },
  forms: {
    ok: true,
    v: 1,
    reports: [],
    questionnaires: [{ ...about, state: 'open', opens_on: null, closes_on: '2099-11-30' }],
  },
  form: {
    ok: true,
    context: {},
    parts: [{ id: 'p1', kind: 'core_reflection', title: 'November Reflection', questions: [question] }],
  },
};
const herPage = more => body => {
  const json = { ...HER_PAGE, ...more }[body.route];
  return json ? { status: 200, json } : null;
};
const FROM_HER_PAGE = {
  'Reflect on Feedback': async page => {
    await openLearning(page);
    await page.locator('.sp-ml-row[data-act="feedback"][data-piece="' + WORK.energy + '"]').click();
    await page.locator('[data-act="reflect-open"]').click();
    await page.locator('[data-act="reflect-sense"][data-value="yes"]').click();
    await page.locator('#sp-reflect-plan').fill('My plan.');
    return page.locator('#sp-reflect-plan');
  },
  'a questionnaire': async page => {
    await page.locator('[data-act="tab"][data-tab="questionnaires"]').locator('visible=true').click();
    await page.locator('[data-act="q-start"]').locator('visible=true').first().click();
    await page.locator('#q-q1').fill('My plan.');
    return page.locator('#q-q1');
  },
};
for (const [name, open] of Object.entries(FROM_HER_PAGE)) {
  test(`Cece signs out in another tab: ${name} closes`, async ({ page }) => {
    const { other } = await twoTabs(page, { answer: herPage() });
    const box = await open(page);
    await logOut(other);
    await closed(page);
    await expect(box).toHaveCount(0);
    expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain('My plan.');
  });
  test(`the server ends Cece’s sign-in: ${name} stays, and Back doesn’t show her page`, async ({ page }) => {
    const { fn, other } = await twoTabs(page, { answer: herPage() });
    const box = await open(page);
    fn.state.sessions = {};
    await other.goto('/s/');
    await closed(other);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(box).toHaveValue('My plan.');
    await page.locator('[data-act="reflect-back"], [data-act="back"]').locator('visible=true').click();
    await closed(page);
  });
}

test('a questionnaire submitted after the server ended the sign-in: her answers stay on screen', async ({ page }) => {
  const refused = { ok: false, error: 'signed_out' };
  await twoTabs(page, { answer: herPage({ answer: refused }) });
  const box = await FROM_HER_PAGE['a questionnaire'](page);
  await page.locator('[data-act="send"]').click();
  await expect(page.locator('.sp-foot .sp-msg')).toHaveText(SIGNED_OUT);
  await expect(box).toHaveValue('My plan.');
});

test('a tab asleep when the server ends the sign-in keeps her note, and closes once she has signed out', async ({
  page,
}) => {
  const { fn, other } = await twoTabs(page);
  await openWork(page);
  await page.locator('#sp-send-note').fill('My note.');
  await sleep(page);
  fn.state.sessions = {};
  await other.goto('/s/');
  await closed(other);
  await wake(page);
  await expect(page.locator('#sp-send-note')).toHaveValue('My note.');
  // Asleep again, while she signs in and out elsewhere.
  await sleep(page);
  await signIn(other);
  await logOut(other);
  await wake(page);
  await closed(page);
  await expect(page.locator('#sp-send-note')).toHaveCount(0);
});

test('Omar’s finished reminders stay finished when Cece’s old tab closes, and go with his own sign-out', async ({
  page,
}) => {
  const { other } = await twoTabs(page);
  const finished = () => other.evaluate(() => localStorage.getItem('fv-s-pins-done'));
  await sleep(page);
  await logOut(other);
  await omarSignsIn(other);
  await other.evaluate(() => localStorage.setItem('fv-s-pins-done', '{"b1":1}'));
  await wake(page);
  await closed(page);
  expect(await finished()).toBe('{"b1":1}');
  await logOut(other);
  expect(await finished()).toBeNull();
});

test('Cece’s last words go to the server before the tab closes, while it still knows her', async ({ page }) => {
  // Her Sign Out hasn't reached the server.
  const { other, posts } = await twoTabs(page, { lost: ['done'] });
  await openWork(page);
  await SCREENS['Write in FullVision'](page);
  const saved = () =>
    posts.filter(p => p.body.route === 'writing-save').map(p => JSON.stringify(p.body.body).replace(/\W+/g, ' '));
  await expect.poll(() => saved().join()).toContain('Saved words');
  await other.locator('.sp-head [data-act="settings-open"]').click();
  await other.locator('.sp-set [data-act="logout-ask"]').click();
  await other.waitForTimeout(450);
  await page.keyboard.type(' Last words.');
  await other.locator('.sp-logout [data-act="card-done"]').click();
  await closed(page);
  await expect.poll(() => saved().pop()).toContain('Saved words Last words');
});

test('Cece’s recording not sent yet stays on the device for her when the tab closes', async ({ page }) => {
  const { other } = await twoTabs(page);
  await openWork(page);
  // One piece the server hasn't had (s/take-sync-device.ts: the student, the take, the piece, its number).
  const key = 'take|' + [CECE, 't1', WORK.fair, '0'].map(encodeURIComponent).join('|');
  await other.evaluate(k => window.AudioRecStore.put(k, 0, new Blob(['sound']), 'audio/mp4', 3000), key);
  await logOut(other);
  await closed(page);
  await page.waitForTimeout(1000); // longer than the tab takes to tidy up
  // Another student's sign-in here would take it away (docs/decisions/2026-12-01-unsent-pieces-kept-24-hours.md).
  expect(await other.evaluate(() => window.AudioRecStore.keys())).toEqual([key]);
});

test('the server ends Cece’s sign-in, and another tab says so: her note and photo stay, till Omar signs in', async ({
  page,
}) => {
  const { fn, other } = await twoTabs(page);
  await openWork(page);
  await SCREENS['Check and Hand In'](page);
  fn.state.sessions = {};
  await other.goto('/s/');
  await closed(other);
  expect(await holds(other)).toBe('');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('#sp-send-note')).toHaveValue('My note.');
  await expect(page.locator('.sp-send-page')).toHaveCount(1);
  await omarSignsIn(other);
  await closed(page);
  await expect(page.locator('#sp-send-note')).toHaveCount(0);
});

test('Cece signs in again after the server ended her sign-in: her note and photo go in from the old tab', async ({
  page,
}) => {
  const { fn, other, posts } = await twoTabs(page);
  await openWork(page);
  await SCREENS['Check and Hand In'](page);
  fn.state.sessions = {};
  await other.goto('/s/');
  await closed(other);
  await signIn(other);
  await expect(page.locator('#sp-send-note')).toHaveValue('My note.');
  await page.getByRole('button', { name: 'Hand In', exact: true }).click();
  const start = () => posts.find(p => p.body.route === 'send-start')?.body;
  const now = await other.evaluate(key => JSON.parse(localStorage.getItem(key)).t, KEY);
  await expect.poll(start).toMatchObject({ enrollment_id: CECE, session: now });
  await expect.poll(() => [...fn.world.subs.values()].map(s => s.enrollment)).toEqual([CECE]);
});

test('Cece’s sign-in runs out of time with her writing: her words stay', async ({ page }) => {
  await page.clock.install();
  await serve(page, school({ lasts: 10 * 60 * 1000 }));
  await signIn(page);
  await openWork(page);
  await SCREENS['Write in FullVision'](page);
  await page.clock.fastForward(11 * 60 * 1000);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('textbox', { name: 'Your writing' })).toHaveText('Saved words.');
});

/* The server has ended her sign-in, and she works on: what isn't in yet stays in this tab, for her alone (G40). */
const typeCard = async (page, code, number, name) => {
  await page.locator('#sp-code').fill(code);
  await page.locator('#sp-code').press('Enter');
  await expect(page.getByRole('heading', { name: `Is this you, ${name}?` })).toBeVisible();
  await page.getByLabel('Student Number').fill(number);
  await page.getByRole('button', { name: 'Yes' }).click();
  await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
};
const token = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).t, KEY);
const handIn = page => page.getByRole('button', { name: 'Hand In', exact: true });
const back = page => page.getByRole('button', { name: 'Back', exact: true }).click();

/* Hand In pressed with a note and a photo, once the server has ended the sign-in. */
async function refusedWithWork(page) {
  const fn = school();
  const posts = await serve(page, fn);
  await signIn(page);
  await openWork(page);
  await SCREENS['Check and Hand In'](page);
  fn.state.sessions = {};
  await handIn(page).click();
  await expect(page.getByRole('alert')).toHaveText(SIGNED_OUT);
  return { fn, posts };
}
const hersIsThere = async page => {
  await expect(page.locator('#sp-send-note')).toHaveValue('My note.');
  await expect(page.locator('.sp-send-page')).toHaveCount(1);
  const seen = () => page.locator('.sp-send-page-img').evaluate(img => img.complete && img.naturalWidth > 0);
  await expect.poll(seen).toBe(true);
};

test('Hand In after the server ended the sign-in: the note and photo stay, and go in once she signs in there', async ({
  page,
}) => {
  const { fn, posts } = await refusedWithWork(page);
  await hersIsThere(page);
  expect(await holds(page)).toBe('');
  await back(page);
  await closed(page);
  expect(await page.locator('body').innerText()).not.toMatch(HERS);
  await typeCard(page, 'P3R8-WDK4', '0123456', 'Cece');
  await openWork(page);
  await hersIsThere(page);
  posts.length = 0;
  await handIn(page).click();
  const start = () => posts.find(p => p.body.route === 'send-start')?.body;
  await expect.poll(start).toMatchObject({ enrollment_id: CECE, note: 'My note.', session: await token(page) });
  await expect.poll(() => [...fn.world.subs.values()].map(s => s.enrollment)).toEqual([CECE]);
});

test('Omar signs in there instead: he sees none of it, none of it goes in as his, and it is gone after', async ({
  page,
}) => {
  const { fn, posts } = await refusedWithWork(page);
  await back(page);
  posts.length = 0;
  await typeCard(page, 'ABCD-EFGH', '7654321', 'Omar');
  await openWork(page);
  await expect(page.locator('#sp-send-note')).toHaveValue('');
  await expect(page.locator('.sp-send-page')).toHaveCount(0);
  await addPhoto(page);
  await handIn(page).click();
  const start = () => posts.find(p => p.body.route === 'send-start')?.body;
  await expect.poll(start).toMatchObject({ enrollment_id: OMAR, note: null });
  expect(start().pages).toHaveLength(1);
  expect([...fn.world.subs.values()].map(s => s.enrollment)).toEqual([OMAR]);
  // No storage here, so his photo stays on the device.
  await expect(page.getByRole('heading', { name: 'Page 1 Not Handed In' })).toBeVisible();
  await back(page);
  await logOut(page);
  await page.getByRole('button', { name: 'Scan Card' }).click();
  await typeCard(page, 'P3R8-WDK4', '0123456', 'Cece');
  await openWork(page);
  await expect(page.locator('#sp-send-note')).toHaveValue('');
});

/* Her words, typed on after the server ended the sign-in. Its answers to a save, by who is still signed in. */
async function refusedWithWords(page, later = () => null) {
  const state = {};
  const refuse = body => {
    if (body.route !== 'writing-save') return null;
    if (!Object.keys(state.fn.state.sessions).length) return { status: 200, json: { ok: false, error: 'signed_out' } };
    return later(body);
  };
  const two = await twoTabs(page, { answer: refuse });
  state.fn = two.fn;
  await openWork(page);
  await SCREENS['Write in FullVision'](page);
  const saves = () => two.posts.filter(p => p.body.route === 'writing-save');
  const words = p => p && JSON.stringify(p.body.body).replace(/\W+/g, ' ');
  await expect.poll(() => words(saves().pop())).toContain('Saved words');
  two.fn.state.sessions = {};
  await page.keyboard.type(' Last words.');
  await expect(page.locator('.sp-wr-msg')).toHaveText(SIGNED_OUT);
  await expect(page.getByRole('textbox', { name: 'Your writing' })).toHaveText('Saved words. Last words.');
  const savedUnder = t => () => saves().some(p => p.body.session === t && /Saved words Last words/.test(words(p)));
  return { ...two, savedUnder };
}

test('her words stay in the editor, and are saved once she signs in on another tab', async ({ page }) => {
  const { other, savedUnder } = await refusedWithWords(page);
  await signIn(other);
  await expect.poll(savedUnder(await token(other))).toBe(true);
  await expect(page.locator('.sp-wr-status')).toHaveText('Saved');
});

test('her words wait for her in that tab: saved once she signs in there, and ready to hand in', async ({ page }) => {
  const { savedUnder } = await refusedWithWords(page);
  await back(page);
  await expect(page.locator('.sp-wr-card')).toContainText('Last words.');
  await back(page);
  await closed(page);
  await typeCard(page, 'P3R8-WDK4', '0123456', 'Cece');
  await expect.poll(savedUnder(await token(page))).toBe(true);
  await openWork(page);
  await expect(page.locator('.sp-wr-card')).toContainText('Last words.');
  await expect(handIn(page)).toBeEnabled();
});

test('her words, and others saved since on another device: she is asked which to keep', async ({ page }) => {
  const theirs = { v: 1, blocks: [{ t: 'p', c: [{ x: 'From my phone.' }] }] };
  let again = false;
  await refusedWithWords(page, () =>
    again ? { status: 200, json: { ok: false, error: 'changed', draft: { body: theirs, rev: 9 } } } : null,
  );
  again = true;
  await back(page);
  await back(page);
  await typeCard(page, 'P3R8-WDK4', '0123456', 'Cece');
  await openWork(page);
  await page.getByRole('button', { name: 'Edit Your Writing' }).click();
  await expect(page.getByRole('button', { name: 'Keep This Version' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Your writing' })).toContainText('Last words.');
});
