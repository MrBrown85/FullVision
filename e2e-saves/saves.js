// What every save test starts from: the made-up teacher signed in to the new web app, and the database to read back from.
// The app's own screens make every request, and `rows` reads what was stored as that teacher, never from the page.
import { expect, test as base } from '@playwright/test';
import { answerFor } from './local-api.js';
import { TEACHER, whereToSave } from './where.js';

const where = whereToSave(process.env);
const CLASS = 'Science 8 Saves';

/** One request to the database, from here and not from the page. */
async function ask(method, path, { token = where.key, body } = {}) {
  const url = where.url + path;
  const headers = { apikey: where.key, authorization: `Bearer ${token}`, 'content-type': 'application/json' };
  const text = body ? JSON.stringify(body) : null;
  if (where.isLocal) {
    const unknown = what => {
      throw new Error(`The local stand-in does not know ${what}`);
    };
    return answerFor(where, { method, url, headers, body: text }, unknown);
  }
  const reply = await fetch(url, { method, headers, body: text });
  const said = await reply.text();
  return { status: reply.status, body: said ? JSON.parse(said) : null };
}

/** The database as the teacher sees it. */
async function openDatabase() {
  const { password } = where;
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
  const call = (name, args) => good('POST', `/rest/v1/rpc/${name}`, args);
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
    /** A student's place in the class, by their first name. */
    student: async first => {
      const { id } = await only('student', { first_name: first });
      return (await only('enrollment', { course_id: course, student_id: id })).id;
    },
  };
}

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': '*',
};

/** Sends a request of the page's on, and answers the page with what the database said. */
async function reach(route, unknown, said) {
  const request = route.request();
  if (request.failure()) return () => {}; // the page gave it up while a test held it
  if (!where.isLocal) {
    const response = await route.fetch();
    said.push(`${response.status()} ${new URL(request.url()).pathname}`);
    return () => route.fulfill({ response });
  }
  const asked = { method: request.method(), url: request.url(), headers: await request.allHeaders() };
  const { status, body } = await answerFor(where, { ...asked, body: request.postData() }, x => unknown.push(x));
  said.push(`${status} ${new URL(request.url()).pathname} ${status < 300 ? '' : JSON.stringify(body)}`);
  const text = status === 204 ? '' : JSON.stringify(body);
  return () => route.fulfill({ status, headers: CORS, contentType: 'application/json', body: text });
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
  page: async ({ page, context, database, saves }, use, testInfo) => {
    const [unknown, failures, said] = [[], [], []];
    page.on('pageerror', error => failures.push(error.message));
    if (where.isLocal) await context.routeWebSocket(/local-saves\.test/, () => {}); // word of other devices: none comes
    await context.route(where.url + '/**', async route => {
      const request = route.request();
      if (request.method() === 'OPTIONS')
        return where.isLocal ? route.fulfill({ status: 204, headers: CORS }) : route.continue();
      const [, name] = /\/rest\/v1\/rpc\/(\w+)$/.exec(new URL(request.url()).pathname) ?? [];
      const land = () => reach(route, unknown, said);
      if (!name) return (await land())();
      const save = { name, body: request.postDataJSON() ?? {} };
      saves.sent.push(save);
      if (saves.onSave) return saves.onSave({ ...save, route, land });
      return (await land())();
    });
    await page.goto('/login.html');
    await page.getByLabel('Email').fill(TEACHER);
    await page.getByLabel('Password', { exact: true }).fill(where.password);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await page.goto(`/gradebook?course=${database.course}`);
    await expect(page.getByRole('grid', { name: 'Scores' })).toBeVisible();
    await use(page);
    await context.unrouteAll({ behavior: 'ignoreErrors' });
    if (testInfo.status !== testInfo.expectedStatus) console.log(`What the database answered:\n  ${said.join('\n  ')}`);
    expect(unknown, 'requests the local stand-in does not know').toEqual([]);
    expect(failures).toEqual([]);
  },
});

export { expect };
