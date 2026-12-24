// An error in the new web app reaches Sentry with nothing personal in it, and a page that breaks says so and leaves the
// rest working (shared/sentry-init.js, app/routes.tsx). Sentry's address is answered here: nothing leaves.
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { NEW_APP } from './new-app.js';

// The kept copy would answer for the files this file changes.
test.use({ serviceWorkers: 'block' });

const INIT = readFileSync('shared/sentry-init.js', 'utf8');
const REPORTS = new URL(/SENTRY_DSN = '([^']+)'/.exec(INIT)[1]).origin;
const roster = page => page.getByRole('complementary', { name: 'Student roster' }).getByRole('listitem');

/** The reports sent. They are off on localhost, so this turns them on. */
async function reportsFrom(page) {
  const sent = [];
  await page.route('**/shared/sentry-init.js*', route =>
    route.fulfill({
      contentType: 'text/javascript',
      body: INIT.replace('ENABLE_ON_LOCALHOST = false', 'ENABLE_ON_LOCALHOST = true'),
    }),
  );
  await page.route(REPORTS + '/**', route => {
    sent.push(route.request().postData() ?? '');
    return route.fulfill({ contentType: 'application/json', body: '{}' });
  });
  return sent;
}

/** Reporting throws as it is drawn, with a student's name and address in the message. It is a file of its own. */
const breakReporting = page =>
  page.route(/\/assets\/ReportingPage-.*\.js$/, async route => {
    const answer = await route.fetch();
    const code = await answer.text();
    const broken = code.replace(
      '`FullVision — Reporting`',
      '(()=>{throw new Error(`No mark for "Maya Okafor" maya@school.ca`)})()',
    );
    expect(broken).not.toBe(code);
    return route.fulfill({ response: answer, body: broken });
  });

test('a page that breaks says so, is reported, and leaves the rest working', async ({ page }) => {
  const blocked = [];
  page.on('console', said => /Content Security Policy/i.test(said.text()) && blocked.push(said.text()));
  const sent = await reportsFrom(page);
  await breakReporting(page);
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(roster(page)).toHaveCount(27);
  expect(sent).toEqual([]);

  await page.getByRole('link', { name: 'Reporting' }).click();
  await expect(page.getByRole('alert')).toContainText('This Page Didn’t Open');
  await expect(page.getByRole('alert')).not.toContainText('Maya');
  await expect(roster(page)).toHaveCount(27);

  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toContain('No mark for');
  expect(sent[0]).toContain('/reports');
  for (const personal of ['Maya', 'Okafor', 'maya@school.ca']) expect(sent[0]).not.toContain(personal);

  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  expect(blocked).toEqual([]);
});

test('works the same where a blocker stops the reports', async ({ page }) => {
  await reportsFrom(page);
  await page.route('**/vendor/sentry/**', route => route.abort());
  await breakReporting(page);
  await page.goto(NEW_APP + '/login.html?demo=1');
  await page.getByRole('link', { name: 'Reporting' }).click();
  await expect(page.getByRole('alert')).toContainText('This Page Didn’t Open');
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
});

test('a student who came in the wrong shape shows as a blank, and is told by the field alone', async ({ page }) => {
  const sent = await reportsFrom(page);
  await page.goto(NEW_APP + '/login.html?demo=1');
  await expect(roster(page)).toHaveCount(27);
  await page.evaluate(() => {
    const students = JSON.parse(localStorage.getItem('gb-students-sci8'));
    students[0].pronouns = { said: 'Maya Okafor' };
    localStorage.setItem('gb-students-sci8', JSON.stringify(students));
  });
  await page.reload();
  await expect(roster(page)).toHaveCount(27);
  await expect.poll(() => sent.length).toBe(1);
  expect(sent[0]).toContain('The field \\"pronouns\\" came as a set of fields, not words.');
  expect(sent[0]).not.toMatch(/Maya|Okafor/);
});
