/**
 * Work Together's data seam in the real pages, in Demo Mode (docs/plans/audio-submissions-plan.md, "The teams
 * seam"): the student page's TeamData and the teacher apps' TeamRequests load with the page, answer, and change
 * the piece's own groups so the grader's units follow. With the flag off nothing changes: the sample's Light
 * Refraction Lab keeps its one pair. No screen is drawn here; G2 and G3 build them on this seam.
 */
import { test, expect } from '@playwright/test';

const ON = () => localStorage.setItem('fv-build-workTogether', '1');

test('student page: TeamData answers in Demo Mode', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(ON);
  await page.goto('/s/#demo-card-send');
  await page.waitForFunction(() => !!window.TeamData && !!window.TeamDataDemo);
  const got = await page.evaluate(async () => {
    TeamData.demo('started');
    const started = await TeamData.get('demo-fair');
    TeamData.demo('none');
    const joined = await TeamData.join('demo-fair', 'ktvm');
    const full = await TeamData.join('demo-poster', 'HZPN').catch(e => e.code);
    return { started: [started.code, started.members.length], joined: joined.members.length, full };
  });
  expect(got).toEqual({ started: ['KTVM', 3], joined: 3, full: 'full' });
  expect(errors).toEqual([]);
});
