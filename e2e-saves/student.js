// A student's own device beside the teacher's: the student page people use, signed in with a card, on the same local
// database. The page's one server function runs here as it is written (supabase/functions/student-submit), as the
// database login it has in life, so what a student may read or send is decided by the real thing.
import { randomBytes } from 'node:crypto';
import { drawCode, drawPassword, readCardKey } from '../supabase/functions/_shared/card-key.ts';
import { makeHandler, REGION } from '../supabase/functions/student-submit/handler.ts';
import { ask, quoted } from './local-database.js';
import { expect } from './saves.js';
import { SERVER, STUDENT_PAGE, TEACHER } from './where.js';

const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
/** This run's own card key: no real card opens with it. */
const made = readCardKey(randomBytes(32).toString('hex'));

/** One statement as the function's own login, with its parameters in place. */
async function call(statement, params) {
  const whole = statement.replace(/\$(\d+)/g, (_, n) => (params[n - 1] == null ? 'null' : quoted(params[n - 1])));
  return JSON.parse(await ask(`begin; set local role fv_student_submit; ${whole}; commit;`));
}

/** A card for one student, as the teacher's Print Cards makes it. Answers with the code on it. */
async function giveCard(course, enrollment) {
  const cardKey = await made;
  const candidates = await Promise.all(
    [drawCode(), drawCode()].map(async code => ({
      code,
      tags: { code_hmac: await cardKey.codeTag(code), pw_hmac: await cardKey.passwordTag(code, drawPassword()) },
    })),
  );
  const items = [{ enrollment_id: enrollment, replaces: null, candidates: candidates.map(({ tags }) => tags) }];
  const teacher = await ask(`select id from auth.users where email = ${quoted(TEACHER)}`);
  const answer = await ask(`begin; set local role service_role;
    select student_submit.issue_cards(${quoted(teacher)}, ${quoted(course)}, ${quoted(JSON.stringify(items))}, ${quoted(cardKey.id)}, gen_random_uuid()); commit;`);
  const [{ result, candidate }] = JSON.parse(answer).results;
  if (result !== 'made') throw new Error(`No card was made: ${answer}`);
  return candidates[candidate].code;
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
    log: entry => said.push(JSON.stringify(entry)),
  });
  const context = await browser.newContext({ ...PHONE, baseURL: STUDENT_PAGE, serviceWorkers: 'block' });
  await context.route(SERVER.url + '/**', async route => {
    const request = route.request();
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
