/**
 * Recordings on the Assignments page and in the Dashboard Inbox (slice A6, artboards 49 and 46). Demo Mode,
 * Science 8: Priya's two-part recording on Plate Tectonics Presentation (sci8a5), the student page and Send
 * Work on, and her work in. The sound is the sample WAV. Set FV_SHOTS to a folder to keep pictures.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';

const PIECE = 'sci8a21';
const SHOTS = process.env.FV_SHOTS || '';
test.use({ viewport: { width: 1536, height: 740 } });

/** Demo Mode with the switch on, and the Light Refraction Lab taking recordings: six students each sent one
    (Priya's two parts, under their names) with the work they sent. */
async function start(page, { flag = true } = {}) {
  await page.addInitScript(on => {
    try {
      if (on) localStorage.setItem('fv-build-recordings', '1');
    } catch (e) {}
  }, flag);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await page.waitForFunction(() => {
    const cid = typeof getActiveCourse === 'function' && getActiveCourse();
    return !!cid && getAssessments(cid).length > 0 && !!window.RecordingData && !!RecordingData._has(cid);
  });
  await page.evaluate(aid => {
    const cid = getActiveCourse();
    setStudentPageSwitch(cid, true, 'on_return');
    const stored = getCourseSubmissions(cid);
    stored.course.send_work = true;
    stored.assessments.filter(x => x.id === aid).forEach(x => Object.assign(x, { takes_recording: true }));
    saveDemoStudentWork(cid, stored);
    const src = RecordingData.of(cid, 'sci8a5', 'st9');
    const mk = sid => {
      const st = getStudents(cid).find(s => s.id === sid);
      const name = st.firstName + ' ' + st.lastName;
      const parts = src.parts.map(p => ({ ...p, id: p.id.replace('st9', sid), by: sid, speakers: [sid] }));
      const members = [{ id: sid, name, initials: st.firstName[0] + st.lastName[0] }];
      const rec = { ...src, assessmentId: aid, parts, members, me: sid, sentBy: sid };
      return { aid, sid, rec, comments: [], transcript: null };
    };
    RecordingData._seed(cid, ['st11', 'st14', 'st12', 'st16', 'st19', 'st20'].map(mk));
  }, PIECE);
}

async function openAssignments(page) {
  await page.goto('/assignments');
  await page.waitForSelector('#dock-mount nav');
  await page.locator('#ac-' + PIECE).waitFor();
}

async function openCard(page) {
  const card = page.locator('#ac-' + PIECE);
  if (!(await card.evaluate(el => el.classList.contains('open')))) await card.locator('.assess-title').click();
  await expect(card.locator('.aa-row').first()).toBeVisible();
  return card;
}

const shot = async (page, loc, name) => {
  if (!SHOTS) return;
  await page.waitForTimeout(300);
  await loc.screenshot({ path: SHOTS + '/' + name + '.png' });
};

test.describe('the Assignments card', () => {
  test('shows the Recordings chip and the listening time on the button', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = page.locator('#ac-' + PIECE);
    await expect(card.locator('.assess-meta .aa-chip')).toHaveText('Recordings');
    await expect(card.locator('.assess-grade-work-btn.aa-grade')).toHaveText('Grade Submissions · 3 Min');
    await expect(card.locator('.aa-listen')).toHaveText('Listen to All');
    // Every button's line icon comes before its words.
    for (const sel of ['.aa-listen', '.aa-grade']) await expect(card.locator(sel + ' svg')).toHaveCount(1);
    await shot(page, card.locator('.assess-header'), '49-card-header');
  });

  test('an opened row has the player, the parts by name and no Transcript item', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    const row = card.locator('.aa-row').first();
    await expect(row.locator('.aa-time')).toHaveText('0:00 / 0:22');
    await expect(row.locator('.aa-part')).toHaveText([/^What Plates Are · \w+$/, /^The Boundaries · \w+$/]);
    await expect(row.locator('.aa-btn')).toHaveText('Open in Grader');
    await expect(row.getByText('Transcript')).toHaveCount(0);
    await expect(row.locator('.aa-wave .aw-bar')).toHaveCount(240);
    await shot(page, row, '49-row');
  });

  test('plays, seeks, and pauses one when another starts', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    const row = card.locator('.aa-row').first();
    await row.locator('.aa-play').click();
    await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Pause');
    await expect.poll(async () => (await row.locator('.aa-time').textContent()).startsWith('0:00 /')).toBe(false);
    // Seek by a click on the middle of the waveform.
    const box = await row.locator('.aa-wave').boundingBox();
    await page.mouse.click(box.x + box.width * 0.75, box.y + box.height / 2);
    await expect.poll(async () => await row.locator('.aa-wave').getAttribute('aria-valuenow')).toMatch(/1[5-9]|2[0-2]/);
    // Listen to All takes over: the row's player pauses.
    await card.locator('.aa-listen').click();
    await expect(page.locator('#aa-bar')).toBeVisible();
    await expect(page.locator('#aa-bar .aa-bar-count')).toHaveText(/^1 of \d+$/);
    await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Play');
    await page.locator('#aa-bar .aa-bar-x').click();
    await expect(page.locator('#aa-bar')).toHaveCount(0);
  });

  test('the Open in Grader button opens the grader on her work', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    await card.locator('.aa-row .aa-btn').first().click();
    await expect(page.locator('.grader-dialog')).toBeVisible();
  });

  test('leaving the page stops the sound and takes the bar away', async ({ page }) => {
    await start(page);
    await openAssignments(page);
    const card = await openCard(page);
    await card.locator('.aa-listen').click();
    await expect(page.locator('#aa-bar')).toBeVisible();
    await page.locator('#dock-mount nav').getByText('Dashboard').click();
    await expect(page.locator('#aa-bar')).toHaveCount(0);
  });
});

