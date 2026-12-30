// A printed report's copy is kept as HTML, and opened again from the database. Whatever is in it can't load from another site
// or run, so nobody learns from it who was read about, and when (ui/RawHtml.tsx). Every kind of thing that could is in
// e2e/new-kept-copy-safe.spec.js, on today's layer. The new layer only.
import { ask, quoted } from './local-database.js';
import { expect, test } from './saves.js';
import { IS_NEW } from './where.js';

test.skip(!IS_NEW, 'The new layer only');

const EVIL = 'https://elsewhere.example';
const PLANTED = `<img src="${EVIL}/picture"><p style="background: url(${EVIL}/style)">x</p>
  <style>@import "${EVIL}/sheet"; div { background: url(${EVIL}/rule) }</style><iframe src="${EVIL}/page"></iframe>
  <img src="data:image/x,x" onerror="window.hasRun = 'a picture'"><script>window.hasRun = 'a script'</script>
  <details open ontoggle="window.hasRun = 'an open part'"><summary>x</summary></details>`;

test('a printed copy from the database shows the report, and nothing in it loads or runs', async ({
  page,
  database,
}) => {
  const asked = [];
  await page
    .context()
    .route(EVIL + '/**', route => (asked.push(route.request().url()), route.fulfill({ status: 204 })));
  const copies = async () => JSON.parse(await ask(`select coalesce(json_agg(id), '[]') from fv.printed`));
  const before = await copies();
  const open = async () => {
    await page.goto(`/reports?course=${database.course}&tab=progress`);
    await page.getByRole('complementary', { name: 'Student roster' }).getByRole('link', { name: 'Dev Elm' }).click();
    await expect(page.getByText('for the class, double-sided')).toBeVisible({ timeout: 30_000 });
  };
  await open();
  await page.evaluate(() => (window.print = () => dispatchEvent(new Event('afterprint'))));
  await page.locator('[data-print-button]').click();
  const box = page.getByRole('dialog', { name: 'Print Reports' });
  await box.getByRole('button', { name: /^Print \d+ Pages$/ }).click();
  await expect.poll(async () => (await copies()).length).toBe(before.length + 1);
  const [made] = (await copies()).filter(id => !before.includes(id));
  await ask(`update fv.printed set pages = ${quoted(PLANTED)} || pages where id = ${quoted(made)}`);

  await open();
  await page.locator('select[aria-label="Copy"]').selectOption({ index: 1 });
  const copy = page.locator('[data-copy]');
  await expect(copy.getByText('Dev Elm').first()).toBeVisible();
  await page.waitForTimeout(1000); // for what should not load
  expect(asked).toEqual([]);
  expect(await page.evaluate(() => window.hasRun)).toBeUndefined();
});
