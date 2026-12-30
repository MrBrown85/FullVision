// Signing in and out of the new web app (app/sign-in/, data-api/signIn.ts). The stand-in server is the one today's
// sign-in page is tested with. Emails, Google and Sign Out all come back to /login.html, at this app's own address.
import { expect, test } from '@playwright/test';
import { mockAuth, mockPersistentAuthFlow, seedAssessments, seedCourse, seedStudents, TEACHER } from './helpers.js';
import { isBrowsersOwn, NEW_APP, ON_LIVE_LAYER } from './new-app.js';
import { editsWaiting } from './new-changes.js';
import { chooseCell } from './new-grader.js';

const PASSWORD = 'test1234!';
const SIGN_IN = NEW_APP + '/login.html';
const DB = 'e2e-auth-smoke-db';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const roster = page => page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem');

async function signUp(page, email) {
  await page.goto(SIGN_IN);
  await page.getByRole('tab', { name: 'Sign Up' }).click();
  await page.getByLabel('Display Name').fill('Ms. Test');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm Password').fill(PASSWORD);
  await button(page, 'Create Account').click();
  await expect(page.getByRole('heading', { name: 'Check Your Inbox' })).toBeFocused();
}

async function signIn(page, password = PASSWORD) {
  await page.getByLabel('Password', { exact: true }).fill(password);
  await button(page, 'Sign In').click();
}

async function signedIn(page, email) {
  await signUp(page, email);
  await button(page, 'Back to Sign In').click();
  await expect(page.getByLabel('Email')).toHaveValue(email);
  await expect(page.getByLabel('Password', { exact: true })).toBeFocused();
  await signIn(page);
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await expect(roster(page)).not.toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  const failures = [];
  // The stand-in server's own complaint on every load, about a page that has no elements yet.
  page.on('pageerror', e => isBrowsersOwn(e) || /MutationObserver/.test(e.message) || failures.push(e.message));
  page.failures = failures;
  await mockPersistentAuthFlow(page);
});

test.afterEach(({ page }) => expect(page.failures).toEqual([]));

test('makes an account, signs in, and signs out of everything', async ({ page }) => {
  await signedIn(page, 'whole@example.com');
  await page.goto(SIGN_IN); // signed in already: straight on in
  await expect(page).toHaveURL(NEW_APP + '/dashboard');

  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(SIGN_IN);
  await expect(button(page, 'Sign In')).toBeVisible();
  // Nothing of the teacher's stays: the data layer writes an empty class list as the page loads.
  const kept = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => /^(gb|fv|sb|td)[-_]/.test(k)));
  expect(kept).toEqual([['gb-courses', '{}']]);

  await page.goto(NEW_APP + '/gradebook');
  await expect(page).toHaveURL(SIGN_IN);
});

