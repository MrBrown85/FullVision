import { test, expect } from '@playwright/test';
import { CECE, OMAR, WORK, sampleCard, samplePage } from '../tests/helpers/fake-student-submit.js';
import { builtFile } from '../scripts/e2e-build.mjs';
import {
  ENDED,
  TODAY,
  KEY,
  PHONE,
  CHROMEBOOK,
  CORS,
  SIGNED_OUT,
  serve,
  routes,
  school,
  row,
  stored,
  fits,
  named,
  shot,
  contrast,
  signIn,
  openLearning,
  logOut,
} from './student-card-fake.js';

/* A real student card on the student page, /s/#CODE (docs/plans/
   student-page-build-plan.md, S0-W1), against the built site with the live
   site's CSP. The student-submit function is not deployed with the card's
   routes and nothing here calls it: every request to it is answered in the
   test by the function's own handler and routes with a stand-in database
   (tests/helpers/fake-student-submit.js), so the page's requests pass the
   handler's checks and its replies have been through the allow-list.

   The shared pieces are in e2e/student-card-fake.js; the session's rules
   (no end until Log Out, what counts as opened, races) are in
   e2e/student-card-session.spec.js. */

for (const size of [
  { name: 'a phone', use: PHONE },
  { name: 'a Chromebook', use: CHROMEBOOK },
]) {
  test.describe('a real card on ' + size.name, () => {
    test.use(size.use);

    test('the card, Is This You?, Assignments and My Learning, the page again, and Sign Out', async ({ page }) => {
      const fn = school();
      const posts = await serve(page, fn);
      const errors = [];
      page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
      page.on('pageerror', err => errors.push(String(err)));

      // The scanned card.
      await page.goto('/s/#P3R8-WDK4');
      await expect(page.getByRole('heading', { name: 'Is this you, Cece?' })).toBeVisible();
      await expect(page.locator('.sp-head-title')).toHaveText('Science 8 · Block B');
      await expect(page).toHaveTitle(/Student Page/);
      // The code has left the address.
      await expect(page).toHaveURL(/\/s\/$/);
      expect(routes(posts)).toEqual(['card']);
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, size.name === 'a phone' ? '01-is-this-you' : 'chromebook-01-is-this-you');

      // A wrong answer, then the right one.
      await page.getByLabel('Student Number').fill('999');
      await page.getByRole('button', { name: 'Yes' }).click();
      await expect(page.getByRole('alert')).toHaveText(
        'The information does not match. Check your birthday or student number. 4 tries left.',
      );
      await named(page);
      if (size.name === 'a phone') await shot(page, '02-wrong-answer');
      await page.getByLabel('Student Number').fill('');
      await page.getByLabel('Month').selectOption('5');
      await page.getByLabel('Day').selectOption('15');
      await page.getByLabel('Year').selectOption('2012');
      await page.getByRole('button', { name: 'Yes' }).click();

      // Assignments: what is still to hand in, with no result.
      await expect(page.getByRole('heading', { name: 'Assignments' })).toBeFocused();
      await expect(page.locator('.sp-segment')).toHaveText(['To Do 2', 'Coming Up 1']);
      await expect(page.locator('.sp-deck .sp-piece-title')).toHaveText([
        'Immune System Quick Check',
        'Disease Research Poster',
      ]);
      await expect(page.locator('.sp-deck .sp-level')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Settings' })).toBeVisible();
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, size.name === 'a phone' ? '03-assignments' : 'chromebook-03-assignments');
      // Nothing that came back is on screen yet, so nothing is told.
      await expect
        .poll(() => routes(posts))
        .toEqual(['card', 'verify', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);

      // My Learning: returned results only.
      await openLearning(page);
      await expect(row(page, 'Energy Transfer Investigation').locator('.sp-level')).toHaveText('Extending');
      await expect(row(page, 'Energy Transfer Investigation').locator('.sp-row-sub')).toHaveText(/^Returned \S+ \d+$/);
      await expect(row(page, 'Cell Microscope Lab').locator('.sp-level')).toHaveText('Proficient −');
      await expect(row(page, 'Cell Structure Quiz').locator('.sp-level')).toHaveText('8 / 10');
      await expect(row(page, 'Lab Safety Contract').locator('.sp-level')).toHaveText('Complete');
      await expect(row(page, 'Lab Safety Contract').locator('.sp-row-sub')).toHaveText(
        /^Updated \S+ \d+ · was Incomplete$/,
      );
      await expect(row(page, 'Immune System Quick Check').locator('.sp-row-sub')).toHaveText(/^Due \S+ \d+$/);
      await expect(row(page, 'Immune System Quick Check').locator('.sp-level')).toHaveText('Missing');
      await expect(row(page, 'Disease Research Poster')).toHaveCount(0);
      await expect(row(page, 'Ecosystem Connections Essay').locator('.sp-level')).toHaveText('Developing');
      // Not opened yet: each returned row has the blue dot.
      await expect(page.locator('.sp-ml-work .sp-ml-new-on')).toHaveCount(6);
      expect(await page.locator('#app').innerHTML()).not.toMatch(/draft|Demo Mode/i);
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, size.name === 'a phone' ? '03-my-learning' : 'chromebook-03-my-learning');

      // The rows on screen are told to the server as opened.
      await expect
        .poll(() => routes(posts))
        .toEqual(['card', 'verify', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms', 'seen']);
      expect(posts[2].body).toEqual({
        route: 'verify',
        code: 'P3R8WDK4',
        birthday: '2012-05-15',
        student_number: null,
        password: null,
      });
      // Pinned to Canada, with no key and no cookie, and nothing but that in the address.
      for (const p of posts) {
        expect(p.url).toBe('https://e2e-test.supabase.co/functions/v1/student-submit?forceFunctionRegion=ca-central-1');
        expect(p.headers.authorization).toBeUndefined();
        expect(p.headers.apikey).toBeUndefined();
        expect(p.headers.cookie).toBeUndefined();
        expect(p.headers.referer).toBeUndefined();
      }
      // The handler took every one of them, `bulletins` and `quiz-list` (asked with `page`) included.
      expect(fn.logs.map(l => l.outcome)).toEqual([
        'ok',
        'wrong_identity',
        'ok',
        'ok',
        'ok',
        'ok',
        'ok',
        'ok',
        'ok',
        'ok',
      ]);

      // On the device: the session's token, its end (none: until Log Out) and the class it opens. Nothing else.
      const kept = await stored(page);
      expect(Object.keys(kept.local)).toEqual([KEY]);
      expect(Object.keys(JSON.parse(kept.local[KEY])).sort()).toEqual(['e', 't', 'x']);
      expect(JSON.parse(kept.local[KEY]).x).toBe('');
      expect(JSON.parse(kept.local[KEY]).e).toBe(CECE);
      expect(kept.tab).toEqual({});
      expect(JSON.stringify(kept)).not.toMatch(/Cece|Science|P3R|0123456|2012-05|Extending/);
      expect(await page.context().cookies()).toEqual([]);

      // The student reads down the list: every returned piece has been on screen.
      await page.locator('.sp-ml-work .sp-ml-row').last().scrollIntoViewIfNeeded();
      await expect
        .poll(() => posts.filter(p => p.body.route === 'seen').flatMap(p => p.body.assessment_ids).length)
        .toBe(6);

      // The page opened again: the student's page, with no card and no check.
      posts.length = 0;
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
      await openLearning(page);
      await expect(row(page, 'Cell Structure Quiz').locator('.sp-level')).toHaveText('8 / 10');
      // Opened last time: no longer marked, and nothing more to tell the server.
      await expect(row(page, 'Lab Safety Contract').locator('.sp-row-sub')).toHaveText(/^Returned \S+ \d+$/);
      await expect(page.locator('.sp-ml-work .sp-ml-new-on')).toHaveCount(0);
      await expect.poll(() => routes(posts)).toEqual(['page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);

      // Sign Out, and Sign Out on the sheet that asks first.
      await logOut(page);
      // After Done (the artboard's board): nothing of the student, and Scan a Card.
      await expect(page.getByRole('heading', { name: 'Signed Out' })).toBeFocused();
      await expect(
        page.getByText(
          size.name === 'a phone'
            ? 'This phone no longer holds your card.'
            : 'This computer no longer holds your card.',
        ),
      ).toBeVisible();
      expect(await page.locator('body').innerText()).not.toMatch(/Cece|Science 8|Assignments|Extending|Quiz/);
      expect((await stored(page)).local).toEqual({});
      await expect
        .poll(() => routes(posts))
        .toEqual(['page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms', 'done']);
      // Logged when it arrives; the session goes when the fake server answers.
      await expect.poll(() => fn.state.sessions).toEqual({});
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, size.name === 'a phone' ? '04-after-done' : 'chromebook-04-after-done');
      await page.getByRole('button', { name: 'Scan Card' }).click();
      await expect(page.getByLabel('Card Code')).toBeVisible();
      await expect(page.getByLabel('Card Code')).toHaveValue('');
      await expect(page.locator('.sp-msg')).toHaveCount(0);

      // The page again after Done is the page of a device nobody has used.
      posts.length = 0;
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Answer Your Teacher’s Questions' })).toBeVisible();
      expect(routes(posts)).toEqual([]);
      expect(await page.locator('body').innerText()).not.toMatch(/Cece|Science 8/);

      expect(posts.elsewhere).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test.describe('a real card: the keyboard alone', () => {
  test.use(CHROMEBOOK);

  test('the code, the check, the list and Sign Out, without a mouse', async ({ page, browserName }) => {
    // WebKit on a Mac does not stop on buttons with Tab (Safari's own setting, off by default).
    test.skip(browserName === 'webkit', 'Tab skips buttons in WebKit by default');
    const fn = school();
    await serve(page, fn);
    await page.goto('/s/');
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Type the code on your card')).toBeFocused();
    await page.keyboard.type('p3r8-wdk4');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Is this you, Cece?' })).toBeVisible();
    // The first field has the focus; then Day, Year and the student number.
    await expect(page.getByLabel('Month')).toBeFocused();
    for (const label of ['Day', 'Year', 'Student Number']) {
      await page.keyboard.press('Tab');
      await expect(page.getByLabel(label)).toBeFocused();
    }
    // A wrong answer: the focus stays in the box, and the message is the box's own.
    await page.keyboard.type('999');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alert')).toContainText('4 tries left.');
    await expect(page.getByLabel('Student Number')).toBeFocused();
    await expect(page.getByLabel('Student Number')).toHaveAccessibleDescription(/The information does not match\./);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('0123456');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeFocused();
    // Back up the header: the gear (Settings) is its last button, and Sign Out is Settings' last.
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.sp-set [data-act="logout-ask"]')).toBeFocused();
    await page.keyboard.press('Enter');
    // Sign Out? asks first, with the focus on its question; Sign Out, then Cancel under it.
    await expect(page.getByRole('heading', { name: 'Sign Out?' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.sp-logout [data-act="card-done"]')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('.sp-logout [data-act="logout-cancel"]')).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator('.sp-logout [data-act="card-done"]')).toBeFocused();
    // It takes a press once it has been up a moment (a double tap is not a yes).
    await page.waitForTimeout(450);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Signed Out' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Scan Card' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Card Code')).toBeFocused();
    expect((await stored(page)).local).toEqual({});
  });
});

/* Issue 1935: some answers land once the page is up, and each draws the page again. One that landed while a sheet
   was open took the focus off the sheet's heading, or off Sign Out?'s Cancel, so a keyboard user on a slow
   Chromebook was left on nothing. Every one of them is held here until the sheet is open. */
const LATE = ['quiz-list', 'quiz-result', 'rec-list', 'work', 'forms', 'feedback', 'group-work'];

// Signed in, on Assignments, with the late answers held; what it returns lets them go and waits until all are drawn.
async function signedInWithLateAnswers(page) {
  const fn = school({}, { sendWork: { [WORK.poster]: { students_send: 'photos', open: true } } });
  fn.state.quizList = { ok: true, quizzes: [{ assessment_id: WORK.quiz, can_answer: false, closed: true }] };
  fn.state.feedback = {
    ok: true,
    v: 1,
    assessments: [{ id: WORK.lab, revision: { state: 'open', what_to_fix: 'Label it.' } }],
  };
  fn.state.groupWork = {
    ok: true,
    assessments: [{ id: WORK.poster, members: 3, sent: false, pages: 0, you_sent: false }],
  };
  let release;
  const held = new Promise(r => (release = r));
  await serve(page, fn, {
    answer: async body => {
      if (LATE.includes(body.route)) await held;
      return body.route === 'quiz-result' ? { status: 200, json: { ok: true, returned: true, shows: 'grade' } } : null;
    },
  });
  await page.goto('/s/#P3R8-WDK4');
  await page.getByLabel('Student Number').fill('0123456');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Assignments' })).toBeFocused();
  return async () => {
    const answered = LATE.map(route => page.waitForResponse(r => r.request().postDataJSON()?.route === route));
    release();
    await Promise.all(answered);
    // The last of them to be asked for, on its card under the sheet.
    await expect(page.locator('.sp-group-line').first()).toBeAttached();
  };
}

test.describe('a real card: a late answer and an open sheet', () => {
  test.use(CHROMEBOOK);

  test('the focus stays on Settings when the late answers arrive', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Tab skips buttons in WebKit by default');
    const land = await signedInWithLateAnswers(page);
    await page.keyboard.press('Shift+Tab');
    await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused();
    await land();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused();
  });

  // Sign Out?'s backdrop has its Cancel's data-act and comes first in the page: the redraw used to put the focus there.
  test('the focus stays on Sign Out?’s Cancel when the late answers arrive', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'Tab skips buttons in WebKit by default');
    const land = await signedInWithLateAnswers(page);
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Sign Out?' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const cancel = page.locator('.sp-logout [data-act="logout-cancel"]');
    await expect(cancel).toBeFocused();
    await land();
    await expect(cancel).toBeFocused();
  });

  // Bulletins are not drawn under a sheet. They are asked for again every 30 seconds while their tab is showing.
  test('the focus stays on Bulletins’ title when a new one is posted', async ({ page }) => {
    const post = (n, body) => ({
      id: `b0000000-0000-4000-8000-00000000000${n}`,
      kind: 'announcement',
      body,
      posted_at: new Date().toISOString(),
      files: [],
    });
    const fn = school();
    fn.state.bulletins = { ok: true, bulletins: [post(1, 'Bring a ruler.')], new: [] };
    await serve(page, fn);
    await page.clock.install();
    await page.goto('/s/#P3R8-WDK4');
    await page.getByLabel('Student Number').fill('0123456');
    await page.keyboard.press('Enter');
    const title = page.locator('.sp-page-title');
    await expect(page.getByText('Bring a ruler.')).toBeVisible();
    await expect(title).toBeFocused();
    fn.state.bulletins.bulletins.push(post(2, 'Quiz on Friday.'));
    await page.clock.runFor(30000);
    await expect(page.getByText('Quiz on Friday.')).toBeAttached();
    await expect(title).toBeFocused();
  });
});

test.describe('a real card: what stops it, and what each one says', () => {
  test.use(PHONE);

  const WHY = [
    ['closed', { closed: true }, 'The student page is turned off for this class. Ask your teacher.'],
    [
      'card_locked',
      { locked: true },
      'This card is locked after too many incorrect attempts. Ask your teacher to unlock it.',
    ],
    ['card_expired', { expired: true }, 'This card has expired. Ask your teacher for a new card.'],
    [
      'reprint',
      { birthday: null, number: null, password: null },
      'This card needs to be printed again. Ask your teacher for a new card.',
    ],
  ];
  // The four answers on one page: each is a fresh card address and a fresh stand-in function.
  test('a card the school answers closed, locked, expired or needing a reprint says why', async ({ page }) => {
    for (const [error, card, line] of WHY) {
      await page.goto('about:blank');
      const fn = school(card);
      const posts = await serve(page, fn);
      await page.goto('/s/#P3R8-WDK4');
      await expect(page.getByRole('alert'), error).toHaveText(line);
      await expect(page).toHaveURL(/\/s\/$/);
      await expect(page.getByLabel('Student Number')).toHaveCount(0);
      expect(routes(posts), error).toEqual(['card']);
      expect(
        fn.logs.map(l => l.outcome),
        error,
      ).toEqual([error]);
      await fits(page);
      await named(page);
      await contrast(page);
      await shot(page, '10-' + error.replace('_', '-'));
      await page.getByRole('button', { name: 'Use Different Code' }).tap();
      await expect(page.getByLabel('Card Code')).toBeVisible();
    }
  });

  test('the card’s password, a wrong one, and the lock after five', async ({ page }) => {
    const fn = school({ birthday: null, number: null, password: '4821' });
    await serve(page, fn);
    await page.goto('/s/#P3R8-WDK4');
    await expect(page.getByText('To confirm your identity, type the password printed on your card.')).toBeVisible();
    await named(page);
    await shot(page, '05-card-password');
    for (let left = 4; left >= 1; left--) {
      await page.getByLabel('Password').fill('0000');
      await page.getByRole('button', { name: 'Yes' }).tap();
      await expect(page.getByRole('alert')).toContainText(left === 1 ? '1 try left.' : left + ' tries left.');
    }
    await expect(page.getByRole('alert')).toHaveText(
      'This password does not match. Check the password on your card. 1 try left. Another incorrect attempt locks this card, and your teacher must unlock it.',
    );
    await fits(page);
    await shot(page, '06-one-try-left');
    await page.getByLabel('Password').fill('0000');
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('alert')).toHaveText(
      'This card is locked after too many incorrect attempts. Ask your teacher to unlock it.',
    );
    await expect(page.getByLabel('Password')).toHaveCount(0);
    expect((await stored(page)).local).toEqual({});
  });

  test('No: Give This Card Back', async ({ page }) => {
    const fn = school();
    const posts = await serve(page, fn);
    await page.goto('/s/#P3R8-WDK4');
    await page.getByRole('button', { name: 'No' }).tap();
    await expect(page.getByRole('heading', { name: 'Give This Card Back' })).toBeVisible();
    await named(page);
    await shot(page, '07-give-this-card-back');
    await page.getByRole('button', { name: 'Use Different Code' }).tap();
    await expect(page.getByLabel('Card Code')).toHaveValue('');
    expect(await page.locator('body').innerText()).not.toContain('Cece');
    expect(routes(posts)).toEqual(['card']);
  });

  test('a code that opens nothing, typed on the start screen and on the card’s', async ({ page }) => {
    const fn = school();
    const posts = await serve(page, fn);
    // On the start screen.
    await page.goto('/s/');
    await page.getByLabel('Type the code on your card').fill('ABC-234');
    await page.getByRole('button', { name: 'Open' }).tap();
    await expect(page.getByRole('alert')).toContainText(
      'This code was not recognized. Check the letters and numbers on your card.',
    );
    expect(posts.map(p => p.body)).toEqual([{ route: 'card', code: 'ABC234' }]);
    // On the card's screen (after Sign Out): the card's words.
    await signIn(page);
    await logOut(page);
    await page.getByRole('button', { name: 'Scan Card' }).tap();
    await page.getByLabel('Card Code').fill('ABC-234');
    await page.getByRole('button', { name: 'Continue' }).tap();
    await expect(page.getByRole('alert')).toHaveText(
      'This code was not recognized. Check the letters and numbers on your card.',
    );
    await expect(page.getByLabel('Card Code')).toHaveValue('ABC-234');
    await named(page);
    await shot(page, '08-code-did-not-work');
  });

  test('too many wrong codes from this address', async ({ page }) => {
    const fn = school();
    fn.state.addressLocked = true;
    const posts = await serve(page, fn);
    await page.goto('/s/#P3R8-WDK4');
    await expect(page.getByRole('alert')).toHaveText('Too many attempts. Wait 15 minutes and try again.');
    expect(routes(posts)).toEqual(['card']);
    await shot(page, '10-too-many-tries');
  });

  test('no internet at the check, then at the page: each says so and can be tried again', async ({ page }) => {
    const fn = school();
    let offline = 'verify';
    await serve(page, fn, { fail: body => body.route === offline });
    await page.goto('/s/#P3R8-WDK4');
    await page.getByLabel('Student Number').fill('0123456');
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('alert')).toHaveText(
      'FullVision could not be reached. Check the internet connection and try again.',
    );
    await expect(page.getByLabel('Student Number')).toHaveValue('0123456');
    await shot(page, '11-check-not-reached');
    offline = 'page';
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('button', { name: 'Try Again' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText(
      'FullVision could not be reached. Check the internet connection and try again.',
    );
    await fits(page);
    await named(page);
    await contrast(page);
    await shot(page, '12-page-not-reached');
    offline = '';
    await page.getByRole('button', { name: 'Try Again' }).tap();
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await expect(page.locator('.sp-segment')).toHaveText(['To Do 2', 'Coming Up 1']);
  });

  const GONE = [
    ['card_stopped', { stopped: true }, 'This card has been replaced. Ask your teacher for your new card.'],
    ['card_expired', { expired: true }, 'This card has expired. Ask your teacher for a new card.'],
    ['closed', { closed: true }, 'The student page is turned off for this class. Ask your teacher.'],
    ['not_found', { withdrawn: true }, 'Your page for this class is no longer available. Ask your teacher.'],
  ];
  test('the page answered stopped, expired, closed or not found says why and signs the device out', async ({
    page,
  }) => {
    for (const [error, change, line] of GONE) {
      await page.goto('about:blank');
      const fn = school();
      const posts = await serve(page, fn);
      await signIn(page);
      // The signed-in page asks for its questionnaires once it's up: let that
      // land before the log is cleared, or it counts against the reload.
      await expect.poll(() => routes(posts), error).toContain('forms');
      Object.assign(fn.state.cards.P3R8WDK4, change);
      posts.length = 0;
      await page.reload();
      await expect(page.getByRole('alert'), error).toHaveText(line);
      await expect(page.locator('.sp-ml-row, .sp-piece')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Try Again' })).toHaveCount(0);
      await expect.poll(() => routes(posts), error).toEqual(['page', 'bulletins', 'quiz-list', 'done']);
      expect((await stored(page)).local, error).toEqual(ENDED);
      await named(page);
      await shot(page, '13-page-' + error.replace('_', '-'));
    }
  });

  test('when student-grades.ts can’t be fetched the real list opens without results, and tells the server nothing yet', async ({
    page,
  }) => {
    // A browser may keep a module's failed fetch for its address, so Try Again asks for student-grades.ts?retry=1 (s/app.ts).
    // On the Vite build student-grades.ts is a chunk, which runs only through the import() the build wrote: the same address.
    const grades = builtFile('/shared/student-grades.ts');
    const again = grades === '/shared/student-grades.ts' ? '?retry=1' : '';
    const fn = school();
    const posts = await serve(page, fn);
    const asked = [];
    page.on('request', req => new URL(req.url()).pathname === grades && asked.push(new URL(req.url()).search));
    await page.route('**' + grades, route => route.abort());
    await page.goto('/s/#P3R8-WDK4');
    await page.getByLabel('Student Number').fill('0123456');
    await page.getByRole('button', { name: 'Yes' }).tap();
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await openLearning(page);
    // My Learning, where the results would be, says they didn't load: only Missing has a chip.
    await expect(page.getByRole('status')).toHaveText(
      'The results did not load. Check the internet connection and try again.',
    );
    await expect(page.locator('.sp-ml-work .sp-ml-row')).toHaveCount(7);
    await expect(page.locator('.sp-ml-work .sp-level')).toHaveText(['Missing']);
    await expect(page.locator('.sp-ml-work [data-unseen]')).toHaveCount(0);
    await expect
      .poll(() => routes(posts))
      .toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms']);
    await shot(page, '14-results-did-not-load');
    await page.unroute('**' + grades);
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every(q => q === '')).toBe(true);
    const before = asked.length;
    await page.getByRole('button', { name: 'Try Again' }).tap();
    await expect(row(page, 'Cell Structure Quiz').locator('.sp-level')).toHaveText('8 / 10');
    expect(asked.length).toBeGreaterThan(before);
    expect(asked[asked.length - 1]).toBe(again);
    await expect
      .poll(() => routes(posts))
      .toEqual(['card', 'verify', 'page', 'bulletins', 'quiz-list', 'rec-list', 'work', 'forms', 'seen']);
  });
});

test.describe('a real card: a class graded by letter, and by both', () => {
  test.use(PHONE);

  for (const [system, four, quiz] of [
    ['letter', '100%', '8 / 10'],
    ['both', 'Extending · 100%', '8 / 10'],
  ]) {
    test(`a ${system} class reads as its teacher’s gradebook does`, async ({ page }) => {
      const fn = school({ page: samplePage(TODAY, system) });
      await serve(page, fn);
      await signIn(page);
      await openLearning(page);
      await expect(row(page, 'Energy Transfer Investigation').locator('.sp-level')).toHaveText(four);
      await expect(row(page, 'Cell Structure Quiz').locator('.sp-level')).toHaveText(quiz);
      // Missing counts as 0 in a class with a course %.
      await expect(row(page, 'Immune System Quick Check').locator('.sp-row-sub')).toHaveText(
        /^Due \S+ \d+ · Counts as 0 Until Handed In$/,
      );
      await fits(page);
      await shot(page, '03-my-learning-' + system);
    });
  }
});

test.describe('a real card: a shared Chromebook', () => {
  /* No service worker. Several tests here leave the student page for
     /login.html, which registers /sw.js for the whole site; a student page
     opened after that is controlled by it, and in WebKit Playwright's routes
     do not see a controlled page's requests. The student-submit calls then
     went to the real (unreachable) host: the second tab of "a page left
     open…" showed Couldn't Reach FullVision, and a check that the page asked
     nothing could pass without seeing what it asked. The student page
     registers no worker of its own, and the worker leaves supabase.co
     requests to the browser, so nothing the student sees is lost. */
  test.use({ ...CHROMEBOOK, serviceWorkers: 'block' });

  const omar = () =>
    sampleCard(TODAY, {
      code: 'K7M4QX2P',
      enrollment: OMAR,
      first: 'Omar',
      birthday: null,
      number: '7654321',
      page: { ...samplePage(TODAY), student: { enrollment_id: OMAR, first_name: 'Omar' }, assessments: [] },
    });

  test('the next student’s card signs the last student out before it asks anything', async ({ page }) => {
    const fn = school();
    fn.state.cards.K7M4QX2P = omar();
    const posts = await serve(page, fn);
    await signIn(page);
    const cece = JSON.parse((await stored(page)).local[KEY]).t;

    // Omar types his card's code into the same browser, in a new tab.
    const tab = await page.context().newPage();
    const tabPosts = await serve(tab, fn);
    await tab.goto('/s/#K7M4-QX2P');
    await expect(tab.getByRole('heading', { name: 'Is this you, Omar?' })).toBeVisible();
    await expect
      .poll(() => tabPosts.map(p => p.body))
      .toEqual([
        { route: 'card', code: 'K7M4QX2P' },
        { route: 'done', session: cece },
      ]);
    expect((await stored(tab)).local).toEqual({});
    expect(fn.state.sessions).toEqual({});
    // Cece's tab, still open behind it, is taken down when it is looked at again.
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.locator('.sp-ml-row, .sp-piece')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText(SIGNED_OUT);
    expect(await page.locator('body').innerText()).not.toMatch(/Cece|Science 8/);

    await tab.bringToFront();
    await tab.getByLabel('Student Number').fill('7654321');
    await tab.getByRole('button', { name: 'Yes' }).click();
    await expect(tab.getByText('Nothing Due')).toBeVisible();
    await expect(tab.locator('.sp-segment')).toHaveText(['To Do 0', 'Coming Up 0']);
    expect(await tab.locator('body').innerText()).not.toContain('Cece');
    const now = JSON.parse((await stored(tab)).local[KEY]);
    expect(now.e).toBe(OMAR);
    expect(now.t).not.toBe(cece);
    expect(posts.elsewhere.concat(tabPosts.elsewhere)).toEqual([]);
    await shot(tab, 'chromebook-05-all-caught-up');
  });

  test('the next card opened in the same tab signs the last student out too', async ({ page }) => {
    const fn = school();
    fn.state.cards.K7M4QX2P = omar();
    const posts = await serve(page, fn);
    await signIn(page);
    const cece = JSON.parse((await stored(page)).local[KEY]).t;
    posts.length = 0;
    // The address changes under the open page, as a scanned link does in a tab that is already there.
    await page.evaluate(() => (location.hash = '#K7M4-QX2P'));
    await expect(page.getByRole('heading', { name: 'Is this you, Omar?' })).toBeVisible();
    await expect(page.locator('.sp-ml-row, .sp-piece')).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toMatch(/Cece|Extending/);
    await expect
      .poll(() => posts.map(p => p.body))
      .toEqual([
        { route: 'card', code: 'K7M4QX2P' },
        { route: 'done', session: cece },
      ]);
    await expect(page).toHaveURL(/\/s\/$/);
    expect((await stored(page)).local).toEqual({});
  });

  test('after Sign Out, Back and Forward bring back nothing of the last student', async ({ page }) => {
    const fn = school();
    const posts = await serve(page, fn);
    await page.goto('/login.html');
    await signIn(page);
    await logOut(page);
    await expect(page.getByRole('heading', { name: 'Signed Out' })).toBeVisible();
    posts.length = 0;
    await page.goBack();
    await page.goForward();
    await expect(page.locator('#app')).toBeVisible();
    await expect(page.locator('.sp-ml-row, .sp-piece')).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toMatch(/Cece|Science 8|Extending/);
    expect(await page.url()).not.toMatch(/P3R/i);
    expect(routes(posts)).not.toContain('page');
    expect((await stored(page)).local).toEqual({});
  });

  test('a page left open is taken down when Sign Out is pressed in another tab, and when Back returns to it', async ({
    page,
  }) => {
    const fn = school();
    await serve(page, fn);
    await signIn(page);
    // The student goes somewhere else in this tab without logging out…
    await page.goto('/login.html');
    // …and logs out in another.
    const tab = await page.context().newPage();
    await serve(tab, fn);
    await tab.goto('/s/');
    await expect(tab.getByRole('heading', { name: 'Assignments' })).toBeAttached();
    await openLearning(tab);
    await logOut(tab);
    await expect(tab.getByRole('heading', { name: 'Signed Out' })).toBeVisible();
    await tab.close();
    // Back in the first tab: whatever the browser kept of the page, the list is not shown.
    await page.goBack();
    await expect(page.locator('#app')).toBeVisible();
    await expect(page.locator('.sp-ml-row, .sp-piece')).toHaveCount(0);
    expect(await page.locator('body').innerText()).not.toMatch(/Cece|Extending|Cell Structure Quiz/);
  });

  test('at an end a server gave (before Dec 7) an open page is taken down, and the device then says the student is signed out', async ({
    page,
  }) => {
    // A session three seconds long stands in for one a server from before 2026120701 ended at midnight.
    const fn = school(null, { lasts: 3000 });
    const posts = await serve(page, fn);
    await signIn(page);
    await openLearning(page);
    await expect(row(page, 'Cell Structure Quiz')).toBeVisible();
    await page.waitForTimeout(3200);
    // The page checks every few seconds, and whenever it is looked at again.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.locator('.sp-ml-row, .sp-piece')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveText(SIGNED_OUT);
    expect((await stored(page)).local).toEqual(ENDED);
    expect(await page.locator('body').innerText()).not.toMatch(/Cece|Science 8/);
    await named(page);
    await contrast(page);
    await shot(page, 'chromebook-06-signed-out');
    posts.length = 0;
    await page.reload();
    expect(routes(posts)).toEqual([]);
    await expect(page.locator('.sp-ml-row, .sp-piece')).toHaveCount(0);
  });

  test('a device that kept a token past an end a server gave opens nothing and asks nothing', async ({ page }) => {
    const fn = school();
    const posts = await serve(page, fn);
    await page.goto('/login.html');
    await page.evaluate(
      ([key, enrollment]) =>
        localStorage.setItem(key, JSON.stringify({ t: 'a'.repeat(64), x: '2026-01-01T08:00:00+00:00', e: enrollment })),
      [KEY, CECE],
    );
    await page.goto('/s/');
    await expect(page.getByRole('status')).toHaveText(SIGNED_OUT);
    await expect(page.getByLabel('Card Code')).toBeVisible();
    expect(routes(posts)).toEqual([]);
    expect((await stored(page)).local[KEY]).toBeUndefined();
  });
});
