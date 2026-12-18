import { test, expect } from '@playwright/test';
import { mockAuth, seedCourse, seedStudents, gotoApp, TEST_COURSE } from './helpers.js';
import { builtFile } from '../scripts/e2e-build.mjs';

// The first time Assignments opens it loads its rubric scripts and shows a loading screen, but the
// previous page's student list stays on screen. A press on a student in that moment is kept and
// opens that student's focus card once the page is ready (issue #2115). Holding rubric-bank.js
// for 1.5 s makes the moment long enough to press in every time.
const CID = TEST_COURSE.id;
const POINTS = {
  id: 'assess-pk',
  title: 'Points Quiz',
  date: '2026-03-21',
  type: 'summative',
  tagIds: ['QAP'],
  evidenceType: '',
  notes: '',
  coreCompetencyIds: [],
  rubricId: '',
  scoreMode: 'points',
  maxPoints: 10,
  weight: 1,
  dueDate: '',
  collaboration: 'individual',
  moduleId: '',
  pairs: [],
  groups: [],
  excludedStudents: [],
  created: new Date('2026-03-21').toISOString(),
};

async function open(page) {
  // FV_CPU=5 runs the page on a CPU slowed five times (docs/testing.md, Timing).
  if (process.env.FV_CPU) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU) });
  }
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(({ list, cid }) => localStorage.setItem('gb-assessments-' + cid, JSON.stringify(list)), {
    list: [POINTS],
    cid: CID,
  });
  await page.route('**/' + builtFile('teacher/rubric-bank.ts'), async route => {
    await new Promise(r => setTimeout(r, 1500));
    await route.continue();
  });
  await gotoApp(page, '/dashboard');
  await page.evaluate(() => window.Router.navigate('/assignments'));
  // The loading screen is up and the list is still the dashboard's.
  await expect(page.locator('#main')).not.toContainText('Points Quiz');
}

const row = (page, sid) => page.locator('#gb-roster-list .student-row[data-sid="' + sid + '"]');

test('a press on a student during the first load opens that student when the page is ready', async ({ page }) => {
  await open(page);
  await row(page, 'stu-001').click();
  await expect(page.locator('#ac-assess-pk .grader-inline .grdp-input')).toBeFocused();
  await expect(row(page, 'stu-001')).toHaveClass(/selected/);
  expect(new URL(page.url()).pathname).toBe('/assignments');
});

test('two presses on the same student during the load open the card once and leave it open', async ({ page }) => {
  await open(page);
  await row(page, 'stu-001').click();
  await row(page, 'stu-001').click();
  await expect(page.locator('#ac-assess-pk .grader-inline .grdp-input')).toBeFocused();
  await page.waitForTimeout(300);
  await expect(row(page, 'stu-001')).toHaveClass(/selected/);
  await expect(page.locator('#ac-assess-pk .grader-inline .grdp-input')).toHaveCount(1);
});

test('a press on another student replaces the first; a press once ready still toggles as before', async ({ page }) => {
  await open(page);
  await row(page, 'stu-001').click();
  await row(page, 'stu-002').click();
  await expect(row(page, 'stu-002')).toHaveClass(/selected/);
  await expect(row(page, 'stu-001')).not.toHaveClass(/selected/);
  await row(page, 'stu-002').click();
  await expect(row(page, 'stu-002')).not.toHaveClass(/selected/);
});
