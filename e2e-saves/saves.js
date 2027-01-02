// What every save test starts from: the made-up teacher signed in to the new web app, and the database to read back from.
// The app's own screens make every request, and `rows` reads what was stored as that teacher, never from the page.
import { expect, test as base } from '@playwright/test';
import { openLink, placeOf } from './files.js';
import { answerFor, moveFile } from './local-api.js';
import { call as callNew, savesIn } from './new/as-today.js';
import { SERVER, TEACHER } from './where.js';

const CLASS = 'Science 8 Saves';

/** One request to the database, from here and not from the page. */
async function ask(method, path, { token = SERVER.key, body } = {}) {
  const url = SERVER.url + path;
  const headers = { apikey: SERVER.key, authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const unknown = what => {
    throw new Error(`The local stand-in does not know ${what}`);
  };
  return answerFor(SERVER, { method, url, headers, body: body ? JSON.stringify(body) : null }, unknown);
}

/** The database as the teacher sees it. */
async function openDatabase() {
  const { password } = SERVER;
  const signedIn = await ask('POST', '/auth/v1/token?grant_type=password', { body: { email: TEACHER, password } });
  if (signedIn.status !== 200) throw new Error(`The made-up teacher can’t sign in: ${JSON.stringify(signedIn.body)}`);
  const token = signedIn.body.access_token;
  const good = async (method, path, body) => {
    const { status, body: said } = await ask(method, path, { token, body });
    if (status >= 300) throw new Error(`${path}: ${status} ${JSON.stringify(said)}`);
    return said;
  };
  /** The rows of a table that hold these values. @param {string} table @param {Record<string, string>} holds */
  const rows = (table, holds = {}) => {
    const filters = Object.entries(holds).map(([column, value]) => `${column}=eq.${encodeURIComponent(value)}`);
    return good('GET', `/rest/v1/${table}?${['select=*', ...filters].join('&')}`);
  };
  const call = callNew;
  const only = async (table, holds) => {
    const found = await rows(table, holds);
    if (found.length !== 1) throw new Error(`${table} has ${found.length} rows like ${JSON.stringify(holds)}, not one`);
    return found[0];
  };
  const course = (await only('course', { name: CLASS })).id;
  return {
    course,
    rows,
    only,
    call,
    /** An assessment's id, by its title. */
    work: async title => (await only('assessment', { course_id: course, title })).id,
    /** A student's place in the class, by their first name. Another test's class can have someone of that name too. */
    student: async first => {
      const [named, places] = [
        await rows('student', { first_name: first }),
        await rows('enrollment', { course_id: course }),
      ];
      const found = places.filter(({ student_id }) => named.some(({ id }) => id === student_id));
      if (found.length !== 1) throw new Error(`${CLASS} has ${found.length} students called ${first}, not one`);
      return found[0].id;
    },
  };
}

export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};

/** Answers a page's request to a file's own link. False when it isn't one. */
export async function openFile(route) {
  const request = route.request();
  const type = await request.headerValue('content-type');
  const file = await openLink({ method: request.method(), url: request.url(), type, bytes: request.postDataBuffer() });
  if (file) await route.fulfill({ status: file.status, headers: CORS, contentType: file.type, body: file.body });
  return file !== null;
}

/** In the page: a form with a file in it goes up as bytes, since Playwright can't read a Blob that a page sends. */
function sendForms() {
  const { fetch } = window;
  window.fetch = async (url, more) => {
    if (!(more?.body instanceof FormData)) return fetch(url, more);
    const whole = new Response(more.body);
    const headers = new Headers(more.headers);
    headers.set('content-type', whole.headers.get('content-type'));
    return fetch(url, { ...more, headers, body: await whole.arrayBuffer() });
  };
}

/** Takes a file the teacher's page uploads itself, or gives it one it asks for. False when the request isn't one. */
async function takeFile(route, said) {
  const request = route.request();
  const headers = await request.allHeaders();
  const sent = { method: request.method(), url: request.url(), type: headers['content-type'] };
  const file = await moveFile(SERVER, { ...sent, headers, bytes: request.postDataBuffer() });
  if (!file) return false;
  said.push(`${file.status} ${new URL(request.url()).pathname}`);
  await route.fulfill({ status: file.status, headers: CORS, contentType: file.type, body: file.body });
  return true;
}

/** Sends a request of the page's on, and answers the page with what the database said. */
async function reach(route, unknown, said) {
  const request = route.request();
  if (request.failure()) return () => {}; // the page gave it up while a test held it
  const asked = { method: request.method(), url: request.url(), headers: await request.allHeaders() };
  const { status, body } = await answerFor(SERVER, { ...asked, body: request.postData() }, x => unknown.push(x));
  said.push(`${status} ${new URL(request.url()).pathname} ${status < 300 ? '' : JSON.stringify(body)}`);
  const text = status === 204 ? '' : JSON.stringify(body);
  return () => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: text });
}

/** FV_CPU=4: every page of a device runs that many times slower, for the order things happen in. */
async function slowDown(context) {
  const rate = Number(process.env.FV_CPU) || 1;
  if (rate === 1) return;
  const slow = async page => {
    const client = await context.newCDPSession(page);
    await client.send('Emulation.setCPUThrottlingRate', { rate });
  };
  context.on('page', page => slow(page).catch(() => {})); // it can close first
  for (const page of context.pages()) await slow(page);
}

