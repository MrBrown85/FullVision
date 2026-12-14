import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

/* Group work graded two ways, G1 (docs/plans/graded-for-plan.md): the data layer only, no screen sets the rows.
   Demo Mode, Science 8: the Science Fair Proposal (a rubric) is made Group work with three groups of four, and its
   rubric cut to two criteria. The second is set to Each Student through the data function. Grading the group in
   the real grader copies the first criterion to every member and leaves each member's second criterion alone. */

test.use({ viewport: { width: 1440, height: 1000 } });

async function setUp(page) {
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/\/dashboard/);
  await appBooted(page);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  const info = await page.evaluate(() => {
    const list = getAssessments('sci8');
    const a = list.find(x => x.title === 'Science Fair Proposal');
    const rubrics = getRubrics('sci8');
    const rubric = rubrics.find(r => r.id === a.rubricId);
    rubric.criteria = rubric.criteria.slice(0, 2);
    saveRubrics('sci8', rubrics);
    // An ungraded group: Demo Mode's students each have their own grade here.
    const sc = getScores('sci8');
    Object.keys(sc).forEach(sid => (sc[sid] = sc[sid].filter(e => e.assessmentId !== a.id)));
    saveScores('sci8', sc);
    const ids = sortStudents(getStudents('sci8'), 'lastName').map(s => s.id);
    a.collaboration = 'group';
    a.groups = [ids.slice(0, 4), ids.slice(4, 8), ids.slice(8, 12)];
    saveAssessments('sci8', list);
    const [group, own] = rubric.criteria.map(c => c.id);
    return { aid: a.id, ids, group, own, set: setRowForEachStudent('sci8', a.id, own, true) };
  });
  expect(info.set).toBe(true);
  await page.goto('/gradebook?course=sci8');
  await appBooted(page);
  return info;
}

const levelOn = (page, info, sid, crit) =>
  page.evaluate(
    ({ aid, sid, crit }) =>
      ((getScores('sci8')[sid] || []).find(e => e.assessmentId === aid && e.tagId === crit) || {}).score || 0,
    { aid: info.aid, sid, crit },
  );

test("grading the group copies the group's criterion, never a member's own", async ({ page }) => {
  const info = await setUp(page);
  await page.locator(`.gb-scores-cell[data-sid="${info.ids[0]}"][data-aid="${info.aid}"]`).click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.grader-student')).toHaveText('Group 1');

  await dialog.locator(`[data-action="graderLevel"][data-critid="${info.group}"][data-level="4"]`).click();
  // The Each Student criterion is a grid, a line per member (G3): the first member's Developing.
  await dialog
    .locator(`.gf-line[data-sid="${info.ids[0]}"][data-row="${info.own}"] [data-gr="level"][data-level="2"]`)
    .click();

  // The group's criterion reached every member of Group 1, and no one in Group 2.
  for (const sid of info.ids.slice(0, 4)) expect(await levelOn(page, info, sid, info.group)).toBe(4);
  expect(await levelOn(page, info, info.ids[4], info.group)).toBe(0);
  // The Each Student criterion is the first member's alone.
  expect(await levelOn(page, info, info.ids[0], info.own)).toBe(2);
  for (const sid of info.ids.slice(1, 4)) expect(await levelOn(page, info, sid, info.own)).toBe(0);
  // Nobody was moved to Graded Separately.
  const separately = await page.evaluate(
    aid => getAssessments('sci8').find(a => a.id === aid).gradedSeparately || [],
    info.aid,
  );
  expect(separately).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(page.locator('#grader-overlay')).toHaveCount(0);
});
