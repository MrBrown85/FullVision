// A bookmark or a sent link from before October 27 2026, when the computer app wrote its page after a "#"
// (/teacher/app.html#/gradebook?course=x), opens that page with its class and student.
import { expect, test } from '@playwright/test';
import { NEW_APP, NO_WORKER } from './new-app.js';
import { openDemo } from './new-app-demo.js';
import { ONE_SITE_REDIRECTS } from '../scripts/new-app-site.mjs';

test.use(NO_WORKER); // `route` answers for the live site's redirect

const pupil = (id, firstName, lastName) => ({ id, firstName, lastName, sortName: `${lastName} ${firstName}` });
const FIRST = { id: 'one', name: 'First Class', students: [pupil('cal', 'Cal', 'Chen')] };
const SECOND = {
  id: 'two',
  name: 'Second Class',
  students: [pupil('ava', 'Ava', 'Adams'), pupil('ben', 'Ben', 'Brown')],
};

/** Demo Mode with these two classes in place of its own, the first one open. */
async function openTwoClasses(page) {
  await openDemo(page);
  await page.evaluate(
    list => {
      const courses = list.map(({ id, name }) => [id, { id, name, gradingSystem: 'proficiency' }]);
      localStorage.setItem('gb-courses', JSON.stringify(Object.fromEntries(courses)));
      localStorage.setItem('gb-config', JSON.stringify({ activeCourse: list[0].id }));
      for (const { id, students } of list) localStorage.setItem(`gb-students-${id}`, JSON.stringify(students));
    },
    [FIRST, SECOND],
  );
  await page.goto(NEW_APP + '/dashboard');
  await expect(page.getByLabel('Select course').first()).toHaveValue('one');
}

for (const [old, title, student] of [
  ['/dashboard?course=two', 'Dashboard'],
  ['/assignments?course=two', 'Assignments'],
  ['/bulletins?course=two', 'Bulletins'],
  ['/gradebook?course=two', 'Gradebook'],
  ['/observations?course=two', 'Observations'],
  ['/observations?course=two&student=ben', 'Observations', 'Ben Brown'],
  ['/student?id=ben&course=two', 'Ben Brown', 'Ben Brown'],
  ['/student?course=two&id=ben', 'Ben Brown', 'Ben Brown'],
  ['/reports?course=two', 'Reporting'],
  ['/reports?course=two&tab=questionnaire&student=ben', 'Reporting', 'Ben Brown'],
])
  test(`#${old} opens that page, on that class`, async ({ page, browserName }) => {
    await openTwoClasses(page);
    const [, to, status] = /^\/teacher\/app\.html {2}(\S+) {2}(\d+)$/m.exec(ONE_SITE_REDIRECTS);
    // Playwright can't answer with a redirect in Safari's engine, so there the page itself does what one does, which
    // is to take the "#" part along.
    const answer =
      browserName === 'webkit'
        ? { contentType: 'text/html', body: `<script>location.replace('${to}' + location.hash)</script>` }
        : { status: Number(status), headers: { location: to } };
    await page.route('**/teacher/app.html', route => route.fulfill(answer));
    await page.goto(`${NEW_APP}/teacher/app.html#${old}`);
    await expect(page).toHaveTitle(`FullVision — ${title}`);
    await expect(page).toHaveURL(url => url.pathname === old.split('?')[0] && !url.hash);
    await expect(page.getByLabel('Select course').first()).toHaveValue('two');
    if (student) await expect(page.locator('main').getByText(student).first()).toBeVisible();
  });
