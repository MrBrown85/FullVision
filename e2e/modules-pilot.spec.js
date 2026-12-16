/**
 * The modules pilot (docs/plans/es-modules-plan.md, slice 2): shared/html.js is a module tag on the four pages that
 * load it, and teacher/dash-bulletins-strip.js a module that imports esc. Served through the production edge function
 * (scripts/e2e-server.mjs), so the live site's nonce CSP applies. On each page: nothing is refused by the CSP, no
 * script error, the module tag carries the nonce, and the globals the classic files read are the module's own exports
 * (one module, run once, whether a tag or an import asked for it). Since slice 10's first part, the build gives each
 * page a <link rel="modulepreload"> for every module it runs (scripts/modulepreload.mjs): each module tag has one, and
 * the browser fetches each module once, from the preload, not again for the tag.
 */
import { test, expect } from '@playwright/test';
import { cancelledSwLoad } from './webkit-sw-cancel.js';
import { needsSourceFiles } from '../scripts/e2e-build.mjs';

needsSourceFiles(test, 'it reads each module tag and imports html.js by its source address');

/* A WebKit project runs only its own page's test (e2e/webkit/<project>/modules-pilot.txt). */
function onlyIn(project) {
  const name = test.info().project.name;
  test.skip(name.startsWith('webkit-') && name !== project, 'another WebKit project runs this page');
}

async function watch(page) {
  const refused = [];
  page.on('console', m => {
    if (/Content Security Policy|Refused to (load|execute)/i.test(m.text())) refused.push(m.text());
  });
  page.on('pageerror', e => cancelledSwLoad(e) || refused.push('error: ' + e.message));
  await page.addInitScript(() => {
    // The desktop loads about 500 files; the default buffer keeps 250.
    performance.setResourceTimingBufferSize(5000);
    window.__cspRefused = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__cspRefused.push(e.violatedDirective + ' ' + e.blockedURI),
    );
  });
  return refused;
}

/* Every module tag has its preload link, and no module was fetched twice: a preload the tag could not use (another
   address) shows as a second fetch. Not checked under a service worker in WebKit, which fetches each module twice
   there with or without the preload list (measured Dec 10 2026 on a build without it: one fetch past the worker,
   then one through it). */
async function expectPreloaded(page) {
  const seen = await page.evaluate(() => {
    const path = u => new URL(u, location.href).pathname;
    const links = [...document.querySelectorAll('link[rel="modulepreload"]')].map(l => path(l.href));
    const tags = [...document.querySelectorAll('script[type="module"][src]')].map(s => path(s.src));
    const entries = performance.getEntriesByType('resource');
    const fetched = entries.map(r => path(r.name));
    const fetches = l => entries.filter(r => path(r.name) === l).map(r => [r.initiatorType, Math.round(r.startTime)]);
    return {
      tags: tags.length,
      unlisted: tags.filter(t => !links.includes(t)),
      inHead: links.length === document.head.querySelectorAll('link[rel="modulepreload"]').length,
      twice: links.filter(l => fetched.filter(f => f === l).length > 1).map(l => l + ' ' + JSON.stringify(fetches(l))),
      never: links.filter(l => !fetched.includes(l)),
      workerWebKit: !!navigator.serviceWorker?.controller && !/Chrome\//.test(navigator.userAgent),
    };
  });
  expect(seen.tags).toBeGreaterThan(0);
  expect(seen.unlisted).toEqual([]);
  expect(seen.inHead).toBe(true);
  if (!seen.workerWebKit) expect(seen.twice).toEqual([]);
  expect(seen.never).toEqual([]);
}

/* `tag`: the module tag that loads html.js: since slice 10, the page's one entry (teacher-mobile/entry.js, s/entry.js,
   teacher/entry.js, shared/login-entry.js). */
async function expectModules(page, refused, { strip = false, tag = 'shared/html.js' } = {}) {
  await expectPreloaded(page);
  const seen = await page.evaluate(
    async ({ strip, tag: src }) => {
      const tag = document.querySelector(`script[type="module"][src$="${src}"]`);
      const html = await import('/shared/html.js');
      const out = {
        nonce: !!(tag && tag.nonce),
        same: window.esc === html.esc && window.icon16 === html.icon16 && window.ICON16_GRIP === html.ICON16_GRIP,
        esc: window.esc('<b>"x"</b>'),
      };
      if (strip) {
        const m = await import('/teacher/dash-bulletins-strip.js');
        out.strip = window.DashBulletinsStrip === m.DashBulletinsStrip;
        out.empty = m.DashBulletinsStrip.html('c1', { mode: 'pageoff', offered: false }, '<i>Off</i>');
      }
      return out;
    },
    { strip, tag },
  );
  expect(seen.nonce).toBe(true);
  expect(seen.same).toBe(true);
  expect(seen.esc).toBe('&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
  if (strip) {
    expect(seen.strip).toBe(true);
    expect(seen.empty).toContain('&lt;i&gt;Off&lt;/i&gt; <a role="link"');
  }
  expect(await page.evaluate(() => window.__cspRefused)).toEqual([]);
  expect(refused).toEqual([]);
}

test('sign-in: html.js is a module with the nonce, nothing refused', async ({ page }) => {
  onlyIn('webkit-teacher');
  const refused = await watch(page);
  await page.goto('/login.html');
  await expect(page.locator('#demo-mode-btn')).toBeVisible();
  await expectModules(page, refused, { tag: 'shared/login-entry.js' });
});

test('desktop: html.js and the Bulletins strip are modules, the Dashboard draws, nothing refused', async ({ page }) => {
  onlyIn('webkit-teacher');
  await page.setViewportSize({ width: 1440, height: 900 });
  const refused = await watch(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await expect(page.locator('.dash-glance')).toBeVisible();
  await expect(page.locator('.dash-bulletins-tile')).toBeVisible();
  await expectModules(page, refused, { strip: true, tag: 'teacher/entry.js' });
});

test('phone: html.js is a module through its entry, the app opens, nothing refused', async ({ browser }) => {
  onlyIn('webkit-phone');
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const refused = await watch(page);
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('#m-nav-bar-students-list .m-sync').first()).toBeVisible();
  await expectModules(page, refused, { tag: 'teacher-mobile/entry.js' });
  await context.close();
});

test('student page: html.js is a module through its entry, the card page draws, nothing refused', async ({ page }) => {
  onlyIn('webkit-student');
  const refused = await watch(page);
  await page.goto('/s/#demo');
  await expect(page.getByRole('heading', { name: 'Hi Cece!' })).toBeVisible();
  await expectModules(page, refused, { tag: 's/entry.js' });
});
