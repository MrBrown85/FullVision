// Settings in the new web app (features/settings/): a teacher's own name, email and password. The stand-in server is the
// sign-in tests', taught here what Supabase Auth does with an email and a password (supabase/auth, internal/api/user.go).
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mockPersistentAuthFlow } from './helpers.js';
import { NEW_APP, NO_PAGE_OFFLINE } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const PASSWORD = 'test1234!';
const OLD = 'old@school.ca';
const form = (page, name) => page.getByRole('form', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: true });

function authServer() {
  const { auth } = window._supabase;
  const [SESSION, DB] = ['e2e-auth-smoke-session', 'e2e-auth-smoke-db'];
  const read = key => JSON.parse(localStorage.getItem(key));
  const refuse = (code, name = 'AuthApiError') => ({ data: { user: null }, error: { name, code, message: code } });
  const { updateUser, signInWithPassword } = auth;
  auth.signInWithPassword = async asks => {
    if (window.__offline) return refuse(undefined, 'AuthRetryableFetchError');
    const answer = await signInWithPassword(asks);
    return answer.error ? refuse('invalid_credentials') : answer;
  };
  auth.updateUser = async (change, options) => {
    window.__asked = (window.__asked || []).concat([{ change, options }]);
    const db = read(DB);
    if (db.users[change.email]) return refuse('email_exists');
    const session = read(SESSION);
    const mine = db.users[session.user.email];
    if (change.password && change.password === mine.password) return refuse('same_password');
    if (change.password) {
      mine.password = change.password;
      delete session.user.email_change_sent_at;
    }
    if (change.email) Object.assign(session.user, { new_email: change.email, email_change_sent_at: '2026-12-22' });
    localStorage.setItem(DB, JSON.stringify(db));
    localStorage.setItem(SESSION, JSON.stringify(session));
    return updateUser(change);
  };
}

/** Settings, from the account menu, for a teacher just signed in. */
async function openSettings(page) {
  await mockPersistentAuthFlow(page);
  await page.addInitScript(authServer);
  await page.goto(NEW_APP + '/login.html');
  await page.evaluate(
    async ([email, password]) => {
      const { auth } = window._supabase;
      await auth.signUp({ email: 'taken@school.ca', password });
      await auth.signUp({ email, password, options: { data: { display_name: 'Ms. Test' } } });
      await auth.signInWithPassword({ email, password });
    },
    [OLD, PASSWORD],
  );
  // The sign-in page may go there itself first.
  await page.goto(NEW_APP + '/dashboard').catch(error => {
    // Chromium says either, by which of the two came first.
    if (!/interrupted by another navigation to "[^"]*\/dashboard"|ERR_ABORTED at \S*\/dashboard/.test(error.message))
      throw error;
  });
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeFocused();
}

const asked = page => page.evaluate(() => window.__asked || []);

test('changes the name, in the account menu too, and keeps it after a reload', async ({ page }) => {
  await openSettings(page);
  const name = page.getByLabel('Display Name');
  await expect(name).toHaveValue('Ms. Test');
  await expect(name).toHaveAttribute('autocomplete', 'name');
  await name.fill('Ms. Chen');
  await name.press('Enter');
  await expect(form(page, 'Name').getByRole('status')).toHaveText('Your name is changed.');
  await expect(button(page, 'Account menu')).toContainText('Ms. Chen');
  await page.reload();
  await expect(page.getByLabel('Display Name')).toHaveValue('Ms. Chen');
});

test('an email waits for its link, and a wrong password or a taken address says so at its field', async ({ page }) => {
  await openSettings(page);
  const email = form(page, 'Email');
  const [address, current] = [email.getByLabel('New Email'), email.getByLabel('Current Password')];
  await expect(current).toHaveAttribute('autocomplete', 'current-password');
  await address.fill('new@school.ca');
  await current.fill('not it');
  await button(page, 'Change Email').click();
  await expect(current).toBeFocused();
  await expect(current).toHaveAttribute('aria-invalid', 'true');
  await expect(current).toHaveAccessibleDescription('That isn’t your current password.');
  expect(await asked(page)).toEqual([]);

  await current.fill(PASSWORD);
  await address.fill('taken@school.ca');
  await button(page, 'Change Email').click();
  await expect(address).toBeFocused();
  await expect(address).toHaveAccessibleDescription('Another FullVision account already has this email.');
  await expect(current).toHaveAttribute('aria-invalid', 'false');

  await address.fill('new@school.ca');
  await button(page, 'Change Email').click();
  await expect(email.getByRole('status')).toHaveText('We sent a link to new@school.ca.');
  await expect(email).toContainText(`You sign in with ${OLD}`);
  await expect(email).toContainText('Waiting for you to open the link sent to new@school.ca');
  await expect(current).toHaveValue('');
  const { change, options } = (await asked(page)).at(-1);
  expect(change).toEqual({ email: 'new@school.ca' });
  expect(options.emailRedirectTo).toBe(NEW_APP + '/login.html?confirmed=1');

  // The link opened in another tab, which shares the sign-in.
  await page.evaluate(() => {
    const now = { user: { email: 'new@school.ca', user_metadata: { display_name: 'Ms. Test' } } };
    for (const tell of window.__e2eAuthListeners) tell('SIGNED_IN', now);
  });
  await expect(email).toContainText('You sign in with new@school.ca');
  await expect(email).not.toContainText('Waiting');
});

