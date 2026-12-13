/**
 * Work Together's data seam in the real pages, in Demo Mode (docs/plans/audio-submissions-plan.md, "The teams
 * seam"): the student page's TeamData and the teacher apps' TeamRequests load with the page, answer, and change
 * the piece's own groups so the grader's units follow. With the flag off nothing changes: the sample's Light
 * Refraction Lab keeps its one pair. No screen is drawn here; G2 and G3 build them on this seam.
 */
import { test, expect } from '@playwright/test';
import { appBooted } from './app-booted.js';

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

for (const [name, path] of [
  ['desktop', '/dashboard'],
  ['phone', '/teacher-mobile/'],
]) {
  test(`${name}: TeamRequests asks, and OK and Say No move the piece's groups`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    // On by default since Dec 1 2026: this device has Work Together off for the first half.
    await page.addInitScript(() => localStorage.setItem('fv-build-workTogether', '0'));
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    if (path !== '/dashboard') await page.goto(path);
    await page.waitForFunction(() => !!window.TeamRequests && getAssessments('sci8').length > 0, null, {
      timeout: 15000,
    });
    // Flag off: nothing asks and the piece is as seeded.
    const off = await page.evaluate(async () => ({
      asking: await TeamRequests.asking('sci8'),
      kind: getAssessments('sci8').find(a => a.id === 'sci8a21').collaboration,
    }));
    expect(off).toEqual({ asking: [], kind: 'pair' });
    await page.evaluate(ON);
    const on = await page.evaluate(async () => {
      const list = await TeamRequests.asking('sci8');
      await TeamRequests.answer('sci8', 'sci8a21', 'demo-team-2', 'no');
      const a = getAssessments('sci8').find(x => x.id === 'sci8a21');
      return { groups: list[0].groups.length, count: TeamRequests.count('sci8', 'sci8a21'), pieceGroups: a.groups };
    });
    expect(on.groups).toBe(3);
    expect(on.count).toBe(2);
    expect(on.pieceGroups).toEqual([
      ['st16', 'st17'],
      ['st9', 'st10', 'st4'],
      ['st27', 'st25', 'st12', 'st7', 'st6'],
    ]);
    expect(errors).toEqual([]);
  });
}