const failuresOf = new WeakMap();

/** Whether a device has no internet. A request these tests answer would get through all the same. */
function lineOf(context) {
  const line = { isCut: false };
  const { setOffline } = context;
  context.setOffline = async isCut => {
    line.isCut = isCut;
    await setOffline.call(context, isCut);
  };
  return line;
}

/** On the new layer a class opens as this device last had it, and what other devices did comes a moment later. Today's app
    waits for the server, and the tests' steps are written for that, so opening a class's page here waits for its news. */
function waitForNews(page, line, saves, course) {
  const { goto } = page;
  page.goto = async (address, ...rest) => {
    const isNews = answer => answer.url().endsWith('/rpc/exchange') && answer.request().postData()?.includes(course);
    const isAsked = address.includes(course) && !line.isCut && !saves.onSave;
    const news = isAsked ? page.waitForResponse(isNews, { timeout: 15_000 }) : null;
    news?.catch(() => null); // said below, once the page is open
    const shown = await goto.call(page, address, ...rest);
    await news;
    return shown;
  };
}

/** Has a page's every request go to the database. `course`: the class whose news to wait for. */
export async function answerPage(page, saves, course = null) {
  const [unknown, failures, said] = [[], [], []];
  failuresOf.set(page, { unknown, failures, said });
  const context = page.context();
  page.on('pageerror', error => failures.push(error.message));
  const { route: stand } = page;
  page.route = (address, ...rest) =>
    stand.call(page, typeof address === 'string' ? placeOf(address) : address, ...rest);
  await slowDown(context);
  await context.addInitScript(sendForms);
  await context.routeWebSocket(/local-saves\.test/, () => {}); // word of other devices: none comes
  const line = lineOf(context);
  if (course) waitForNews(page, line, saves, course);
  await context.route(SERVER.url + '/**', async route => {
    if (line.isCut) return route.abort('internetdisconnected');
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (await openFile(route)) return;
    if (await takeFile(route, said)) return;
    const [, name] = /\/rest\/v1\/rpc\/(\w+)$/.exec(new URL(request.url()).pathname) ?? [];
    // Whether the account is to be deleted is today's server's to know, which isn't here on the new layer.
    if (['bootstrap_teacher', 'restore_teacher', 'soft_delete_teacher'].includes(name)) {
      if (name === 'soft_delete_teacher') saves.deletedAt = new Date().toISOString();
      if (name === 'restore_teacher') saves.deletedAt = null;
      const body = JSON.stringify({ deleted_at: saves.deletedAt ?? null });
      return route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body });
    }
    const land = () => reach(route, unknown, said);
    if (!name) return (await land())();
    const [save, ...more] = savesIn({ name, body: request.postDataJSON() ?? {} });
    saves.sent.push(save, ...more);
    if (saves.onSave) return saves.onSave({ ...save, route, land });
    return (await land())();
  });
}

/** Signs in on a page, whose every request goes to the database. */
export async function signInAs(page, teacher, saves, course = null) {
  await answerPage(page, saves, course);
  await page.goto('/login.html');
  await page.getByLabel('Email').fill(teacher);
  await page.getByLabel('Password', { exact: true }).fill(SERVER.password);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

/** The made-up teacher, signed in, on the class's Gradebook. */
async function signIn(page, database, saves) {
  await signInAs(page, TEACHER, saves, database.course);
  await page.goto(`/gradebook?course=${database.course}`);
  await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
}

/** After a test: nothing the page did failed, and it asked for nothing the stand-in doesn't know. */
export async function signOut(page, testInfo) {
  const { unknown, failures, said } = failuresOf.get(page);
  await page.context().unrouteAll({ behavior: 'ignoreErrors' });
  if (testInfo.status !== testInfo.expectedStatus) console.log(`What the database answered:\n  ${said.join('\n  ')}`);
  expect(unknown, 'requests the local stand-in does not know').toEqual([]);
  expect(failures).toEqual([]);
}

export const test = base.extend({
  database: async ({}, use) => {
    const database = await openDatabase();
    // A run that stopped half way can leave the class without its assessment.
    for (const { id } of await database.call('list_deleted_assessments', { p_course_id: database.course }))
      await database.call('restore_assessment', { p_id: id });
    await use(database);
  },

  /** Every save the page sent, oldest first ({ name, body }), and `onSave`: what a test does with one in place of
      letting it through. It is given { name, body, route, land }; `land` takes the save to the database, and answers
      with what tells the page so. */
  saves: async ({}, use) => use({ sent: [], onSave: null }),

  /** Signed in, on the class's Gradebook. */
  page: async ({ page, database, saves }, use, testInfo) => {
    await signIn(page, database, saves);
    await use(page);
    await signOut(page, testInfo);
  },

  /** Opens the same teacher's other device: a second signed-in window, with nothing kept on it yet. */
  otherDevice: async ({ browser, contextOptions, baseURL, database, saves }, use, testInfo) => {
    const opened = [];
    await use(async () => {
      const context = await browser.newContext({ ...contextOptions, baseURL, serviceWorkers: 'block' });
      const page = await context.newPage();
      opened.push(page);
      await signIn(page, database, saves);
      return page;
    });
    for (const page of opened) {
      await signOut(page, testInfo);
      await page.context().close();
    }
  },
});

export { expect };
