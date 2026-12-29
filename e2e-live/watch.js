// What both checks of the deployed site share: which app it serves, and what no page of it may do.
import { expect } from '@playwright/test';

/** Whether fullvision.ca serves the new app (scripts/build-new-site.sh) or the one before it, which can be put back. */
export async function servesNewApp(baseURL) {
  const page = await fetch(new URL('/login.html', baseURL));
  return (await page.text()).includes('<div id="root">');
}

/** Adds to `problems` what no release may ship: a page error, a policy violation, a same-origin 404 or 5xx.
    @param {import('@playwright/test').BrowserContext} ctx @param {string} origin @param {string[]} problems */
export async function watch(ctx, origin, problems) {
  await ctx.exposeFunction('__fvViolation', text => problems.push('policy violation: ' + text));
  await ctx.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', e => {
      // @ts-ignore: the binding is added by the test
      window.__fvViolation(`${e.violatedDirective} blocked ${e.blockedURI} on ${location.pathname}`);
    });
  });
  ctx.on('page', p => {
    p.on('pageerror', e => problems.push('page error: ' + String(e).split('\n')[0]));
    p.on('response', r => {
      const status = r.status();
      if (r.url().startsWith(origin) && (status === 404 || status >= 500)) problems.push(`${status} ${r.url()}`);
    });
  });
}

/** The sign-in page over HTTPS, with a policy that names every host exactly. */
export async function signInPageIsStrict(page, baseURL) {
  expect(baseURL).toMatch(/^https:/);
  const res = await page.goto('/login.html');
  expect(res.status()).toBe(200);
  const csp = res.headers()['content-security-policy'] || '';
  expect(csp, 'a Content-Security-Policy header').not.toBe('');
  const directive = name =>
    (
      csp
        .split(';')
        .map(d => d.trim().split(/\s+/))
        .find(d => d[0] === name) || []
    ).slice(1);
  expect(directive('default-src')).toEqual(["'self'"]);
  // The hosts are named exactly (PR 2586): a wildcard host would let any subdomain of it run script or take data.
  for (const name of ['script-src', 'connect-src']) {
    const wild = directive(name).filter(source => /(^|:\/\/)\*/.test(source));
    expect(wild, `${name} names no wildcard host`).toEqual([]);
  }
}

/** The student page asks for a card, and the live function answers that this one is unknown. */
export async function studentPageAnswers(browser, baseURL, problems) {
  const student = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
  try {
    await watch(student, new URL(baseURL).origin, problems);
    const s = await student.newPage();
    await s.goto('/s/');
    const code = s.getByLabel('Type the code on your card');
    await expect(code).toBeVisible();
    await code.fill('ZZZZ-ZZZZ');
    const answered = s.waitForResponse(r => r.url().includes('/functions/v1/student-submit'));
    await s.getByRole('button', { name: 'Open' }).click();
    const res = await answered;
    expect((await res.json()).error, 'the function names the card as not found').toBe('not_found');
    await expect(s.locator('body')).toContainText('This code was not recognized');
  } finally {
    await student.close();
  }
}