test('says what is wrong: a password, passwords that differ, an address already used', async ({ page }) => {
  await signUp(page, 'taken@example.com');
  await expect(button(page, /^Resend Email \(/)).toBeDisabled();
  await button(page, 'Use a Different Email').click();
  await expect(page.getByLabel('Display Name')).toHaveValue('Ms. Test');
  const first = page.getByLabel('Password', { exact: true });
  await first.pressSequentially('five5');
  await page.getByLabel('Confirm Password').fill('five5');
  await button(page, 'Create Account').click();
  await expect(first).toBeFocused();
  expect(await first.evaluate(field => field.validity.tooShort)).toBe(true);
  await first.pressSequentially('6');
  expect(await first.evaluate(field => field.validity.valid)).toBe(true);
  await first.fill(PASSWORD);
  await page.getByLabel('Confirm Password').fill('something else');
  await button(page, 'Create Account').click();
  await expect(page.getByRole('alert')).toHaveText('Passwords do not match.');
  await page.getByLabel('Confirm Password').fill(PASSWORD);
  await button(page, 'Create Account').click();
  await expect(page.getByRole('alert')).toContainText('You already have an account');
  await signIn(page, 'wrong password');
  await expect(page.getByRole('alert')).toHaveText('Invalid login credentials');
  await expect(button(page, 'Sign In')).toBeEnabled();
});

test('sends the confirmation email again after a minute, back to this address', async ({ page }) => {
  await page.clock.install();
  await signUp(page, 'again@example.com');
  await page.clock.runFor(61_000);
  await button(page, 'Resend Email').click();
  await expect(page.getByRole('status')).toContainText('Sent.');
  const [sent] = await page.evaluate(() => window.__e2eResends);
  expect(sent.options.emailRedirectTo).toBe(SIGN_IN + '?confirmed=1');
});

test('Continue with Google comes back signed in, or says it did not finish', async ({ page }) => {
  await page.goto(SIGN_IN + '?signin=google&error=access_denied');
  await expect(page.getByRole('alert')).toContainText("Google sign-in didn't finish.");
  await expect(page).toHaveURL(SIGN_IN);
  await button(page, 'Continue with Google').click();
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  // The name they have at Google. (The stand-in server names nobody on the pages with a class.)
  await page.goto(NEW_APP + '/settings');
  await expect(button(page, 'Account menu')).toHaveText('Avery Chen');
});

test('an email not confirmed goes to Check Your Inbox, and its link opens FullVision (C10 C12)', async ({ page }) => {
  await signUp(page, 'waiting@example.com');
  await button(page, 'Back to Sign In').click();
  await page.evaluate(() => {
    const { auth } = window._supabase;
    window.__signIn = auth.signInWithPassword;
    const error = { code: 'email_not_confirmed', message: 'Email not confirmed' };
    auth.signInWithPassword = async () => ({ data: null, error });
  });
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Check Your Inbox' })).toBeFocused();
  await expect(page.getByRole('alert')).toContainText("Your email isn't confirmed yet.");
  await expect(button(page, 'Resend Email')).toBeEnabled();

  // The link brings the sign-in with it. This tab hears nothing: the link was opened somewhere else.
  await page.evaluate(password => {
    window.__e2eAuthListeners = [];
    return window.__signIn({ email: 'waiting@example.com', password });
  }, PASSWORD);
  await page.goto(SIGN_IN + '?confirmed=1#access_token=x&type=signup');
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await expect(roster(page)).not.toHaveCount(0);
});

test('Forgot password? asks for the email first, and the Privacy Policy is there to read (C13 C16)', async ({
  page,
}) => {
  await page.goto(SIGN_IN);
  await button(page, 'Forgot password?').click();
  await expect(page.getByRole('alert')).toHaveText('Enter your email address first, then choose Forgot password?');
  await expect(page.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
    'href',
    'https://fullvision.ca/privacy.html',
  );
});

test('a used link says so, and a good reset link sets a new password', async ({ page }) => {
  await page.goto(SIGN_IN + '?confirmed=1#error=access_denied&error_code=otp_expired');
  await expect(page.getByRole('alert')).toContainText('This link has expired or was already used.');
  await expect(page).toHaveURL(SIGN_IN);
  await page.goto(SIGN_IN + '?reset=1');
  await expect(page.getByRole('alert')).toContainText('This reset link has expired');

  await signedIn(page, 'reset@example.com');
  await page.goto(SIGN_IN + '?reset=1');
  await expect(page.getByLabel('New Password', { exact: true })).toBeFocused();
  await page.reload(); // still to choose one: it must not go in with the old password kept
  await page.getByLabel('New Password', { exact: true }).fill('another1!');
  await page.getByLabel('Confirm New Password').fill('another1!');
  await button(page, 'Save New Password').click();
  await expect(page.getByRole('status')).toContainText('Your password is changed.');
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
});

test('asks about an account set to be deleted, and says when one will not open', async ({ page }) => {
  await signUp(page, 'closing@example.com');
  await button(page, 'Back to Sign In').click();
  await page.evaluate(key => {
    const db = JSON.parse(localStorage.getItem(key));
    db.users['closing@example.com'].deleted_at = new Date().toISOString();
    localStorage.setItem(key, JSON.stringify(db));
  }, DB);
  await signIn(page);
  const box = page.getByRole('alertdialog', { name: 'Restore Account' });
  await page.keyboard.press('Escape');
  await expect(box).toBeVisible();
  await button(box, 'Continue Deletion').click();
  await expect(page.getByRole('status')).toContainText('Account deletion left in place.');

  await signIn(page);
  await button(box, 'Restore').click();
  await expect(page).toHaveURL(NEW_APP + '/dashboard');

  await page.evaluate(() => localStorage.setItem('e2e-bootstrap-fails', '1'));
  await page.goto(SIGN_IN);
  await expect(page.getByRole('alert')).toContainText("couldn't open your account");
});

test('Demo Mode from the sign-in page, and out of it to make an account', async ({ page }) => {
  await page.goto(SIGN_IN);
  await button(page, 'Try Demo Mode').click();
  await expect(roster(page)).toHaveCount(27);
  await button(page, 'Demo Mode').click();
  await button(page, 'Create an Account').click();
  await expect(page).toHaveURL(SIGN_IN + '#signup');
  await expect(page.getByLabel('Display Name')).toBeVisible();
});

test('Demo Mode asks before it wipes this device, and again before it loses a change (H2 H4 H5 H6)', async ({
  page,
}) => {
  await page.goto(SIGN_IN);
  await page.evaluate(() => localStorage.setItem('gb-config', '{"activeCourse":"mine"}'));
  const mine = () => page.evaluate(() => localStorage.getItem('gb-config'));
  let asked = '';
  page.once('dialog', async question => {
    asked = question.message();
    await question.dismiss();
  });
  await button(page, 'Try Demo Mode').click();
  expect(asked).toContain('Demo Mode will erase the FullVision data on this device');
  await expect(page).toHaveURL(SIGN_IN);
  expect(await mine()).toBe('{"activeCourse":"mine"}');
  page.once('dialog', question => question.accept());
  await button(page, 'Try Demo Mode').click();
  await expect(roster(page)).toHaveCount(27);

  await button(page, 'Demo Mode').click();
  const panel = page.getByRole('dialog', { name: 'Demo Mode' });
  await expect(panel).toContainText('Nothing is saved to an account.');
  await page.evaluate(() => {
    const leave = window.signOut;
    window.signOut = async opts => {
      window.signOut = leave;
      return opts.force ? leave(opts) : { unsent: 2 };
    };
  });
  await button(panel, 'Sign In').click();
  const question = page.getByRole('alertdialog', { name: 'Unsent Changes' });
  await expect(question).toContainText('2 changes have not reached the server.');
  await button(question, 'Leave Demo Mode').click();
  await expect(page).toHaveURL(SIGN_IN);
  await expect(button(page, 'Sign In')).toBeVisible();
  const kept = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('gb-')));
  expect(kept).toEqual(['gb-courses']);
  expect(await page.evaluate(() => localStorage.getItem('gb-courses'))).toBe('{}');
});

