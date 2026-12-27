// A student's own device beside the teacher's: the student page people use, signed in with a card, on the same local
// database. The page's one server function runs here as it is written (supabase/functions/student-submit), as the
// database login it has in life, so what a student may read or send is decided by the real thing.
import { randomBytes } from 'node:crypto';
import { drawCode, drawPassword, readCardKey } from '../supabase/functions/_shared/card-key.ts';
import { storageRest } from '../supabase/functions/_shared/storage-rest.ts';
import { workStore } from '../supabase/functions/_shared/work-store.ts';
import { makeHandler, REGION } from '../supabase/functions/student-submit/handler.ts';
import { serverFetch } from './files.js';
import { ask, quoted } from './local-database.js';
import { CORS, expect, openFile } from './saves.js';
import { IS_NEW, SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
/** This run's own card key: no real card opens with it. */
const made = readCardKey(randomBytes(32).toString('hex'));

/** One statement as the function's own login, with its parameters in place. */
async function call(statement, params) {
  const whole = statement.replace(/\$(\d+)/g, (_, n) => (params[n - 1] == null ? 'null' : quoted(params[n - 1])));
  return JSON.parse(await ask(`begin; set local role fv_student_submit; ${whole}; commit;`));
}

/** The files, under the names the server gives them. The new database says where each is kept. */
const files = () => {
  const store = storageRest(serverFetch, SERVER.url, 'made-up');
  const named = names => call('select student_submit.stored_as($1::text[])', [`{${names.join(',')}}`]);
  return IS_NEW ? workStore(store, named) : store;
};

/** A card for one student, as the teacher's Print Cards makes it. Answers with the code on it. */
async function giveCard(course, enrollment) {
  const cardKey = await made;
  const candidates = await Promise.all(
    [drawCode(), drawCode()].map(async code => ({
      code,
      tags: { code_hmac: await cardKey.codeTag(code), pw_hmac: await cardKey.passwordTag(code, drawPassword()) },
    })),
  );
  // An earlier test's card, which this one takes the place of.
  const old = await ask(
    `select id from public.student_card where enrollment_id = ${quoted(enrollment)} and stopped_at is null`,
  );
  const items = [{ enrollment_id: enrollment, replaces: old || null, candidates: candidates.map(({ tags }) => tags) }];
  const teacher = await ask(`select id from auth.users where email = ${quoted(TEACHER)}`);
  const answer = await ask(`begin; set local role ${IS_NEW ? 'fv_teacher_cards' : 'service_role'};
    select student_submit.issue_cards(${quoted(teacher)}, ${quoted(course)}, ${quoted(JSON.stringify(items))}, ${quoted(cardKey.id)}, gen_random_uuid()); commit;`);
  const [{ result, candidate }] = JSON.parse(answer).results;
  if (result !== 'made') throw new Error(`No card was made: ${answer}`);
  return candidates[candidate].code;
}

/** In the page: a recording goes up as bytes, since Playwright can't read a Blob that a page sends. */
function sendBytes() {
  const { send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.send = function (body) {
    if (!(body instanceof Blob)) return send.call(this, body);
    body.arrayBuffer().then(bytes => send.call(this, bytes));
  };
}

/** Opens a student's phone on their page, signed in. */
export async function openStudent(browser, database, { first, number }) {
  // What the function and the page said, for a sign-in that fails.
  const said = [];
  const handle = makeHandler({
    region: REGION,
    cardKey: await made,
    ipKey: 'made-up-for-this-computer',
    db: {
      call: (statement, params) =>
        call(statement, params).catch(error => {
          said.push(`${statement}\n  ${error.message}`);
          throw error;
        }),
    },
    store: files(),
    log: entry => said.push(JSON.stringify(entry)),
  });
  const permissions = ['microphone'];
  const context = await browser.newContext({ ...PHONE, baseURL: STUDENT_PAGE, serviceWorkers: 'block', permissions });
  await context.route(SERVER.url + '/**', async route => {
    const request = route.request();
    if (new URL(request.url()).pathname.startsWith('/storage/')) {
      if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      if (await openFile(route)) return;
    }
    const answer = await handle(
      new Request(request.url(), {
        method: request.method(),
        headers: { ...(await request.allHeaders()), origin: STUDENT_PAGE },
        body: request.postData() ?? undefined,
      }),
    );
    await route.fulfill({
      status: answer.status,
      headers: Object.fromEntries(answer.headers),
      body: await answer.text(),
    });
  });
  await context.addInitScript(sendBytes);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const code = await giveCard(database.course, await database.student(first));
  page.on('pageerror', error => said.push(error.message));
  page.on('console', word => word.type() === 'error' && said.push(word.text()));
  await page.goto(`/s/#${code}`);
  try {
    await expect(page.getByRole('heading', { name: `Is this you, ${first}?` })).toBeVisible();
    await page.getByLabel('Student Number').fill(number);
    await page.getByRole('button', { name: 'Yes' }).click();
    await expect(page.getByRole('heading', { name: 'Assignments' })).toBeAttached();
  } catch (error) {
    throw new Error(`${first} couldn’t sign in:\n${said.join('\n')}`, { cause: error });
  }
  return page;
}
