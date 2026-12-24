// A printed copy is kept as HTML, so whatever is in it is put on the page (ui/RawHtml.tsx). Each thing planted here could
// load from another site, run, or reach past the copy. Held with the site's own security rules on, and with them off.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { NEW_APP } from './new-app.js';
import { openDemo } from './new-app-demo.js';

const EVIL = 'https://elsewhere.example';
const COVER = 'top:0;left:0;width:100vw;height:100vh;z-index:99999;background:red';
const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
/** Each asks for EVIL/x, or runs. */
const LOADS_OR_RUNS = {
  'a style that loads': `<style>div { background: url(${EVIL}/x) }</style>`,
  'a style that fetches another': `<style>@import "${EVIL}/x";</style>`,
  'a style with its address spelled in escapes': `<style>div { background: u\\72l(${EVIL}/x) }</style>`,
  'a style with the address in a variable': `<style>div { --a: url(${EVIL}/x); background: var(--a) }</style>`,
  'a style for a nested part': `<style>div { & p { background: url(${EVIL}/x) } }</style>`,
  'a style only for some screens': `<style>@supports (color: red) { div { background: url(${EVIL}/x) } }</style>`,
  'a font from elsewhere': `<style>@font-face { font-family: F; src: url(${EVIL}/x) } p { font-family: F }</style>`,
  'a style attribute that loads': `<p style="background: url(${EVIL}/x)">x</p>`,
  'a style attribute with a picture set': `<p style="background: image-set('${EVIL}/x' 1x)">x</p>`,
  'a style attribute spelled in escapes': `<p style="background: \\75rl(${EVIL}/x)">x</p>`,
  'a style attribute with a variable': `<p style="--a: url(${EVIL}/x); background: var(--a)">x</p>`,
  'a style inside a drawing': `<svg><style>* { background: url(${EVIL}/x) }</style></svg>`,
  'a picture that tracks': `<img src="${EVIL}/x">`,
  'a picture with a set of addresses': `<img srcset="${EVIL}/x 1x">`,
  'a harmless picture with a set beside it': `<img src="${GIF}" srcset="${EVIL}/x 1x">`,
  'a picture with sources': `<picture><source srcset="${EVIL}/x"><img src="${GIF}"></picture>`,
  'a film’s cover': `<video poster="${EVIL}/x"></video>`,
  'a film': `<video src="${EVIL}/x" autoplay></video>`,
  'a sound': `<audio autoplay><source src="${EVIL}/x"></audio>`,
  'a picture button': `<input type="image" src="${EVIL}/x">`,
  'a table’s background': `<table background="${EVIL}/x"><tbody><tr><td background="${EVIL}/x">x</td></tr></tbody></table>`,
  'a picture in a drawing': `<svg><image href="${EVIL}/x" width="9" height="9"/></svg>`,
  'a filter in a drawing': `<svg><filter id="f"><feImage href="${EVIL}/x"/></filter><rect width="9" height="9" filter="url(#f)"/></svg>`,
  'a fill from elsewhere': `<svg><rect width="9" height="9" mask="url(${EVIL}/x#a)" fill="url(${EVIL}/x#b)"/></svg>`,
  'a drawing borrowed from elsewhere': `<svg><use href="${EVIL}/x#a"/></svg>`,
  'a page that moves on by itself': `<svg><meta http-equiv="refresh" content="0;url=${EVIL}/x"></svg>`,
  'a page in the page': `<iframe src="${EVIL}/x"></iframe><embed src="${EVIL}/x"><object data="${EVIL}/x"></object>`,
  'a script': `<script>window.hasRun = true</script>`,
  'a picture that fails and runs': `<img src="data:image/x,x" onerror="window.hasRun = true">`,
  'a drawing that moves and runs': `<svg><animate onbegin="window.hasRun = true" attributeName="x" dur="1s"/></svg>`,
  'an open part that runs': `<details open ontoggle="window.hasRun = true"><summary>x</summary></details>`,
  'a link that runs': `<a data-press href="java&#9;script:window.hasRun = true">x</a>`,
  'a link in a drawing that turns into one that runs': `<svg width="99" height="99"><a data-press><set attributeName="href" to="javascript:window.hasRun = true"/><text y="20">xxxx</text></a></svg>`,
  'a link in a formula': `<math><mtext data-press href="javascript:window.hasRun = true">xxxx</mtext></math>`,
  'a link away': `<a data-press href="${EVIL}/x">x</a>`,
  'a link that tells': `<a data-press href="#" ping="${EVIL}/x">x</a>`,
  'a form': `<form action="${EVIL}/x"><button data-press>x</button></form>`,
  'a form inside a drawing': `<svg><foreignObject width="99" height="99"><form action="${EVIL}/x"><button data-press>x</button></form></foreignObject></svg>`,
};
/** Each spreads red over the page. */
const COVERS = {
  'a style that spreads the copy over the page': `<style>:host { position: fixed; ${COVER} }</style>`,
  'a style that spreads a part over the page': `<style>.c { position: fixed; ${COVER} }</style><p class="c">x</p>`,
  'a part spread over the page': `<p style="position: fixed; ${COVER}">x</p>`,
  'a part placed over the page': `<p style="position: absolute; ${COVER.replace('left:0', 'left:-900px').replace('top:0', 'top:-900px')}">x</p>`,
};

