/**
 * Add Work on the phone (S7-F3) and a student's To Grade list and the Grade
 * tab's count (S7-F4): Demo Mode, Science 8, Cell Microscope Lab, 375 x 812.
 * A real JPEG goes through the camera's file input, is shrunk in the browser
 * (shared/photo-shrink.js) and kept on the phone (shared/photo-queue.js,
 * IndexedDB); nothing is sent.
 */
import { test, expect } from '@playwright/test';
import { dropSampleQuizzes } from './demo-quizzes.js';
import path from 'path';
import { pagesPdf, lockedPdf } from '../tests/fixtures/pdf-fixtures.mjs';
import { jumpTo } from './phone-jump.js';

test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

const LAB = 'sci8a1';
const SHOTS = process.env.FV_SHOTS || '';
const PHOTO = path.resolve(__dirname, '../assets/sample-work/cell-lab-cece-1.jpg');
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

async function openPhone(page, { on = true, clear = [] } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html');
  await page.locator('#demo-mode-btn').click();
  await page.waitForURL(/teacher-mobile\//);
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(
    async ({ on, clear, LAB }) => {
      const cid = getActiveCourse();
      const a = getAssessments(cid).find(x => x.id === LAB);
      // Demo Mode starts with the Student Page on. It is turned off while the sample is set up, so
      // taking a grade off is not a Draft, and turned on again below where the test asks for it.
      setStudentPageSwitch(cid, false);
      // The sample Lab has every grade returned; the students who sent nothing
      // get theirs taken off too, so they are Not In (GraderWork's count).
      const sentNothing = getStudents(cid)
        .map(s => s.id)
        .filter(sid => !getStudentSubmission(cid, sid, LAB) && clear.indexOf(sid) < 0);
      clear.concat(sentNothing).forEach(sid => {
        const keys = [...new Set((getScores(cid)[sid] || []).filter(e => e.assessmentId === LAB).map(e => e.tagId))];
        Grader.setOverallComment(cid, sid, LAB, '');
        getRubricCheckIds(cid, sid, LAB).forEach(id => Grader.setTick(cid, sid, LAB, id, false));
        if (keys.length) Grader.clearScore(cid, getScores(cid), sid, a, keys);
      });
      // The sample's Light Refraction Lab has work waiting too (ruling 115):
      // it gets an Overall Comment here, with the switch off (no draft), so
      // only this test's own work waits.
      // The groups asking and the two pieces with recordings waiting, which Demo Mode holds since recordings and Work
      // Together went on by default (Dec 1 2026), are set aside the same way: No to the groups, a comment on the work.
      for (const piece of await TeamRequests.asking(cid))
        for (const g of piece.groups) await TeamRequests.answer(cid, piece.assessmentId, g.id, 'no', g.askedAt);
      getStudents(cid).forEach(s => {
        ['sci8a21', 'sci8a22', 'sci8a23'].forEach(aid => {
          if (groupWorkIn(cid, s.id, aid)) Grader.setOverallComment(cid, s.id, aid, 'Seen.');
        });
      });
      if (on) {
        setStudentPageSwitch(cid, true, 'on_return');
        const work = getCourseSubmissions(cid);
        work.course.send_work = true;
        saveDemoStudentWork(cid, work);
      }
    },
    { on, clear, LAB },
  );
  // The phone counts the sample quizzes in To Grade since G8 (teacher-mobile/grade-quiz.js); they have their own specs.
  await dropSampleQuizzes(page);
  await page.reload();
  await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
}

async function openLab(page) {
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await expect(page.locator('#m-screen-grade-picker')).toBeVisible();
  await page.locator('.m-seg-btn[data-val="all"]').click();
  await page.locator('#m-grade-list .m-tg-row[data-aid="' + LAB + '"]').click();
  await expect(page.locator('#m-screen-grade-swiper')).toBeVisible();
}

const notIn = page =>
  page.evaluate(
    LAB =>
      MGradePhotos.notIn(
        'sci8',
        getAssessments('sci8').find(a => a.id === LAB),
      ),
    LAB,
  );
const fullName = (page, sid) => page.evaluate(sid => displayName(getStudents('sci8').find(s => s.id === sid)), sid);

test('Add Work from a not-in card: a photo, Save and Next, then the work is on the card', async ({ page }) => {
  await openPhone(page);
  await openLab(page);
  const pile = await notIn(page);
  const sid = pile[0];
  await jumpTo(page, sid);
  const card = page.locator('.m-swiper-card[data-sid="' + sid + '"]');
  const add = card.locator('[data-action="m-add-work"]');
  await expect(add).toBeInViewport();
  await expect(card.locator('.m-work-notin-title')).toHaveText('Nothing Handed In');
  // No line about photo sizes under it.
  await expect(card.locator('.m-work-add-hint')).toHaveCount(0);
  await shot(page, 'S7-F3-add-work-for-student');

  await add.click();
  const screen = page.locator('#m-addwork');
  await expect(screen.locator('.m-addwork-name')).toHaveText(await fullName(page, sid));
  await expect(screen.locator('.m-addwork-count')).toHaveText('1 of ' + pile.length);
  await expect(screen.locator('.m-addwork-save')).toBeDisabled();
  await screen.locator('.m-addwork-input').setInputFiles(PHOTO);
  await expect(screen.locator('.m-addwork-taken img')).toHaveCount(1);
  await expect(screen.locator('.m-addwork-taken img')).toHaveAttribute('src', /^blob:/);
  await expect(screen.locator('.m-addwork-save')).toBeEnabled();
  await expect(screen.locator('.m-addwork-save')).toHaveText(/^Save and Next: /);
  await shot(page, 'S7-F3-add-work-next-student');

  await screen.locator('.m-addwork-save').click();
  await expect(screen.locator('.m-addwork-name')).toHaveText(await fullName(page, pile[1]));
  await expect(screen.locator('.m-addwork-count')).toHaveText('2 of ' + pile.length);
  const filed = await page.evaluate(({ sid, LAB }) => getStudentSubmission('sci8', sid, LAB), { sid, LAB });
  expect(filed).toMatchObject({ sent_by: 'teacher', on_paper: false });
  expect(filed.files).toHaveLength(1);
  expect(filed.files[0].bytes).toBeLessThanOrEqual(2 * 1000 * 1000);
  // Kept on the phone, never sent.
  const kept = await page.evaluate(async () => {
    await PhotoQueue.ready();
    const sent = (await PhotoQueue.send()).sent;
    return { sent, waiting: PhotoQueue.pages().length };
  });
  expect(kept).toEqual({ sent: 0, waiting: 1 });

  await screen.locator('[data-aw="close"]').click();
  await expect(screen).toHaveCount(0);
  // The card now shows the work, its photo read back from the phone.
  await expect(card.locator('[data-action="m-add-work"]')).toHaveCount(0);
  await expect(card.locator('.m-work-page img')).toHaveAttribute('src', /^blob:/);
});

test('the student card’s To Grade list, the red count, and Add Work, Then Grade It', async ({ page }) => {
  await openPhone(page, { clear: ['st2'] });
  const badge = page.locator('.m-tab-item[data-tab="grade"] .m-tab-badge');
  await expect(badge).toHaveText('1');
  // Noor's card: her lab waits to grade.
  await page.locator('.m-card-stack-item[data-depth="0"] .m-sc-who').click();
  const row = await page.evaluate(() =>
    sortStudents(getStudents('sci8').slice(), 'alpha').findIndex(s => s.id === 'st2'),
  );
  await page.locator('[data-action="m-jump-student"]').nth(row).click();
  const top = page.locator('.m-card-stack-item[data-depth="0"]');
  const list = top.locator('.m-scard-tograde');
  await expect(list.locator('.m-scard-return-head')).toHaveText('To Grade');
  const gradeRow = list.locator('.m-scard-tograde-row[data-action="m-assess-grade"]').first();
  await expect(gradeRow.locator('.m-scard-return-sub')).toHaveText(/^Sent .+ · 2 photos$/);
  await expect(gradeRow.locator('.m-scard-tograde-act')).toHaveText('Grade');
  await expect(page.locator('[data-action="m-jump-student"]').first()).toBeHidden();
  await expect(list).toBeInViewport();
  await shot(page, 'S7-F4-student-card-to-grade');

  // To Grade is the card's: the profile does not carry it.
  await top.locator('.m-sc-profile').click();
  await expect(page.locator('#m-screen-student-detail .m-sp-name')).toBeVisible();
  await expect(page.locator('#m-screen-student-detail .m-scard-tograde')).toHaveCount(0);
  // The screen under goes once the slide is done; Back before that would leave it hidden.
  await expect(page.locator('#m-screen-students-list')).toBeHidden();
  await page.locator('#m-screen-student-detail .m-nav-bar-back').click();

  // Grade opens the grader on Noor's work only, a tab for each piece, the lab first.
  const pieces = await list.locator('.m-scard-tograde-row').count();
  await list.locator('.m-scard-tograde-row[data-action="m-assess-grade"][data-aid="' + LAB + '"]').click();
  const grader = page.locator('#m-screen-grade-swiper');
  await expect(grader).toBeVisible();
  const noor = await fullName(page, 'st2');
  const first = noor.split(' ')[0];
  // Back is the chevron alone, named for the student; the bar names them and counts nothing.
  await expect(page.locator('#m-nav-bar-grade-swiper .m-nav-bar-back')).toHaveAttribute('aria-label', first);
  await expect(page.locator('#m-nav-bar-grade-swiper')).toContainText(noor);
  await expect(page.locator('#m-nav-bar-grade-swiper')).not.toContainText(' of ' + pieces);
  const tabs = grader.locator('.m-work-tabs [role="tab"]');
  await expect(tabs).toHaveCount(pieces);
  await expect(tabs.first()).toHaveText('Cell Microscope Lab');
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await expect(grader.locator('.m-swiper-card')).toHaveCount(1);
  await expect(grader.locator('#m-grade-progress')).toBeHidden();
  await expect(grader.locator('.m-swiper-card .m-work-count')).toHaveText('1 of 2');
  await shot(page, 'S7-F4-grader-one-student');
  if (pieces > 1) {
    // A tab shows that piece in place.
    await tabs.nth(1).click();
    await expect(grader.locator('.m-work-tab-on')).toHaveCount(1);
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(grader.locator('.m-swiper-card [data-action="m-add-work"]')).toBeVisible();
  }
  // Back goes back to Noor.
  await page.locator('#m-nav-bar-grade-swiper .m-nav-bar-back').click();
  await expect(page.locator('#m-screen-student-detail')).toBeVisible();
});

test('Reset Demo Data deletes the photos a teacher added on the phone', async ({ page }) => {
  await openPhone(page);
  const sid = (await notIn(page))[0];
  // Add Work keeps its photos in the photo queue (IndexedDB), not in the class data.
  const kept = await page.evaluate(
    async ({ sid, LAB }) => {
      const b = new Blob([new Uint8Array([255, 216, 255, 224])], { type: 'image/jpeg' });
      const res = await addStudentWorkPages('sci8', sid, LAB, [
        { blob: b, thumb: b, hash: 'a'.repeat(64), width: 10, height: 10 },
      ]);
      await PhotoQueue.ready();
      return { result: res.result, queued: PhotoQueue.stats().queued };
    },
    { sid, LAB },
  );
  expect(kept).toEqual({ result: 'sent', queued: 1 });

  await page.locator('.m-screen .m-tabbar-demo').click();
  const sheet = page.locator('#m-sheet-container .m-sheet.m-sheet-visible');
  await sheet.getByRole('button', { name: 'Reset Demo Data' }).click();
  // The reset reloads the page once the photos are gone.
  const reloaded = page.waitForEvent('load');
  await sheet.getByRole('button', { name: 'Reset', exact: true }).click();
  await reloaded;
  await expect(page.locator('.m-card-stack-item').first()).toBeVisible();
  const left = await page.evaluate(async () => {
    await PhotoQueue.ready();
    return { queued: PhotoQueue.stats().queued, rows: (await PhotoQueue.indexedDbStore().list()).length };
  });
  expect(left).toEqual({ queued: 0, rows: 0 });
});

test('Grade From Paper on a not-in card: Set Logan To, a level, then Handed in on paper', async ({ page }) => {
  await openPhone(page);
  const sid = (await notIn(page))[0];
  await page.evaluate(
    ({ sid, LAB }) => {
      const a = getAssessments('sci8').find(x => x.id === LAB);
      const keys = [...new Set((getScores('sci8')[sid] || []).filter(e => e.assessmentId === LAB).map(e => e.tagId))];
      Grader.setOverallComment('sci8', sid, LAB, '');
      getRubricCheckIds('sci8', sid, LAB).forEach(id => Grader.setTick('sci8', sid, LAB, id, false));
      if (keys.length) Grader.clearScore('sci8', getScores('sci8'), sid, a, keys);
    },
    { sid, LAB },
  );
  await openLab(page);
  await jumpTo(page, sid);
  const card = page.locator('.m-swiper-card[data-sid="' + sid + '"]');
  const first = await page.evaluate(sid => displayNameFirst(getStudents('sci8').find(s => s.id === sid)), sid);
  await expect(card.locator('.m-work-paper-head')).toHaveText('Grade From Paper');
  const setTo = card.locator('[data-action="m-work-setto-menu"]');
  await expect(setTo).toHaveText('Set ' + first + ' To');
  await setTo.scrollIntoViewIfNeeded();
  await shot(page, 'S7-F3-grade-from-paper');
  await setTo.click();
  const sheet = page.locator('#m-sheet-container .m-setto-menu');
  await expect(sheet.locator('.m-tg-menu-name')).toHaveText('Set ' + first + ' To');
  await expect(sheet.locator('[data-action="m-work-setto"]')).toHaveCount(4);
  await shot(page, 'S7-F3-set-to-sheet');
  await sheet.locator('[data-action="m-work-setto"][data-level="3"]').click();
  await expect(page.locator('#m-toast')).toContainText(first + ' set to Proficient');
  await expect(card.locator('.m-work-onpaper')).toHaveText('Handed in on paper');
  const levels = await page.evaluate(
    ({ sid, LAB }) =>
      (getScores('sci8')[sid] || []).filter(e => e.assessmentId === LAB && e.score > 0).map(e => e.score),
    { sid, LAB },
  );
  expect(levels.length).toBeGreaterThan(0);
  expect(levels.every(l => l === 3)).toBe(true);
  await expect(page.locator('#m-sheet-container .m-sheet')).toHaveCount(0);
  await shot(page, 'S7-F3-set-to-done');
});

test('Add Work takes a PDF: each page becomes a photo; a locked PDF says so', async ({ page }) => {
  await openPhone(page);
  await openLab(page);
  const sid = (await notIn(page))[0];
  await jumpTo(page, sid);
  await page.locator('.m-swiper-card[data-sid="' + sid + '"] [data-action="m-add-work"]').click();
  const screen = page.locator('#m-addwork');
  await screen
    .locator('.m-addwork-input')
    .setInputFiles({ name: 'locked.pdf', mimeType: 'application/pdf', buffer: Buffer.from(lockedPdf()) });
  await expect(screen.locator('.m-addwork-msg')).toHaveText(
    'This PDF has a password. Save a copy without one, then choose it.',
  );
  await expect(screen.locator('.m-addwork-taken')).toHaveCount(0);
  await screen
    .locator('.m-addwork-input')
    .setInputFiles({ name: 'work.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pagesPdf(2)) });
  await expect(screen.locator('.m-addwork-taken img')).toHaveCount(2);
  await expect(screen.locator('.m-addwork-msg')).toHaveText('');
  await shot(page, 'S7-F3-add-work-pdf');
  await screen.locator('.m-addwork-save').click();
  await expect(screen.locator('.m-addwork-count')).toHaveText(/^2 of /);
  const files = await page.evaluate(({ sid, LAB }) => getStudentSubmission('sci8', sid, LAB).files, { sid, LAB });
  expect(files).toHaveLength(2);
  files.forEach(f => expect(f.bytes).toBeLessThanOrEqual(2 * 1000 * 1000));
});