test('opens a signed-in teacher’s own class, with their name, and asks before losing a save', async ({ browser }) => {
  const page = await browser.newPage();
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await seedAssessments(page);
  await page.goto(NEW_APP + '/dashboard');
  await expect(roster(page)).not.toHaveCount(0);
  await expect(button(page, 'Account menu')).toContainText(TEACHER.display_name);
  await expect(button(page, 'Demo Mode')).toHaveCount(0);

  await page.evaluate(() => (window.__e2eFailWrites = true));
  await button(page, 'Sort: Last Name').click();
  await page.getByRole('menuitemradio', { name: 'First Name' }).click();
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  const box = page.getByRole('alertdialog', { name: 'Unsaved Changes' });
  await expect(box).toContainText('reached the server yet', { timeout: 20_000 });
  await expect(button(box, 'Cancel')).toBeFocused();
  await button(box, 'Cancel').click();
  await expect(roster(page)).not.toHaveCount(0);
  await page.close();
});

test('never says No Classes when the classes could not be read', async ({ browser }) => {
  const page = await browser.newPage();
  await mockAuth(page);
  await page.addInitScript(() => {
    const wait = setInterval(() => {
      const client = window.getSupabase?.();
      if (!client?.rpc) return;
      clearInterval(wait);
      const answer = client.rpc.bind(client);
      const refused = { data: null, error: { message: 'down' } };
      client.rpc = (name, args) => (/bootstrap/.test(name) ? Promise.resolve(refused) : answer(name, args));
    }, 1);
  });
  await page.goto(NEW_APP + '/dashboard');
  await expect(page.getByRole('heading', { name: 'FullVision Didn’t Open' })).toBeVisible({ timeout: 20_000 });
  await expect(button(page, 'Try Again')).toBeVisible();
  await page.close();
});

