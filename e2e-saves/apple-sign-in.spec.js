// Sign in with Apple (docs/decisions/topics): one with no account makes nothing until Create a New Account is pressed, on any
// page this browser opens meanwhile, and one with an account opens its own classes. Apple and Supabase's sign-in are made up
// here; whether there is an account is asked of the real database, as the person signed in.
import { randomUUID } from 'node:crypto';
import { expect, test as base } from '@playwright/test';
import { answerFor } from './local-api.js';
import { ask, quoted } from './local-database.js';
import { answerPage, CORS, signOut } from './saves.js';
import { SERVER, TEACHER } from './where.js';
import { makeHandler } from '../supabase/functions/apple-sign-in/handler.ts';

const test = base.extend({ page: async ({ page }, use, info) => (await use(page), await signOut(page, info)) });
const button = (page, name) => page.getByRole('button', { name, exact: true });

/** The server that keeps what Apple gives, over the real database: whoever the sign-in sent is, as Supabase would say. */
const keeper = makeHandler({
  region: 'ca-central-1',
  secret: null,
  apple: { trade: async () => null, end: async () => false },
  whoIs: async token => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub,
  db: {
    keep: async (...put) =>
      void (await ask(`begin; set local role fv_teacher_cards;
        select student_submit.apple_keep(${put.map(quoted).join(', ')}); commit`)),
    batch: async () => [],
    done: async () => {},
  },
  log: () => {},
});
const kept = email =>
  ask(`select string_agg(client || ' ' || token, ',') from fv.apple_sign_in a join auth.users u on u.id = a.teacher_id
    where u.email = ${quoted(email)}`);

/** Apple says yes at once, and Supabase sends the browser back signed in as this teacher. */
async function appleSays(page, email) {
  await answerPage(page, { sent: [], onSave: null });
  const { status, body } = await answerFor(
    SERVER,
    {
      method: 'POST',
      url: `${SERVER.url}/auth/v1/token?grant_type=password`,
      headers: { apikey: SERVER.key },
      body: JSON.stringify({ email, password: SERVER.password }),
    },
    what => expect(what).toBe('known'),
  );
  expect(status).toBe(200);
  const { access_token, refresh_token, expires_in, expires_at } = body;
  const fromApple = `r.${randomUUID()}`;
  const sent = new URLSearchParams({
    access_token,
    refresh_token,
    expires_in,
    expires_at,
    token_type: 'bearer',
    provider_refresh_token: fromApple,
  });
  await page.route(`${SERVER.url}/functions/v1/apple-sign-in*`, async route => {
    const asked = route.request();
    const [method, headers] = [asked.method(), await asked.allHeaders()];
    const said = await keeper(new Request(asked.url(), { method, headers, body: asked.postData() }));
    return route.fulfill({ status: said.status, headers: CORS, body: await said.text() });
  });
  await page.route(`${SERVER.url}/auth/v1/authorize*`, route => {
    const asks = new URL(route.request().url()).searchParams;
    expect(asks.get('provider')).toBe('apple');
    const back = JSON.stringify(`${asks.get('redirect_to')}#${sent}`);
    return route.fulfill({ contentType: 'text/html', body: `<script>location.replace(${back})</script>` });
  });
  await page.goto('/login.html');
  await button(page, 'Continue with Apple').click();
  return fromApple;
}

async function stranger() {
  const [id, email] = [randomUUID(), `${randomUUID()}@privaterelay.appleid.com`];
  await ask(`insert into auth.users (id, email) values (${quoted(id)}, ${quoted(email)})`);
  const made = () =>
    ask(`select (select count(*) from fv.teacher where id = ${quoted(id)})
              + (select count(*) from fv.class_adult where teacher_id = ${quoted(id)})`);
  return { id, email, made };
}

const question = page => page.getByRole('heading', { name: 'Create a New Account?' });

test('with no account, nothing is made until Create a New Account, whatever page is opened', async ({ page }) => {
  const { id, email, made } = await stranger();
  await appleSays(page, email);
  await expect(question(page)).toBeVisible();
  expect(await made()).toBe('0');

  // Left at the question: no other page lets them in, or makes one.
  await page.goto('/dashboard');
  await expect(question(page)).toBeVisible();
  await expect(page).toHaveURL(/\/login\.html/);
  expect(await made()).toBe('0');

  const name = `Ms. ${randomUUID()}`;
  await page.getByLabel('Display Name').fill(name);
  await button(page, 'Create a New Account').click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect.poll(() => ask(`select name from fv.teacher where id = ${quoted(id)}`)).toBe(name);

  await page.goto('/login.html'); // asked once only
  await expect(page).toHaveURL(/\/dashboard/);
});

test('I Already Have One makes nothing, and goes back to the usual sign-in', async ({ page }) => {
  const { email, made } = await stranger();
  const fromApple = await appleSays(page, email);
  await expect.poll(() => kept(email)).toBe(`ca.fullvision.web ${fromApple}`);
  await button(page, 'I Already Have One').click();
  await expect(button(page, 'Sign In')).toBeVisible();
  await page.goto('/dashboard');
  await expect(button(page, 'Sign In')).toBeVisible();
  await expect(question(page)).toBeHidden();
  expect(await made()).toBe('0');

  await page.getByLabel('Email').fill(TEACHER);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await button(page, 'Sign In').click();
  await expect(page).toHaveURL(/\/dashboard/);
  expect(await made()).toBe('0');
});

test('with an account, its own classes open and nothing is asked', async ({ page }) => {
  const fromApple = await appleSays(page, TEACHER);
  await expect(page).toHaveURL(/\/dashboard/);
  // For the day the account goes: Apple wants it back.
  await expect.poll(() => kept(TEACHER)).toBe(`ca.fullvision.web ${fromApple}`);
  await page.goto('/gradebook');
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Science 8 Saves' })).toBeAttached();
});

test('if the server can’t say whether there is an account, none is made', async ({ page }) => {
  const { email, made } = await stranger();
  let isDown = true;
  await page.route(`${SERVER.url}/rest/v1/rpc/exchange`, route =>
    isDown ? route.fulfill({ status: 503, headers: CORS, body: '{}' }) : route.fallback(),
  );
  await appleSays(page, email);
  await expect(page.getByRole('alert')).toContainText("FullVision couldn't open your account.");
  await expect(question(page)).toBeHidden();
  expect(await made()).toBe('0');
  isDown = false;
  await page.goto('/login.html');
  await expect(question(page)).toBeVisible();
  expect(await made()).toBe('0');
});