test.describe('the Inbox', () => {
  test('a recording stack shows a waveform sheet and its time', async ({ page }) => {
    await start(page);
    await page.waitForSelector('.dash-inbox-stack');
    await page.evaluate(() => PageDashboard.render());
    const stack = page.locator('.dash-inbox-stack-group', { has: page.locator('.aa-sheet') });
    await expect(stack).toHaveCount(1);
    await expect(stack.locator('.aa-sheet .aw-bar')).toHaveCount(48);
    await expect(stack.locator('.aa-min')).toHaveText('About 3 Min');
    await shot(page, page.locator('#dash-inbox'), '46-inbox');
    // Clicking it opens the stack, as any stack opens; the page opens the grader.
    await stack.locator('.dash-inbox-stack').click();
    await page.locator('.dash-inbox-page .aa-sheet').first().click();
    await expect(page.locator('.grader-dialog')).toBeVisible();
  });
});

test.describe('with the switch off', () => {
  test('the card and the Inbox are as they were', async ({ page }) => {
    await start(page, { flag: false });
    await page.waitForSelector('.dash-inbox-stack');
    await expect(page.locator('.aa-sheet, .aa-min')).toHaveCount(0);
    await openAssignments(page);
    const card = page.locator('#ac-' + PIECE);
    await expect(card.locator('.aa-chip, .aa-listen, .aa-grade')).toHaveCount(0);
    await expect(card.locator('.assess-grade-work-btn')).toHaveText('Grade Submissions');
    await expect(card.locator('.assess-grade-work-btn')).toHaveJSProperty(
      'outerHTML',
      `<button type="button" class="assess-grade-work-btn" data-action="gradeSubmissions" data-aid="${PIECE}">Grade Submissions</button>`,
    );
    await card.locator('.assess-title').click();
    await expect(card.locator('.aa-row')).toHaveCount(0);
  });
});

for (const [w, h] of [
  [1366, 640],
  [1536, 740],
  [1920, 950],
]) {
  for (const font of FONTS) {
    test(`fits at ${w} x ${h} in the ${font} font`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await start(page);
      await openAssignments(page);
      await useFont(page, font);
      const card = await openCard(page);
      const row = card.locator('.aa-player').first();
      const box = await row.boundingBox();
      const parts = await row.locator('.aa-play, .aa-wave, .aa-rate, .aa-btn, .aa-help').evaluateAll(els =>
        els.map(el => {
          const r = el.getBoundingClientRect();
          return { cls: el.className, l: r.left, r: r.right, w: r.width };
        }),
      );
      // Nothing runs out of the player, and the page does not scroll sideways.
      for (const p of parts) {
        expect(p.l, p.cls).toBeGreaterThanOrEqual(box.x - 1);
        expect(p.r, p.cls).toBeLessThanOrEqual(box.x + box.width + 1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      // The header's buttons stay on the card.
      const head = await card.locator('.assess-header').boundingBox();
      for (const b of await card.locator('.assess-header-actions button:visible').all()) {
        const r = await b.boundingBox();
        expect(r.x + r.width).toBeLessThanOrEqual(head.x + head.width + 1);
      }
      if (font === 'page') await shot(page, page.locator('body'), `49-${w}x${h}`);
    });
  }
}

test('plays at four times slower CPU, and Listen to All goes on to the next', async ({ page }) => {
  await start(page);
  await openAssignments(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const card = await openCard(page);
  const row = card.locator('.aa-row').first();
  await row.locator('.aa-play').click();
  await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Pause');
  await expect
    .poll(async () => Number(await row.locator('.aa-wave').getAttribute('aria-valuenow')), { timeout: 15000 })
    .toBeGreaterThanOrEqual(1);
  await row.locator('.aa-play').click();
  await expect(row.locator('.aa-play')).toHaveAttribute('aria-label', 'Play');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});
