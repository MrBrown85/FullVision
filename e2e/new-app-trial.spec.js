// The new web app at an address of its own while it is built, open to FullVision's owner alone (data-api/trial.ts,
// scripts/new-app-site.mjs).
import { expect, test } from '@playwright/test';
import { mockPersistentAuthFlow } from './helpers.js';
import { NEW_APP } from './new-app.js';

// The kept copy would answer for the settings this file stands in for.
test.use({ serviceWorkers: 'block' });

const SIGN_IN = NEW_APP + '/login.html';
const EMAIL = 'trial@example.com';
const PASSWORD = 'test1234!';

const button = (page, name) => page.getByRole('button', { name, exact: true });
const frame = page => page.getByRole('navigation', { name: 'Main navigation' });

/** The trial's own settings, and what the server says to its question: 'yes', 'no' or 'down'. */
async function onTrial(page, answer) {
  await page.addInitScript(said => {
    // Held against the page's own env.js, which WebKit takes from memory past page.route.
    const settings = { SUPABASE_URL: 'https://e2e-test.supabase.co', SUPABASE_KEY: 'k', TRIAL: true };
    Object.defineProperty(window, '__ENV', { value: settings, writable: false });
    const client = window._supabase;
    const ask = client.rpc.bind(client);
    window.__asked = [];
    client.rpc = (name, asks) => {
      window.__asked.push(name);
      if (name !== 'fv_owner_health') return ask(name, asks);
      const error = { no: { code: '42501', message: 'owner only' }, down: { message: 'down' } }[said] ?? null;
      return Promise.resolve({ data: error ? null : {}, error });
    };
  }, answer);
}

/** An account made at the app's usual address. */
async function withAccount(page) {
  await mockPersistentAuthFlow(page);
  await page.goto(SIGN_IN);
  await page.getByRole('tab', { name: 'Sign Up' }).click();
  await page.getByLabel('Display Name').fill('Ms. Test');
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Confirm Password').fill(PASSWORD);
  await button(page, 'Create Account').click();
  await expect(page.getByRole('heading', { name: 'Check Your Inbox' })).toBeVisible();
}

async function signIn(page) {
  await page.goto(SIGN_IN);
  await page.getByLabel('Email').fill(EMAIL);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await button(page, 'Sign In').click();
}

const session = page => page.evaluate(async () => (await window._supabase.auth.getSession()).data.session);

test('the owner comes in, and is told which version this is', async ({ page }) => {
  await withAccount(page);
  await onTrial(page, 'yes');
  await signIn(page);
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await expect(frame(page)).toContainText('New Version');
  await expect(frame(page).getByRole('link', { name: 'Go to Today’s' })).toHaveAttribute(
    'href',
    'https://fullvision.ca/dashboard',
  );
});

test('anyone else is told where their classes are, and stays signed out', async ({ page }) => {
  await withAccount(page);
  await onTrial(page, 'no');
  await signIn(page);
  await expect(page.getByRole('alert')).toContainText('Your classes are at fullvision.ca');
  await expect(page).toHaveURL(SIGN_IN);
  expect(await session(page)).toBeNull();
  // Turned away before an account is opened for them.
  expect(await page.evaluate(() => window.__asked)).not.toContain('bootstrap_teacher');

  await button(page, 'Continue with Google').click();
  await expect(page.getByRole('alert')).toContainText('Your classes are at fullvision.ca');
  expect(await session(page)).toBeNull();
});

test('a password reset link is not a way round', async ({ page }) => {
  await withAccount(page);
  await signIn(page);
  await expect(page).toHaveURL(NEW_APP + '/dashboard');
  await onTrial(page, 'no');
  await page.goto(SIGN_IN + '?reset=1');
  await expect(page.getByRole('alert')).toContainText('Your classes are at fullvision.ca');
  await expect(page.getByLabel('New Password', { exact: true })).toHaveCount(0);
});

test('lets no one in when the server cannot say', async ({ page }) => {
  await withAccount(page);
  await onTrial(page, 'down');
  await signIn(page);
  await expect(page.getByRole('alert')).toContainText('Please try again.');
  await expect(page).toHaveURL(SIGN_IN);
});

test('has no Sign Up and no Demo Mode, whatever the address says', async ({ page }) => {
  await mockPersistentAuthFlow(page);
  await onTrial(page, 'no');
  for (const address of ['', '?demo=1', '#signup']) {
    await page.goto('about:blank');
    await page.goto(SIGN_IN + address);
    await expect(page.getByRole('link', { name: 'Go to Today’s FullVision' })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(button(page, 'Try Demo Mode')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('gb-demo-mode'))).toBeNull();
  }
});

test('its usual address has neither the label nor the question', async ({ page }) => {
  await withAccount(page);
  await signIn(page);
  await expect(frame(page)).toBeVisible();
  await expect(frame(page)).not.toContainText('New Version');
});

test('every page is served under the strict policy, and breaks none of it', async ({ page }) => {
  const broken = [];
  page.on('console', said => /Content Security Policy/i.test(said.text()) && broken.push(said.text()));
  const answer = await page.goto(NEW_APP + '/login.html?demo=1');
  const policy = answer.headers()['content-security-policy'];
  expect(policy).toContain("script-src 'self';");
  expect(policy).toContain(
    "connect-src 'self' https://e2e-test.supabase.co wss://e2e-test.supabase.co https://o4511109636685824.ingest.de.sentry.io;",
  );
  await expect(page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem')).toHaveCount(27);
  await button(page, 'Account menu').click();
  await expect(page.getByRole('menuitem', { name: 'Sign Out' })).toBeVisible();
  expect(broken).toEqual([]);
});
