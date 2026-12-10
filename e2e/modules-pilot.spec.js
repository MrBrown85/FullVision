/**
 * The modules pilot (docs/plans/es-modules-plan.md, slice 2): shared/html.js is a module tag on the four pages that
 * load it, and teacher/dash-bulletins-strip.js a module that imports esc. Served through the production edge function
 * (scripts/e2e-server.mjs), so the live site's nonce CSP applies. On each page: nothing is refused by the CSP, no
 * script error, the module tag carries the nonce, and the globals the classic files read are the module's own exports
 * (one module, run once, whether a tag or an import asked for it).
 */
import { test, expect } from '@playwright/test';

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
  page.on('pageerror', e => refused.push('error: ' + e.message));
  await page.addInitScript(() => {
    window.__cspRefused = [];
    document.addEventListener('securitypolicyviolation', e =>
      window.__cspRefused.push(e.violatedDirective + ' ' + e.blockedURI),
    );
  });
  return refused;
}

async function expectModules(page, refused, { strip = false } = {}) {
  const seen = await page.evaluate(async strip => {
    const tag = document.querySelector('script[type="module"][src$="shared/html.js"]');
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
  }, strip);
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
  await expectModules(page, refused);
});

test('desktop: html.js and the Bulletins strip are modules, the Dashboard draws, nothing refused', async ({ page }) => {
  onlyIn('webkit-teacher');
  await page.setViewportSize({ width: 1440, height: 900 });
  const refused = await watch(page);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await expect(page.locator('.dash-glance')).toBeVisible();
  await expect(page.locator('.dash-bulletins-tile')).toBeVisible();
  await expectModules(page, refused, { strip: true });
});

test('phone: html.js is a module, the app opens, nothing refused', async ({ browser }) => {
  onlyIn('webkit-phone');
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const refused = await watch(page);
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await expect(page.locator('#m-nav-bar-students-list .m-sync').first()).toBeVisible();
  await expectModules(page, refused);
  await context.close();
});

test('student page: html.js is a module, the card page draws, nothing refused', async ({ page }) => {
  onlyIn('webkit-student');
  const refused = await watch(page);
  await page.goto('/s/#demo');
  await expect(page.getByRole('heading', { name: 'Hi Cece!' })).toBeVisible();
  await expectModules(page, refused);
});
