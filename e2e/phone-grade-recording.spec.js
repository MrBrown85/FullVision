/**
 * Grading a recording on the teacher's phone (docs/plans/audio-submissions-plan.md, slice A8; artboards 61, 62
 * and 13 of the Audio Submissions Board). Demo Mode, Science 8. Ines's Light Refraction Lab, which has photos
 * sent, also has a two-part recording (the same made-up clips as Priya's in Plate Tectonics Presentation), so the
 * card shows the recording first and the photos as also sent. Behind the build flag recordings.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { settled } from './phone-jump.js';

const SHOTS = process.env.FV_SHOTS || '';
const shot = (page, name) => (SHOTS ? page.screenshot({ path: SHOTS + '/' + name + '.png' }) : null);

// FV_W=320 runs the whole file on the narrowest phone.
test.use({ viewport: { width: Number(process.env.FV_W) || 390, height: 844 }, isMobile: true, hasTouch: true });

const LIGHT = 'sci8a21';
const INES = 'st11';

// Ines's recording of Light Refraction Lab: two parts, the sample clips, one comment already at 0:06.
function addRecording() {
  const raw = localStorage.getItem('gb-student-recordings-sci8');
  const store = raw ? JSON.parse(raw) : { v: 1, items: [] };
  const priya = store.items.find(i => i.sid === 'st9').rec;
  const rec = JSON.parse(JSON.stringify(priya));
  rec.assessmentId = 'sci8a21';
  rec.members = [{ id: 'st11', name: 'Ines Larsen', initials: 'IL' }];
  rec.me = rec.sentBy = 'st11';
  rec.parts.forEach(p => {
    p.id = p.id.replace('st9', 'st11');
    p.by = 'st11';
    p.speakers = ['st11'];
  });
  store.items.push({
    aid: 'sci8a21',
    sid: 'st11',
    rec,
    comments: [{ id: 'rc-1', at: 6000, crit: null, text: 'Speak up here.' }],
    transcript: null,
  });
  localStorage.setItem('gb-student-recordings-sci8', JSON.stringify(store));
}

async function open(page, { flag = true } = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(f => localStorage.setItem('fv-build-recordings', f ? '1' : '0'), flag);
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/teacher-mobile\//, { timeout: 20000 });
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.evaluate(addRecording);
  await page.reload();
  await page.waitForFunction(() => getAssessments('sci8').length > 0);
  await page.locator('.m-tab-item[data-tab="grade"]').click();
  await page.locator('#m-grade-list .m-tg-row[data-aid="' + LIGHT + '"]').click();
  await expect(page.locator('#m-swiper')).toBeVisible();
  const idx = await page.evaluate(
    sid => [...document.querySelectorAll('#m-grade-progress .m-prog-seg')].findIndex(t => t.dataset.sid === sid),
    INES,
  );
  await page.locator('#m-nav-bar-grade-swiper .m-nav-title-btn').click();
  await page.locator('#m-sheet-container .m-roster-row[data-idx="' + idx + '"]').click();
  await expect(page.locator('#m-sheet-container .m-roster')).toHaveCount(0);
  await settled(page);
  return page.locator('#m-swiper .m-swiper-card[data-sid="' + INES + '"]');
}

test('flag off: the card is the photos and nothing else', async ({ page }) => {
  const card = await open(page, { flag: false });
  await expect(card.locator('.m-work-page').first()).toBeVisible();
  await expect(card.locator('.m-ra')).toHaveCount(0);
  await expect(card.locator('.m-ra-moments')).toHaveCount(0);
});

const state = (page, sel = '.m-ra') =>
  page.evaluate(
    s => ({
      now: document.querySelector(s + ' .m-ra-now').textContent,
      play: document.querySelector(s + ' .m-ra-play').getAttribute('aria-label'),
      speed: document.querySelector(s + ' .m-ra-speed').textContent,
      comment: document.querySelector(s + ' .m-ra-comment-text').textContent,
      ringed: [...document.querySelectorAll(s + ' .m-ra-part')].map(p => p.classList.contains('is-playing')),
    }),
    sel,
  );
const ms = page => page.evaluate(() => MGradeAudioPlayer.stateOf('sci8|sci8a21|st11').time);

test('the card for a recording (61): parts, wave, time, controls and Comment at', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const card = await open(page);
  const box = card.locator('.m-ra');
  await expect(box.locator('.m-ra-part')).toHaveCount(2);
  await expect(box.locator('.m-ra-part').first()).toContainText('1 · What Plates Are');
  await expect(box.locator('.m-ra-part').first()).toContainText('Ines · 0:11');
  await expect(box.locator('.m-ra-times')).toHaveText('0:000:22');
  await expect(box.locator('.aw-pin')).toHaveCount(1);
  await expect(box.locator('.aw-pin')).toHaveAttribute('aria-label', 'Comment at 0:06');
  await expect(box.locator('.m-ra-comment')).toHaveText('Comment at 0:00');
  // Thumb-size controls.
  for (const sel of ['.m-ra-speed', '[data-mga="back"]', '.m-ra-play', '[data-mga="fwd"]', '.m-ra-comment']) {
    const b = await box.locator(sel).boundingBox();
    expect(b.height, sel).toBeGreaterThanOrEqual(44);
    expect(b.width, sel).toBeGreaterThanOrEqual(44);
  }
  // Today's criteria and the photos still follow.
  await expect(card.locator('.m-crit-group').first()).toBeVisible();
  expect(await box.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  // The artboard: playing a little past the middle.
  const wave = await box.locator('.aw').boundingBox();
  await page.mouse.click(wave.x + wave.width * 0.55, wave.y + wave.height / 2);
  // The tap sets the time a little past the middle; playing moves it on from there. How far it gets in a few seconds
  // is the audio clock's, which a loaded machine starves (12.2 s of the 12.6 s once, with eight browsers running), so
  // the check is that it plays from where it was set: the button says Pause and the time moves on.
  await expect.poll(() => ms(page)).toBeGreaterThan(11500);
  const set = await ms(page);
  expect(set).toBeLessThan(13000);
  await box.locator('.m-ra-play').click();
  await expect(box.locator('.m-ra-play')).toHaveAttribute('aria-label', 'Pause');
  await expect.poll(() => ms(page)).toBeGreaterThan(set + 100);
  await shot(page, '61');
  expect(errors).toEqual([]);
});

// The page's CPU slowed `rate` times (GitHub's runners are several times slower than this Mac).
async function slow(page, rate) {
  if (rate <= 1) return;
  const cdp = await page.context().newCDPSession(page);
  // FV_CPU=6 runs the slowed tests slower still.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_CPU || rate) });
}

const sheet = page => page.locator('#m-sheet-container .m-ra-sheet');

test('Comment at a moment (62): nudge, About a criterion, Save, then edit and delete', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  const card = await open(page);
  const box = card.locator('.m-ra');
  await box.locator('.m-ra-comment').click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator('.m-ra-sheet-title')).toHaveText('Comment at 0:00');
  await expect(sheet(page).locator('.m-ra-hear-line')).toHaveText('Hear 0:00 to 0:00 Again');
  await expect(sheet(page).locator('.m-ra-hear-where')).toHaveText('Part 1 · What Plates Are · Ines');
  // Five seconds later, twice: the part changes at 0:11.
  await sheet(page).getByRole('button', { name: 'Later by 5 seconds' }).click();
  await sheet(page).getByRole('button', { name: 'Later by 5 seconds' }).click();
  await sheet(page).getByRole('button', { name: 'Later by 5 seconds' }).click();
  await expect(sheet(page).locator('.m-ra-sheet-title')).toHaveText('Comment at 0:15');
  await expect(sheet(page).locator('.m-ra-hear-line')).toHaveText('Hear 0:10 to 0:15 Again');
  await expect(sheet(page).locator('.m-ra-hear-where')).toHaveText('Part 2 · The Boundaries · Ines');
  await sheet(page).getByRole('button', { name: 'Earlier by 5 seconds' }).click();
  await expect(sheet(page).locator('.m-ra-sheet-title')).toHaveText('Comment at 0:10');
  // About: the card's criteria, then General.
  const chips = sheet(page).locator('.m-ra-chip');
  const names = await page.evaluate(() =>
    [...document.querySelectorAll('.m-swiper-card[data-sid="st11"] .m-crit-group .m-crit-name')].map(e =>
      e.textContent.trim(),
    ),
  );
  await expect(chips).toHaveText([...names, 'General']);
  await chips.first().click();
  await expect(chips.first()).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).locator('.m-ra-text').fill('Name the angle you measured.');
  await shot(page, '62');
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(sheet(page)).toHaveCount(0);
  // The criterion shows its marked moment, and the wave a second pin.
  const moment = card.locator('.m-crit-group').first().locator('.m-ra-moment');
  await expect(moment).toHaveText('0:10');
  await expect(box.locator('.aw-pin')).toHaveCount(2);
  const saved = await page.evaluate(() => RecordingData.comments('sci8', 'sci8a21', 'st11'));
  expect(saved.map(c => [c.at, c.text])).toEqual([
    [6000, 'Speak up here.'],
    [10000, 'Name the angle you measured.'],
  ]);
  expect(saved[1].crit).toBeTruthy();

  // Edit: the marked moment opens it again, with its words and its criterion.
  await moment.click();
  await expect(sheet(page).locator('.m-ra-text')).toHaveValue('Name the angle you measured.');
  await expect(sheet(page).locator('.m-ra-chip').first()).toHaveAttribute('aria-pressed', 'true');
  await sheet(page).locator('.m-ra-text').fill('Name the angle and its unit.');
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  expect((await page.evaluate(() => RecordingData.comments('sci8', 'sci8a21', 'st11')))[1].text).toBe(
    'Name the angle and its unit.',
  );
  // A pin on the wave opens its comment; Delete takes it away.
  await box.locator('.aw-pin').first().click();
  await expect(sheet(page).locator('.m-ra-text')).toHaveValue('Speak up here.');
  await sheet(page).getByRole('button', { name: 'Delete Comment' }).click();
  await expect(box.locator('.aw-pin')).toHaveCount(1);
  expect((await page.evaluate(() => RecordingData.comments('sci8', 'sci8a21', 'st11'))).length).toBe(1);
  expect(errors).toEqual([]);
});

test('Cancel and an empty new comment save nothing', async ({ page }) => {
  const card = await open(page);
  const box = card.locator('.m-ra');
  await box.locator('.m-ra-comment').click();
  await sheet(page).locator('.m-ra-text').fill('Not kept.');
  await sheet(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet(page)).toHaveCount(0);
  await box.locator('.m-ra-comment').click();
  await sheet(page).getByRole('button', { name: 'Save' }).click();
  await expect(sheet(page)).toHaveCount(0);
  expect((await page.evaluate(() => RecordingData.comments('sci8', 'sci8a21', 'st11'))).length).toBe(1);
});

test('a recording sent beside photos is one piece of work to grade, and the list says Recording', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const cid = 'sci8';
    const sub = getStudentSubmission(cid, 'st11', 'sci8a21');
    return {
      line: MGradePhotos.sentLine(sub, null, cid),
      ines: GraderWork.workStateOf(cid, 'sci8a21', 'st11'),
      toGrade: GraderWork.workCounts(cid, 'sci8a21').ids.tograde.includes('st11'),
      classCount: MGradePhotos.classToGrade(cid) === GraderWork.classWorkCounts(cid).tograde,
    };
  });
  expect(r.line).toMatch(/Recording · 0:22 · \d+ photos?$/);
  expect(r.ines).toBe('tograde');
  expect(r.toGrade).toBe(true);
  expect(r.classCount).toBe(true);
});

for (const rate of [1]) {
  test(`play, seek, speed and back or forward ten seconds (CPU ×${rate})`, async ({ page }) => {
    await slow(page, rate);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const card = await open(page);
    const box = card.locator('.m-ra');
    const play = box.locator('.m-ra-play');
    await play.click();
    await expect(play).toHaveAttribute('aria-label', 'Pause');
    await expect.poll(() => ms(page)).toBeGreaterThan(500);
    await expect(box.locator('.m-ra-part').first()).toHaveClass(/is-playing/);
    await expect(box.locator('.m-ra-part').first()).toContainText('Playing');
    // The playhead moves: the wave's played width follows the time.
    const played = () => box.locator('.aw').evaluate(el => el.style.getPropertyValue('--aw-played'));
    expect(parseFloat(await played())).toBeGreaterThan(0);
    await play.click();
    await expect(play).toHaveAttribute('aria-label', 'Play');
    const stopped = await ms(page);
    await page.waitForTimeout(400);
    expect(await ms(page)).toBe(stopped);
    // Speed goes 1.5×, 2×, 1×.
    await box.locator('.m-ra-speed').click();
    await expect(box.locator('.m-ra-speed')).toHaveText('1.5×');
    await box.locator('.m-ra-speed').click();
    await expect(box.locator('.m-ra-speed')).toHaveText('2×');
    await box.locator('.m-ra-speed').click();
    await expect(box.locator('.m-ra-speed')).toHaveText('1×');
    // Seek by a tap on the wave: the middle is 0:11, the start of part 2.
    const wave = await box.locator('.aw').boundingBox();
    await page.mouse.click(wave.x + wave.width * 0.75, wave.y + wave.height / 2);
    await expect.poll(() => ms(page)).toBeGreaterThan(16000);
    expect(await ms(page)).toBeLessThan(17500);
    await expect(box.locator('.m-ra-now')).toHaveText('0:16');
    await expect(box.locator('.m-ra-comment')).toHaveText('Comment at 0:16');
    await expect(box.locator('.m-ra-part').nth(1)).toHaveClass(/is-playing/);
    // Back and forward ten seconds.
    await box.getByRole('button', { name: 'Back 10 seconds' }).click();
    await expect.poll(() => ms(page)).toBeGreaterThan(6000);
    expect(await ms(page)).toBeLessThan(7500);
    await box.getByRole('button', { name: 'Forward 10 seconds' }).click();
    await expect(box.locator('.m-ra-now')).toHaveText('0:16');
    // A part chip goes to the start of that part.
    await box.locator('.m-ra-part').first().click();
    await expect(box.locator('.m-ra-now')).toHaveText('0:00');
    await shot(page, '61-wave');
    expect(errors).toEqual([]);
  });
}

for (const rate of [1, 4]) {
  test(`Hear Again plays the five seconds and goes back; Comment at starts at the playhead (CPU ×${rate})`, async ({
    page,
  }) => {
    // Five seconds of Hear Again inside a 12-second wait: at 4× a GitHub runner needs more than 30 s.
    if (rate > 1) test.setTimeout(90_000);
    await slow(page, rate);
    const card = await open(page);
    const box = card.locator('.m-ra');
    const wave = await box.locator('.aw').boundingBox();
    await box.locator('.m-ra-play').click();
    await expect.poll(() => ms(page)).toBeGreaterThan(300);
    await page.mouse.click(wave.x + wave.width * 0.5, wave.y + wave.height / 2);
    await expect.poll(() => ms(page)).toBeGreaterThan(10500);
    // Comment at: the recording stops, and the sheet is at the time the card says.
    await box.locator('.m-ra-comment').click();
    await expect(sheet(page)).toBeVisible();
    expect(await page.evaluate(() => MGradeAudioPlayer.stateOf('sci8|sci8a21|st11').playing)).toBe(false);
    const at = await ms(page);
    const when = await box.locator('.m-ra-now').textContent();
    await expect(sheet(page).locator('.m-ra-sheet-title')).toHaveText('Comment at ' + when);
    // Hear Again: five seconds up to the moment, then the playhead is back on it.
    await sheet(page)
      .getByRole('button', { name: /^Replay / })
      .click();
    await expect.poll(() => page.evaluate(() => MGradeAudioPlayer.stateOf('sci8|sci8a21|st11').playing)).toBe(true);
    await expect
      .poll(() => page.evaluate(() => MGradeAudioPlayer.stateOf('sci8|sci8a21|st11').playing), { timeout: 12000 })
      .toBe(false);
    expect(Math.abs((await ms(page)) - at)).toBeLessThan(1200);
  });
}

for (const rate of [1, 4]) {
  test(`the lock screen (13): the student and part over the piece, and its buttons work (CPU ×${rate})`, async ({
    page,
  }) => {
    await slow(page, rate);
    await page.addInitScript(() => {
      window.__ms = {};
      const ms = navigator.mediaSession;
      const set = ms.setActionHandler.bind(ms);
      ms.setActionHandler = (name, fn) => {
        window.__ms[name] = fn;
        return set(name, fn);
      };
    });
    const card = await open(page);
    const box = card.locator('.m-ra');
    await box.locator('.m-ra-play').click();
    await expect.poll(() => ms(page)).toBeGreaterThan(300);
    const meta = () =>
      page.evaluate(() => [navigator.mediaSession.metadata.title, navigator.mediaSession.metadata.artist]);
    expect(await meta()).toEqual(['Ines Larsen · Part 1', 'Light Refraction Lab']);
    // The screen locking changes nothing: the page is hidden and the recording plays on.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const before = await ms(page);
    await expect.poll(() => ms(page)).toBeGreaterThan(before + 300);
    expect(await page.evaluate(() => MGradeAudioPlayer.stateOf('sci8|sci8a21|st11').playing)).toBe(true);
    // Pause and play from the lock screen.
    await page.evaluate(() => window.__ms.pause());
    await expect(box.locator('.m-ra-play')).toHaveAttribute('aria-label', 'Play');
    await page.evaluate(() => window.__ms.play());
    await expect(box.locator('.m-ra-play')).toHaveAttribute('aria-label', 'Pause');
    // Next goes to the next part, and the lock screen says so.
    await page.evaluate(() => window.__ms.nexttrack());
    await expect.poll(() => meta()).toEqual(['Ines Larsen · Part 2', 'Light Refraction Lab']);
    await expect(box.locator('.m-ra-part').nth(1)).toHaveClass(/is-playing/);
    expect(await ms(page)).toBeGreaterThan(10900);
    // Back ten seconds.
    await page.evaluate(() => window.__ms.pause());
    const at = await ms(page);
    await page.evaluate(() => window.__ms.seekbackward());
    await expect.poll(() => ms(page)).toBeLessThan(at - 9000);
  });
}

const KEY = 'sci8|sci8a21|st11';
const open_ = page => page.evaluate(k => MGradeAudioPlayer.openKey() === k, KEY);
const playingNow = page => page.evaluate(k => MGradeAudioPlayer.stateOf(k).playing, KEY);

for (const rate of [1, 4]) {
  test(`a level on a criterion does not stop the recording; Return and Next holds its seven-second Undo (CPU ×${rate})`, async ({
    page,
  }) => {
    // Two seven-second holds: at 4× on a GitHub runner this took 29 s of a 30 s budget on main.
    if (rate > 1) test.setTimeout(90_000);
    await slow(page, rate);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const card = await open(page);
    const box = card.locator('.m-ra');
    await box.locator('.m-ra-play').click();
    await expect.poll(() => ms(page)).toBeGreaterThan(300);
    const n = await card.locator('.m-crit-group').count();
    for (let i = 0; i < n; i++)
      await card.locator('.m-crit-group').nth(i).locator('.m-score-btn[data-score="3"]').click();
    expect(await playingNow(page)).toBe(true);
    const at = await ms(page);
    await expect.poll(() => ms(page)).toBeGreaterThan(at + 200);
    // Return and Next: the next card, the toast with Undo, and the recording stopped with its card.
    const next = page.locator('[data-action="m-grade-return-next"]');
    await next.click();
    const toast = page.locator('#m-toast .m-toast-item');
    await expect(toast).toContainText('Returned to Ines');
    await expect(toast.locator('.m-toast-undo')).toBeVisible();
    await expect.poll(() => open_(page)).toBe(false);
    const drafts = () => page.evaluate(() => GraderWork.draftsIn('sci8', 'sci8a21', ['st11']).length);
    expect(await drafts()).toBeGreaterThan(0);
    // Undo brings Ines back, with her recording and its comment.
    await toast.locator('.m-toast-undo').click();
    await expect(page.locator('#m-nav-bar-grade-swiper .m-nav-title-text')).toHaveText('Ines Larsen');
    await expect(next).toBeEnabled();
    await settled(page);
    await expect(page.locator('#m-swiper .m-swiper-card[data-sid="st11"] .m-ra .aw-pin')).toHaveCount(1);
    // Left alone, it is sent when the seven seconds are up.
    await next.click();
    await expect(toast).toContainText('Returned to Ines');
    expect(await drafts()).toBeGreaterThan(0);
    await expect.poll(drafts, { timeout: 10000 }).toBe(0);
    expect(errors).toEqual([]);
  });
}

for (const rate of [1, 4]) {
  test(`swiping to the next student or leaving the tab stops the recording, and the cards still settle (CPU ×${rate})`, async ({
    page,
  }) => {
    await slow(page, rate);
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    const card = await open(page);
    await card.locator('.m-ra .m-ra-play').click();
    await expect.poll(() => ms(page)).toBeGreaterThan(300);
    const index = await settled(page);
    // A swipe to the card after it.
    await page.evaluate(() => {
      const s = document.getElementById('m-swiper');
      s.scrollTo({ left: s.scrollLeft + s.clientWidth, behavior: 'smooth' });
    });
    await expect.poll(() => open_(page)).toBe(false);
    expect(await settled(page)).toBe(index + 1);
    // Back to Ines and play again, then leave the tab.
    await page.evaluate(() => {
      const s = document.getElementById('m-swiper');
      s.scrollTo({ left: s.scrollLeft - s.clientWidth, behavior: 'instant' });
    });
    expect(await settled(page)).toBe(index);
    await card.locator('.m-ra .m-ra-play').click();
    await expect.poll(() => playingNow(page)).toBe(true);
    await page.locator('.m-tab-item[data-tab="students"]').click();
    await expect.poll(() => open_(page)).toBe(false);
    expect(await page.evaluate(() => navigator.mediaSession.metadata && navigator.mediaSession.playbackState)).not.toBe(
      'playing',
    );
    expect(errors).toEqual([]);
  });
}

// Everything fits at 390 and 320 wide, in the page's font and a wide one: no word cut inside its box, nothing
// past the screen's edge, the sheet's controls on the screen.
for (const width of [390, 320]) {
  for (const font of FONTS) {
    test(`fit: the card and the comment sheet at ${width} wide, ${font} font`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
      const card = await open(page);
      await useFont(page, font);
      const box = card.locator('.m-ra');
      await box.scrollIntoViewIfNeeded();
      const textFits = sel =>
        page.evaluate(
          sel =>
            [...document.querySelectorAll(sel)].flatMap(el => {
              const t = document.createRange();
              t.selectNodeContents(el);
              const tr = t.getBoundingClientRect();
              const r = el.getBoundingClientRect();
              return tr.right > r.right + 1 || tr.left < r.left - 1 ? [el.className] : [];
            }),
          sel,
        );
      const fits = sel =>
        page.evaluate(
          ([sel, w]) =>
            [...document.querySelectorAll(sel)]
              .filter(el => el.getClientRects().length)
              .map(el => {
                const r = el.getBoundingClientRect();
                const out = [];
                const t = document.createRange();
                t.selectNodeContents(el);
                const tr = t.getBoundingClientRect();
                if (tr.width && (tr.right > r.right + 1 || tr.left < r.left - 1)) out.push('text cut');
                if (r.right > w + 0.5 || r.left < -0.5) out.push('past the edge');
                return out.length ? el.className + ': ' + out.join(', ') : '';
              })
              .filter(Boolean),
          [sel, width],
        );
      expect(await fits('.m-ra-comment, .m-ra-btn, .m-ra-times span')).toEqual([]);
      // The chips scroll along their own row; each holds its own words.
      expect(await textFits('.m-ra-part')).toEqual([]);
      // The controls sit on one row and do not overlap.
      const row = await box.locator('.m-ra-controls > *').evaluateAll(els =>
        els.map(e => {
          const r = e.getBoundingClientRect();
          return [r.left, r.right, (r.top + r.bottom) / 2, r.height];
        }),
      );
      const buttons = row.filter(r => r[3] > 0);
      for (let i = 1; i < buttons.length; i++) {
        expect(buttons[i][0]).toBeGreaterThanOrEqual(buttons[i - 1][1] - 0.5);
        expect(Math.abs(buttons[i][2] - buttons[0][2])).toBeLessThan(2);
      }
      // Today's criteria and the moments under them.
      await box.locator('.m-ra-comment').click();
      await sheet(page).locator('.m-ra-chip').first().click();
      await sheet(page).locator('.m-ra-text').fill('A long comment, so the field has words in it.');
      await expect(sheet(page)).toBeVisible();
      await page.waitForTimeout(400);
      expect(
        await fits(
          '.m-ra-sheet-title, .m-ra-cancel, .m-ra-save, .m-ra-hear-line, .m-ra-nudge-btn, .m-ra-chip, .m-ra-delete',
        ),
      ).toEqual([]);
      const top = await sheet(page).evaluate(el => el.getBoundingClientRect().top);
      expect(top).toBeGreaterThanOrEqual(0);
      const hearText = await sheet(page).locator('.m-ra-hear-where').boundingBox();
      const nudge = await sheet(page).locator('.m-ra-nudge').boundingBox();
      expect(hearText.x + hearText.width).toBeLessThanOrEqual(nudge.x + 1 + (hearText.y !== nudge.y ? 400 : 0));
      await sheet(page).getByRole('button', { name: 'Save' }).click();
      await expect(card.locator('.m-ra-moment')).toHaveCount(1);
      expect(await fits('.m-ra-moment, .m-swiper-card[data-sid="st11"] .m-crit-name')).toEqual([]);
    });
  }
}