test('a slow start does not wipe an answer, and Forgot password? sends one email a press', async ({ page }) => {
  await page.addInitScript(() => {
    const { auth } = window._supabase;
    const read = auth.getSession.bind(auth);
    auth.getSession = () => new Promise(resolve => (window.__answerSession = () => resolve(read())));
    window.__resets = 0;
    auth.resetPasswordForEmail = () => {
      window.__resets += 1;
      return new Promise(resolve => (window.__answerReset = () => resolve({ error: null })));
    };
  });
  await page.goto(SIGN_IN);
  await page.getByLabel('Email').fill('nobody@example.com');
  await signIn(page, 'wrong password');
  await expect(page.getByRole('alert')).toHaveText('Invalid login credentials');
  await page.evaluate(async () => {
    window.__answerSession();
    await new Promise(resolve => setTimeout(resolve, 50));
  });
  await expect(page.getByRole('alert')).toHaveText('Invalid login credentials');

  await button(page, 'Forgot password?').dblclick();
  await page.evaluate(() => window.__answerReset());
  await expect(page.getByRole('status')).toHaveText('Password reset email sent. Check your inbox.');
  expect(await page.evaluate(() => window.__resets)).toBe(1);
});

test('only the sign-in page’s own link starts Demo Mode, which wipes the device', async ({ page }) => {
  await signedIn(page, 'keeps@example.com');
  await page.goto(NEW_APP + '/reports?demo=1');
  await expect(roster(page)).not.toHaveCount(0);
  await expect(button(page, 'Demo Mode')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('gb-demo-mode'))).toBeNull();
});

// Decided Dec 24 2026: with saves waiting to be sent, the Demo Mode link asks before it clears them.
test('the Demo Mode link keeps a score not sent yet unless the teacher says to go on', async ({ page }) => {
  await signedIn(page, 'waits@example.com');
  await page.addInitScript(() => {
    const ask = window._supabase.rpc;
    // The live layer's one call has every change in it. A score's names the work.
    const isScore = (name, asks) =>
      name === 'upsert_score' || asks?.p_changes?.some(({ edits }) => edits.some(edit => 'work' in edit));
    window._supabase.rpc = (name, asks, ...rest) =>
      sessionStorage.getItem('e2e-holds') && isScore(name, asks) ? new Promise(() => {}) : ask(name, asks, ...rest);
  });
  await page.evaluate(() => sessionStorage.setItem('e2e-holds', 'scores'));
  await page.goto(NEW_APP + '/dashboard');
  await expect(roster(page)).not.toHaveCount(0);
  // Each layer keeps what waits in a place of its own.
  if (ON_LIVE_LAYER) {
    await page.goto(NEW_APP + '/gradebook');
    await chooseCell(
      page
        .getByRole('row', { name: /Avery Adams/ })
        .locator('[data-column]')
        .first(),
    );
    await page.keyboard.type('3');
    await page.keyboard.press('Enter');
  } else {
    const score = { p_enrollment_id: 'e0000000-0000-4000-8000-000000000001', p_assessment_id: 'a0', p_value: 3 };
    await page.evaluate(each => window.v2Queue.enqueue('upsert_score', each), score);
  }
  const waiting = async () => {
    if (ON_LIVE_LAYER)
      return (await editsWaiting(page)).filter(({ part }) => part === 'level').map(({ put }) => put.level);
    return page.evaluate(async () => {
      await window.v2Queue.ready();
      return window.v2Queue.queued('upsert_score').map(({ payload }) => payload.p_value);
    });
  };
  await expect.poll(waiting).toEqual([3]);

  await page.goto(SIGN_IN + '?demo=1');
  if (ON_LIVE_LAYER) {
    // Nothing is asked: Demo Mode clears none of it there, and it goes at this teacher's next sign-in.
    await expect(button(page, 'Demo Mode')).toBeVisible();
    expect(await waiting()).toEqual([3]);
    return;
  }
  await expect(page.getByRole('alertdialog')).toContainText('1 change on this device has not been sent');
  await button(page, 'Cancel').click();
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await expect(roster(page)).not.toHaveCount(0); // the address is right before the page has its queue
  expect(await waiting()).toEqual([3]);
  expect(await page.evaluate(() => localStorage.getItem('gb-demo-mode'))).toBeNull();

  await page.goto(SIGN_IN + '?demo=1');
  await button(page.getByRole('alertdialog'), 'Open Demo Mode').click();
  await expect(button(page, 'Demo Mode')).toBeVisible();
});

test('a page the browser kept in memory is opened afresh', async ({ page }) => {
  await page.goto(SIGN_IN);
  await page.evaluate(() => {
    window.__kept = true;
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
  });
  await expect.poll(() => page.evaluate(() => window.__kept).catch(() => true)).toBeUndefined();
  await expect(button(page, 'Sign In')).toBeVisible();
});