test('the first of an email change’s two links says to open the other, signed in or not', async ({ page }) => {
  await openSettings(page);
  // As Supabase Auth sends it back with Secure Email Change on (internal/api/verify.go, prepRedirectURL).
  const link = NEW_APP + '/login.html?confirmed=1#message=Confirmation+link+accepted.+Please+proceed&sb=';
  const said = page.getByRole('status').filter({ hasText: 'Now open the link we sent to the other one.' });
  await page.goto(link);
  await expect(said).toBeVisible();
  await expect(page).toHaveURL(NEW_APP + '/login.html');
  await page.evaluate(() => window._supabase.auth.signOut());
  await page.goto('about:blank');
  await page.goto(link);
  await expect(said).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('changes the password only with the current one, and says when the server does not answer', async ({
  page,
  browserName,
}) => {
  await openSettings(page);
  const password = form(page, 'Password');
  const [current, next, again] = ['Current Password', 'New Password', 'Confirm New Password'].map(label =>
    password.getByLabel(label, { exact: true }),
  );
  const change = button(page, 'Change Password');
  await expect(next).toHaveAttribute('autocomplete', 'new-password');
  await current.fill(PASSWORD);
  await next.fill('another1!');
  await again.fill('something else');
  await change.click();
  await expect(again).toHaveAccessibleDescription('The two new passwords don’t match.');

  await page.evaluate(() => (window.__offline = true));
  await again.fill('another1!');
  await change.click();
  await expect(password.getByRole('alert')).toContainText('server didn’t answer');
  await expect(next).toHaveValue('another1!');
  // Safari gives a pressed button no focus to keep.
  if (browserName !== 'webkit') await expect(change).toBeFocused();

  await page.evaluate(() => (window.__offline = false));
  await change.click();
  await expect(password.getByRole('status')).toHaveText(
    'Your password is changed, and your other devices are signed out.',
  );
  for (const field of [current, next, again]) await expect(field).toHaveValue('');
  expect((await asked(page)).at(-1).change).toEqual({ password: 'another1!', current_password: PASSWORD });

  await current.fill('another1!');
  await next.fill('another1!');
  await again.fill('another1!');
  await change.click();
  await expect(next).toHaveAccessibleDescription('That is already your password. Choose a different one.');
});

test('Sign Out leaves no printed report and no waiting photo on this device (B3)', async ({ page }) => {
  await openSettings(page);
  /** How many photos wait in the queue's store, after putting `more` in it. */
  const photos = more =>
    page.evaluate(
      put =>
        new Promise((resolve, reject) => {
          const asked = indexedDB.open('fv-photo-queue', 1);
          asked.onerror = reject;
          // As shared/photo-queue.ts makes it, for a device that has queued none yet.
          asked.onupgradeneeded = () => {
            asked.result.createObjectStore('meta', { keyPath: 'id' });
            asked.result.createObjectStore('blobs');
          };
          asked.onsuccess = () => {
            asked.result.onversionchange = () => asked.result.close();
            const store = asked.result.transaction('blobs', 'readwrite').objectStore('blobs');
            // Words stand in for it: the private windows tests run in keep no picture in Safari.
            if (put) store.put('a photo', 'waiting');
            const count = store.count();
            count.onsuccess = () => resolve(count.result);
            count.onerror = reject;
          };
        }),
      more,
    );
  expect(await photos(true)).toBe(1);
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const asked = indexedDB.open('fv-report-issues', 1);
        asked.onsuccess = () => resolve(asked.result.close());
        asked.onerror = reject;
      }),
  );
  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
  await expect(page).toHaveURL(/login/);
  const names = await page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name));
  expect(names).not.toContain('fv-report-issues');
  if (names.includes('fv-photo-queue')) expect(await photos(false)).toBe(0);
});

