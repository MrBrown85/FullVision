/**
 * Grading a recording by a group of any size (audio submissions, G4t; board 57, from boards 34 and 44). Demo Mode,
 * Science 8: Plate Tectonics Presentation is made Group work and a group's recording is set up here through
 * RecordingData's Demo store (shared/seed-recordings.js has no group yet): by default eleven parts by eight people,
 * the last of whom recorded none. Behind the build flag `recordings`. Set FV_SHOTS to a folder to keep pictures.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';

const PIECE = 'sci8a5';
const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

test.use({
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
});

/** Demo Mode with the switch on; the piece is Group work and its group's recording is seeded (one copy a member,
    as every member's row reads the group's). Answers the members' ids in the group's order. */
async function start(page, { parts = 11, people = 8, flag = true } = {}) {
  await page.addInitScript(on => {
    try {
      if (on) localStorage.setItem('fv-build-recordings', '1');
      else localStorage.removeItem('fv-build-recordings');
    } catch (e) {
      /* storage blocked */
    }
  }, flag);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(
    () => typeof RecordingData !== 'undefined' && !!getActiveCourse() && getAssessments(getActiveCourse()).length > 0,
  );
  const ids = await page.evaluate(
    ({ aid, parts, people }) => {
      const cid = getActiveCourse();
      const roster = sortStudents(getStudents(cid), 'lastName').slice(0, people);
      const members = roster.map(s => ({
        id: s.id,
        name: s.firstName + ' ' + s.lastName,
        initials: s.firstName[0] + s.lastName[0],
      }));
      // The last member recorded nothing; every fourth part has three speakers.
      const talkers = members.slice(0, Math.max(1, people - 1));
      const list = [];
      for (let i = 0; i < parts; i++) {
        const by = talkers[i % talkers.length];
        const who = i % 4 === 3 ? [0, 1, 2].map(k => talkers[(i + k) % talkers.length].id) : [by.id];
        const ms = i % 2 ? 10475 : 11753;
        list.push({
          id: 'grp-p' + i,
          name: i === 3 ? 'Interview, Part 1' : '',
          by: by.id,
          speakers: who,
          ms,
          keep: [[0, ms]],
          peaks: RecordingModel.samplePeaks(i + 3, Math.round(ms / 400)),
          mime: 'audio/wav',
          at: '2026-12-03T22:0' + (i % 10) + ':00.000Z',
          state: 'ready',
          sample: (i % 2) + 1,
        });
      }
      const rec = {
        assessmentId: aid,
        parts: list,
        members,
        me: null,
        status: 'sent',
        sentAt: '2026-12-03T22:10:00.000Z',
        sentBy: members[0].id,
        link: null,
        transcript: null,
        targetMs: null,
        targetPer: 'all',
        canUnsend: false,
        lastDevice: 'computer',
      };
      RecordingData._seed(
        cid,
        members.map(m => ({ aid, sid: m.id, rec, comments: [], transcript: null })),
      );
      // An ungraded group: Demo Mode's students each have a grade here already.
      const scores = getScores(cid);
      Object.keys(scores).forEach(sid => (scores[sid] = scores[sid].filter(e => e.assessmentId !== aid)));
      saveScores(cid, scores);
      const all = getAssessments(cid);
      const a = all.find(x => x.id === aid);
      a.collaboration = 'group';
      a.groups = [members.map(m => m.id)];
      a.gradedSeparately = [];
      saveAssessments(cid, all);
      return members.map(m => ({ id: m.id, first: m.name.split(' ')[0], name: m.name }));
    },
    { aid: PIECE, parts, people },
  );
  const out = ids.map(m => m.id);
  out.people = ids;
  return out;
}

async function openGrader(page, sid) {
  await page.goto('/gradebook');
  await page.waitForSelector('#dock-mount nav', { timeout: 10000 });
  const cell = page.locator('.gb-scores-cell[data-sid="' + sid + '"][data-aid="' + PIECE + '"]');
  await cell.scrollIntoViewIfNeeded();
  await cell.click();
  const dialog = page.locator('#grader-overlay .grader-dialog');
  await expect(dialog).toBeVisible();
  return dialog;
}

const asMs = t => t.split(':').reduce((n, x) => n * 60 + Number(x), 0) * 1000;
const clock = async dialog => asMs((await dialog.locator('[data-gra-now]').textContent()) || '0:00');