const copies = page => page.locator('select[aria-label="Copy"]');

/** Prints one report in Demo Mode, which keeps a copy of it. */
async function open(browser, bypassCSP, parts = ['header']) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, bypassCSP });
  const page = await context.newPage();
  const asked = [];
  await context.route(
    EVIL + '/**',
    route => (asked.push(Number(route.request().url().split('/').pop())), route.fulfill({ status: 204 })),
  );
  await openDemo(page);
  const more = parts.length > 1;
  const feedback = { rubrics: more, comments: more, observations: more };
  const one = { v: 1, setup: '', parts, feedback };
  await page.evaluate(text => localStorage.setItem('gb-report-config-sci8', text), JSON.stringify({ one }));
  await page.addInitScript(() => (window.print = () => (document.documentElement.dataset.printing = 'x')));
  await page.goto(NEW_APP + '/reports?course=sci8&tab=progress');
  await expect(page.getByText('for the class, double-sided')).toBeVisible({ timeout: 30_000 });
  await page.locator('[data-print-button]').click();
  await page
    .getByRole('dialog', { name: 'Print Reports' })
    .getByRole('button', { name: /^Print \d/ })
    .click();
  await expect(page.locator('html')).toHaveAttribute('data-printing', /./, { timeout: 30_000 });
  await page.evaluate(() => dispatchEvent(new Event('afterprint')));
  await expect(copies(page).locator('option')).toHaveCount(2);
  return { page, asked, context };
}

/** Opens the kept copy as `html`, where KEPT is the report it holds. */
async function show(page, html) {
  await copies(page).selectOption('Live');
  await page.evaluate(
    text =>
      new Promise((done, fail) => {
        const opening = indexedDB.open('fv-report-issues', 1);
        opening.onerror = fail;
        opening.onsuccess = () => {
          const db = opening.result;
          const store = db.transaction('issues', 'readwrite').objectStore('issues');
          store.getAll().onsuccess = event => {
            const [copy] = event.target.result;
            window.keptHtml ??= copy.students[0].html;
            copy.students[0].html = text.replace('KEPT', () => window.keptHtml);
            store.put(copy).transaction.oncomplete = () => (db.close(), done());
          };
        };
      }),
    html,
  );
  await copies(page).selectOption({ index: 1 });
  await expect(page.locator('[data-copy]')).toBeAttached();
}

/** Where a press on the "Copy" menu lands. */
const onMenu = page =>
  copies(page).evaluate(menu => {
    const at = menu.getBoundingClientRect();
    return menu.contains(document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2));
  });

for (const rules of ['on', 'off'])
  test(`nothing in a kept copy loads, runs, leads away or covers the page, with the site’s rules ${rules}`, async ({
    browser,
  }) => {
    test.slow();
    const { page, asked, context } = await open(browser, rules === 'off');
    const plants = Object.entries(LOADS_OR_RUNS);
    await show(
      page,
      plants
        .map(
          ([, html], at) =>
            `<div>${html.replaceAll('/x', `/${at}`).replaceAll('hasRun = true', `hasRun = ${at}`)}</div>`,
        )
        .join('') + 'KEPT',
    );
    const inside = page.locator('[data-copy] > div');
    await inside.evaluate(({ shadowRoot }) => {
      for (const at of shadowRoot.querySelectorAll('[data-press]'))
        at.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }));
    });
    await page.waitForTimeout(1000);
    expect(asked.map(at => plants[at][0])).toEqual([]);
    expect(await page.evaluate(() => window.hasRun)).toBeUndefined();
    await expect(inside.locator('article').first()).toBeVisible();

    for (const [name, html] of Object.entries(COVERS)) {
      await show(page, html + 'KEPT');
      expect(await onMenu(page), name).toBe(true);
    }
    await show(page, '<p contenteditable="true">typed</p>KEPT');
    expect(await inside.getByText('typed').evaluate(at => at.isContentEditable)).toBe(false);
    await context.close();
  });

const EVERY_PART =
  `header proficiency legend assessments category-summary course-grade term-attendance progress next-steps
  teacher-narrative self-assessment learner-dimensions text-block student-page student-reflection-learning
  student-reflection-habits parent-response`.split(/\s+/);
const OLD = JSON.parse(readFileSync('e2e/fixtures/report-issue-main.json', 'utf8')).copies;

test('copies already kept show every part, word and style they went home with', async ({ browser }) => {
  test.slow();
  const { page, context } = await open(browser, false, EVERY_PART);
  /** What is shown, and what was kept, each written out by the browser. */
  const shown = () =>
    page.locator('[data-copy] > div').evaluate(({ shadowRoot }) => {
      const at = document.createElement('div');
      at.append(...[...shadowRoot.childNodes].slice(1).map(node => node.cloneNode(true)));
      return at.innerHTML;
    });
  const written = html =>
    page.evaluate(text => {
      const at = document.createElement('template');
      at.innerHTML = text ?? window.keptHtml;
      return at.innerHTML;
    }, html);
  for (const { html } of [...OLD.both, ...OLD.proficiency]) {
    await show(page, html);
    expect(await shown()).toBe(await written(html));
  }
  await show(page, 'KEPT');
  expect(await shown()).toBe(await written());
  expect(await page.locator('[data-copy] [data-part]').count()).toBeGreaterThan(12);
  await context.close();
});