test('a teacher with no classes and no password is sent a link to choose one', async ({
  page,
  context,
  browserName,
}) => {
  await openSettings(page);
  await page.addInitScript(() => {
    // Nor any kept on this device.
    localStorage.removeItem('gb-courses');
    indexedDB.deleteDatabase('fv-class-copies');
    const { rpc } = window._supabase;
    window._supabase.rpc = (name, asks) =>
      name === 'list_teacher_courses' ? Promise.resolve({ data: [], error: null }) : rpc(name, asks);
  });
  await page.goto(NEW_APP + '/dashboard');
  await expect(page.getByRole('heading', { name: 'No Classes Yet' })).toBeVisible();
  await page.goto(NEW_APP + '/settings');
  await button(page, 'Email Me a Link').click();
  await expect(page.getByText('Password reset email sent. Check your inbox.')).toBeVisible();

  // Demo Mode is offered to them, and says what it does first (H3).
  await page.goto(NEW_APP + '/dashboard');
  await expect(button(page, 'Open Demo Mode')).toBeVisible();
  // With a change waiting, the question is asked by the page that opens next.
  test.skip(browserName === 'firefox', NO_PAGE_OFFLINE);
  // The page that asks is opened with no internet, from what the app's worker keeps: it has to have the page first.
  const worker = () => page.evaluate(() => navigator.serviceWorker.controller?.state);
  await expect.poll(worker, { timeout: 15_000 }).toBe('activated');
  await context.setOffline(true);
  await button(page, 'Account menu').click();
  await page.getByRole('menuitem', { name: 'Report a Problem' }).click();
  await page.getByLabel('Describe the Problem').fill('Where are my classes?');
  await button(page, 'Send').click();
  await button(page, 'Done').click();
  await button(page, 'Open Demo Mode').click();
  const question = page.getByRole('alertdialog', { name: 'Open Demo Mode' });
  await expect(question).toContainText(
    'Demo Mode opens a sample Science 8 class on this device. Classes saved to your account are not changed. ' +
      'To return to your account, choose Sign Out in the account menu, then sign in.',
  );
  await expect(question).toContainText('1 change on this device has not been sent to your account and will be lost.');
  await context.setOffline(false);
  await button(question, 'Cancel').click();
  await expect(question).toHaveCount(0);
  await button(page, 'Open Demo Mode').click();
  // frame.spec.js opens it. Here the stand-in for the server reads all it keeps at each save, too slow for a whole class.
  const demo = page.waitForRequest(NEW_APP + '/login.html?demo=1');
  await button(question, 'Open Demo Mode').click();
  await demo;
});

test('the account menu: what is in it, the ways it closes, and no Delete Account (A2 A3 A4 D1)', async ({ page }) => {
  await openSettings(page);
  await page.evaluate(() => {
    const session = JSON.parse(localStorage.getItem('e2e-auth-smoke-session'));
    session.user.user_metadata = {};
    localStorage.setItem('e2e-auth-smoke-session', JSON.stringify(session));
  });
  await page.reload();
  const menu = button(page, 'Account menu');
  await expect(menu).toHaveText('old'); // of old@school.ca
  const lines = page.getByRole('menuitem');
  await menu.click();
  await expect(lines).toHaveText(['Settings', 'Report a Problem', 'Download All My Data', 'Sign Out']);
  await page.keyboard.press('Escape');
  await expect(lines).toHaveCount(0);
  await expect(menu).toBeFocused();
  await menu.click();
  await page.mouse.click(20, 600);
  await expect(lines).toHaveCount(0);

  await expect(button(page, /delete/i)).toHaveCount(0);
  const how = page.getByRole('main').getByText('To delete your account, write to');
  await expect(how.getByRole('link', { name: 'colin.brown04@gmail.com' })).toBeVisible();
  await expect(how.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
    'href',
    'https://fullvision.ca/privacy.html',
  );
});

test('light or dark is the computer’s, and changes with it (J1)', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openSettings(page);
  const light = () =>
    page.evaluate(() => Math.min(...getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number)));
  expect(await light()).toBeGreaterThan(200);
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await light()).toBeLessThan(60);
});

test('Demo Mode has no account to change, even on a device still signed in', async ({ page }) => {
  await openSettings(page);
  await openDemo(page);
  await page.goto(NEW_APP + '/settings');
  await expect(page.getByRole('main')).toContainText('Demo Mode has no account');
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(button(page, 'Account menu')).not.toContainText('Ms. Test');
});

for (const colorScheme of ['light', 'dark'])
  test(`passes the accessibility check, ${colorScheme}, with a problem on screen`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await openSettings(page);
    await page.getByLabel('New Email').fill('new@school.ca');
    await form(page, 'Email').getByLabel('Current Password').fill(PASSWORD);
    await button(page, 'Change Email').click();
    await expect(page.getByText('Waiting for you')).toBeVisible();
    await page.getByLabel('Display Name').fill(' ');
    await button(page, 'Change Name').click();
    await expect(page.getByText('Type a name.')).toBeVisible();
    await button(page, 'Email Me a Link').click();
    await expect(page.getByText('Password reset email sent.')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(node => node.target).join(' ')}`)).toEqual([]);
    await page.setViewportSize({ width: 390, height: 800 });
    expect(await page.getByRole('main').evaluate(main => main.scrollWidth - main.clientWidth)).toBe(0);
  });