test('with the flag off the grader is as it was', async ({ page }) => {
  const ids = await start(page, { flag: false });
  const dialog = await openGrader(page, ids[0]);
  await expect(dialog.locator('.gra')).toHaveCount(0);
  await expect(dialog.locator('.gra-gh, .gra-who, .gra-all')).toHaveCount(0);
  await expect(dialog.locator('.grader-members-hint')).toContainText(
    'One grade for all 8. Change one student only when their part was different.',
  );
});

test('the layout switches at more than six parts or more than two people', async ({ page }) => {
  for (const [parts, people, group] of [
    [6, 2, false],
    [7, 2, true],
    [3, 3, true],
    [3, 2, false],
  ]) {
    const ids = await start(page, { parts, people });
    const dialog = await openGrader(page, ids[0]);
    await expect(dialog.locator('.gra-card')).toBeVisible();
    await expect(dialog.locator('.gra-gh')).toHaveCount(group ? 1 : 0);
    await expect(dialog.locator('.gra-who')).toHaveCount(group ? 1 : 0);
    await expect(dialog.locator('.gra-strip')).toHaveCount(group ? 0 : 1);
  }
});

test('the screen: header, waveform by speaker, Who Spoke and the line under the rubric (board 57)', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const ids = await start(page);
  const dialog = await openGrader(page, ids[0]);
  await expect(dialog.locator('.gra-gh-title')).toHaveText('Part 1 of 11');
  await dialog.locator('[data-gra="part"], .gra-ap').first().waitFor({ state: 'attached' });
  await dialog.locator('[data-gra-group="parts"]').click();
  await shot(page, '57-all-parts');
  await page.keyboard.press('Escape');
  await dialog.locator('.gra-ap[data-part="grp-p3"]').evaluate(el => el.click());
  await dialog
    .locator('[data-gra="part"]')
    .first()
    .evaluate(() => {});
  await expect(dialog.locator('.gra-who-row.is-speaking').first()).toBeVisible();
  await page.waitForTimeout(300);
  await shot(page, '57');
  expect(errors).toEqual([]);
});

test('the line under the rubric, Return and Change One Student keep working as they do', async ({ page }) => {
  const ids = await start(page);
  const dialog = await openGrader(page, ids[0]);
  const last = ids.people[7].first;
  await expect(dialog.locator('.grader-members-title')).toHaveText('Students in This Group');
  const hint = dialog.locator('.grader-members-hint');
  await expect(hint).toHaveText('One grade for all 8. ' + last + ' hasn’t recorded a part.');
  await expect(hint.locator('strong')).toHaveText('One grade for all 8.');
  // A new level makes a draft for the whole group: the button says how many get it.
  await dialog.locator('[data-action="graderLevel"][data-level="4"]').first().click();
  const ret = dialog.locator('.grader-return-btn');
  await expect(ret).toHaveText('Return 8');
  // Change One Student opens their own view; the recording stays, and so does the layout.
  await dialog.locator('.grader-change-one-btn').click();
  const items = dialog.locator('.grader-change-one [role="menuitem"]');
  await expect(items).toHaveCount(8);
  await items.nth(1).click();
  await expect(dialog.locator('.grader-members')).toBeHidden();
  await expect(dialog.locator('.grader-separate-line')).toContainText('Graded Separately From Group 1');
  await expect(dialog.locator('.gra-who-row')).toHaveCount(8);
  await expect(dialog.locator('.gra-gh-all')).toHaveText('All 11 Parts');
  // Back to the group, and Return goes to all of them.
  await dialog.locator('.grader-separate-line .grader-member-back').click();
  // Their own levels are replaced by the group's, which asks first (only when there is something to replace).
  const ask = page.locator('.confirm-overlay');
  if (await ask.isVisible()) await ask.getByRole('button', { name: 'Back to Group Grade' }).click();
  await expect(dialog.locator('.grader-members-hint strong')).toHaveText('One grade for all 8.');
  await expect(ret).toHaveText('Return 8');
  await dialog.locator('[data-grader-menu="return"]').click();
  await ret.click();
  await expect(dialog.locator('.grader-returned')).toBeVisible();
  await expect(page.locator('#grader-overlay')).toBeVisible();
});
