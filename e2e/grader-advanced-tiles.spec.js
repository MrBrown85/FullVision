import { test, expect } from '@playwright/test';
import { mockAuth, seedCourse, seedStudents, gotoApp, TEST_COURSE } from './helpers.js';

// The grade editor draws an Advanced Rubric as the board's compact rows:
// the checklist folds under its chip, a column of boxes under each level.
// Ticking every box of a level suggests and sets it; a level picked by hand
// stays. The grader's cards show no Suggested line (Colin, Nov 29 2026).
const RUBRIC = {
  id: 'rub-adv',
  name: 'Lab Skills Rubric',
  style: 'advanced',
  criteria: [
    {
      id: 'crit-safe',
      name: 'Safety',
      tagIds: ['QAP'],
      weight: 1,
      levels: { 4: 'Leads safe practice', 3: 'Follows every step', 2: 'Needs reminders', 1: 'Many reminders' },
      checks: [
        { id: 'k4a', level: 4, label: 'Reminds others', displayOrder: 0 },
        { id: 'k3a', level: 3, label: 'Goggles on', displayOrder: 0 },
        { id: 'k3b', level: 3, label: 'Cleans the station', displayOrder: 1 },
        { id: 'k2a', level: 2, label: 'Needs one reminder', displayOrder: 0 },
      ],
    },
  ],
};
const ASSESSMENT = {
  id: 'assess-adv',
  title: 'Density Lab',
  date: '2026-03-21',
  type: 'summative',
  tagIds: ['QAP'],
  rubricId: 'rub-adv',
  scoreMode: '',
  maxPoints: 0,
  weight: 1,
  collaboration: 'individual',
  created: new Date('2026-03-21').toISOString(),
};

test('Advanced Rubric tiles tick, suggest and keep a hand-picked level', async ({ page }) => {
  await mockAuth(page);
  await seedCourse(page);
  await seedStudents(page);
  await page.addInitScript(
    ({ rubric, assessment, cid }) => {
      localStorage.setItem('gb-rubrics-' + cid, JSON.stringify([rubric]));
      localStorage.setItem('gb-assessments-' + cid, JSON.stringify([assessment]));
    },
    { rubric: RUBRIC, assessment: ASSESSMENT, cid: TEST_COURSE.id },
  );
  await gotoApp(page, '/gradebook');
  await page.locator('[data-action="setView"][data-mode="scores"]').click();
  await page.locator('.gb-scores-cell[data-sid="stu-001"][data-aid="assess-adv"]').click();

  const crit = page.locator('#grader-overlay .grdt-crit[data-critid="crit-safe"]');
  // The checklists start open (Show); the chip folds one away and back.
  const chip = crit.locator('[data-action="graderChecks"]');
  await expect(chip).toHaveAttribute('aria-expanded', 'true');
  await expect(crit.locator('.grdr-suggested')).toHaveCount(0);
  await chip.click();
  await expect(crit.locator('.grdr-checklist')).toHaveCount(0);
  await chip.click();

  await crit.locator('input[data-checkid="k3a"]').check();
  await crit.locator('input[data-checkid="k3b"]').check();
  // The ticks still set the level they suggest; the card shows no Suggested line (Colin, Nov 29 2026).
  await expect(crit.locator('.grdl-level.is-on')).toHaveAccessibleName('Proficient');
  await expect(crit.locator('.grdl-level.is-on .lvl-code')).toHaveText('Proficient');
  await expect(crit.locator('.grdr-suggested')).toHaveCount(0);
  await expect(chip).toContainText('2');

  // A level picked by hand stays.
  await crit.locator('[data-action="graderLevel"][data-level="4"]').click();
  await expect(crit.locator('.grdl-level.is-on')).toHaveAccessibleName('Extending');
  await expect(crit.locator('.grdl-level.is-on .lvl-code')).toHaveText('Extending');
  await expect(crit.locator('.grdr-suggested')).toHaveCount(0);
  await expect(crit.locator('.rsg-checklist-col.is-chosen')).toContainText('Reminds others');
});
