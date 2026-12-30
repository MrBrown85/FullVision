// A PowerPoint file a student hands in as it is, when the last call gets a server fault while their phone is online: the
// page asks again by itself, and one hand-in with its file is in. The function and the database are the real ones.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { askForPhoto, saysHandedIn } from '../e2e/student-photo.js';
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { openStudent } from './student.js';
import { IS_NEW, SERVER } from './where.js';

test.skip(!IS_NEW, 'the live tables: fullvision.ca hands work in to these alone');

const SLIDES = resolve('tests/fixtures/pptx/two-slides.pptx');
const first = readFileSync(SLIDES);
/** Other slides: the same file with a comment at its end, so a whole PowerPoint file with a fingerprint of its own. */
const second = Buffer.concat([first, Buffer.from('second')]);
second.writeUInt16LE(6, first.length - 2);
const SECOND = {
  name: 'second.pptx',
  mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  buffer: second,
};
const print = bytes => createHash('sha256').update(bytes).digest('hex');

/** The fingerprint of each file handed in for a piece of work: one for each hand-in and file. */
const filesOn = async title =>
  JSON.parse(
    await ask(`select coalesce(json_agg(f.sha256), '[]')
      from fv.handin h join fv.assessment a on a.id = h.assessment_id left join fv.file f on f.handin_id = h.id and f.gone_at is null
      where a.title = ${quoted(title)} and h.gone_at is null`),
  );

const noteOn = title =>
  ask(`select h.note from fv.handin h join fv.assessment a on a.id = h.assessment_id
    where a.title = ${quoted(title)} and h.gone_at is null`);

/** Ada's phone, on a PowerPoint file just chosen, with the first `faults` finishes answered 500. `lands`: the finish
    itself goes through, and only its answer is lost. */
async function withSlides({ page, database, browser }, title, { faults, lands, note }) {
  await database.call('set_course_send_work', { p_course_id: database.course, p_patch: { send_work: true } });
  await page.reload();
  await askForPhoto(page, title, 'Class Work');
  await expect(page.getByRole('button', { name: 'All changes saved' })).toBeVisible();
  const phone = await openStudent(browser, database, { first: 'Ada', number: '9000001' });
  const asked = { start: 0, finish: 0, puts: [], faults };
  phone.on('response', r => r.request().method() === 'PUT' && asked.puts.push(r.status()));
  await phone.route(SERVER.url + '/**', async route => {
    const request = route.request();
    const name = request.method() === 'POST' ? (request.postDataJSON()?.route ?? '') : '';
    if (name === 'file-start') asked.start += 1;
    if (name !== 'file-finish' || ++asked.finish > asked.faults) return route.fallback();
    if (lands) await landed(phone, request);
    await route.fulfill({
      status: 500,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: '{"ok":false,"error":"server"}',
    });
  });
  await phone
    .getByRole('button', { name: /^Coming Up/ })
    .filter({ visible: true })
    .first()
    .click();
  await phone.getByRole('article', { name: title }).getByRole('button', { name: 'Hand In Work', exact: true }).click();
  await phone.locator('input.sp-send-input[accept*=".pptx"]').first().setInputFiles(SLIDES);
  if (note) await phone.getByLabel('Note for Your Teacher').fill(note);
  await phone.getByRole('button', { name: 'Hand In File', exact: true }).click();
  return { phone, asked };
}

/** The same finish, asked of the function and answered, from the student's own page. */
const landed = (phone, request) =>
  phone.evaluate(
    ([url, body]) =>
      fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body }).then(r => r.json()),
    [request.url(), request.postData()],
  );

for (const [what, title, lands] of [
  ['the finish fails once', 'Slides Once', false],
  ['the finish goes through and its answer is lost', 'Slides Lost', true],
])
  test(`${what}: the file is handed in once, without a press`, async ({ page, database, browser }) => {
    const { phone, asked } = await withSlides({ page, database, browser }, title, { faults: 1, lands });
    await saysHandedIn(phone);
    expect(await filesOn(title)).toEqual([print(first)]);
    expect([asked.start, asked.puts]).toEqual([1, [200]]);
    await phone.context().close();
  });

test('every try fails, then Hand In File is pressed again: the file is handed in once', async ({
  page,
  database,
  browser,
}) => {
  test.setTimeout(120_000);
  const title = 'Slides Again';
  const { phone, asked } = await withSlides({ page, database, browser }, title, { faults: 4 });
  // Four tries, with 2, 5 and 10 seconds between them.
  await expect(phone.getByText('The file was not handed in.', { exact: false })).toBeVisible({ timeout: 40_000 });
  expect(asked.finish).toBe(4);
  expect(await filesOn(title)).toEqual([]);
  await phone.getByRole('button', { name: 'Hand In File', exact: true }).click();
  await saysHandedIn(phone);
  expect(await filesOn(title)).toEqual([print(first)]);
  // The storage took it once, and said so the second time.
  expect(asked.puts).toEqual([200, 409]);
  await phone.context().close();
});

test('while the first file is being handed in, another file and a new note are not taken: what is shown is what is in', async ({
  page,
  database,
  browser,
}) => {
  const title = 'Slides Changed';
  // Two faults: time to try each change, go Back and open the piece again.
  const { phone, asked } = await withSlides({ page, database, browser }, title, { faults: 2, note: 'My slides.' });
  const card = phone.locator('.sp-wd-cant');
  const going = card.getByRole('button', { name: 'Handing In…' });
  await expect(going).toBeVisible();
  await expect.poll(() => asked.finish).toBe(1);
  const chooser = card.locator('input.sp-send-input');
  const note = phone.getByLabel('Note for Your Teacher');
  await expect(chooser).toBeDisabled();
  await expect(note).toBeDisabled();
  // A chooser the student had open already still answers.
  await phone.locator('.sp-send fieldset').evaluate(part => (part.disabled = false));
  await chooser.setInputFiles(SECOND);
  await expect(card).toContainText('two-slides.pptx');
  await phone.getByRole('button', { name: 'Back', exact: true }).click();
  await phone.getByRole('article', { name: title }).getByRole('button', { name: 'Hand In Work', exact: true }).click();
  await expect(going).toBeVisible();
  await expect(card).toContainText('two-slides.pptx');
  await expect(note).toHaveValue('My slides.');
  await saysHandedIn(phone);
  expect(await filesOn(title)).toEqual([print(first)]);
  expect(await noteOn(title)).toBe('My slides.');
  await phone.context().close();
});

test('another file chosen after every try failed: that file goes in, once', async ({ page, database, browser }) => {
  test.setTimeout(120_000);
  const title = 'Slides Swapped';
  const { phone, asked } = await withSlides({ page, database, browser }, title, { faults: 4 });
  await expect(phone.getByText('The file was not handed in.', { exact: false })).toBeVisible({ timeout: 40_000 });
  await phone.locator('.sp-wd-cant input.sp-send-input').setInputFiles(SECOND);
  await phone.getByRole('button', { name: 'Hand In File', exact: true }).click();
  await saysHandedIn(phone);
  expect(await filesOn(title)).toEqual([print(second)]);
  expect(asked.start).toBe(2);
  await phone.context().close();
});
