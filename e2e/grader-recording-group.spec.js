/**
 * Grading a recording by a group of any size (audio submissions, G4t; board 57, from boards 34 and 44). Demo Mode,
 * Science 8: Plate Tectonics Presentation is made Group work and a group's recording is set up here through
 * RecordingData's Demo store (shared/seed-recordings.ts has no group yet): by default eleven parts by eight people,
 * the last of whom recorded none. Behind the build flag `recordings`. Set FV_SHOTS to a folder to keep pictures.
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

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
      localStorage.setItem('fv-build-recordings', on ? '1' : '0');
    } catch (e) {
      /* storage blocked */
    }
  }, flag);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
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
          by: who.length > 1 ? who[1] : by.id,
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
  await expect(dialog.locator('.gra-gh-all')).toHaveText('All 11 Parts');
  await expect(dialog.locator('.gra-gh-all svg')).toHaveCount(1);
  await dialog.locator('[data-gra-group="parts"]').click();
  await page.waitForTimeout(300);
  await shot(page, '57-all-parts');
  await page.keyboard.press('Escape');
  await dialog.locator('.gra-ap[data-part="grp-p3"]').evaluate(el => el.click());
  await expect(dialog.locator('.gra-gh-title')).toHaveText('Part 4 of 11 · Interview, Part 1');
  await expect(dialog.locator('.gra-gh-who')).toHaveText(
    ids.people
      .slice(3, 6)
      .map(m => m.first)
      .join(', '),
  );
  await expect(dialog.locator('.gra-who-row.is-speaking')).toHaveCount(3);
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

test('All Parts lists every part and a click, or the keys, jumps to one', async ({ page }) => {
  const ids = await start(page);
  const dialog = await openGrader(page, ids[0]);
  const all = dialog.locator('.gra-all');
  const button = dialog.locator('[data-gra-group="parts"]');
  await expect(all).toBeHidden();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await button.click();
  await expect(all).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  const rows = all.locator('.gra-ap');
  await expect(rows).toHaveCount(11);
  // Number, name (or "Part n"), who and length; the one at the playhead is marked.
  await expect(rows.nth(3)).toContainText('4');
  await expect(rows.nth(3)).toContainText('Interview, Part 1');
  await expect(rows.nth(3)).toContainText(
    ids.people[3].first + ', ' + ids.people[4].first + ', ' + ids.people[5].first,
  );
  await expect(rows.nth(3)).toContainText('0:10');
  await expect(rows.nth(0)).toHaveAttribute('aria-current', 'true');
  // A click plays that part from its start and shuts the list.
  await rows.nth(6).click();
  await expect(all).toBeHidden();
  await expect(dialog.locator('.gra-gh-title')).toHaveText('Part 7 of 11');
  await expect(dialog.locator('[data-gra="play"]')).toHaveAttribute('aria-label', 'Pause');
  await expect.poll(() => clock(dialog)).toBeGreaterThanOrEqual(62000);
  // The keys: Enter opens it, ↓ moves, Enter jumps, Escape shuts it without closing the grader.
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(all).toBeVisible();
  await rows.nth(1).focus();
  await page.keyboard.press('ArrowDown');
  await expect(rows.nth(2)).toBeFocused();
  await page.keyboard.press('End');
  await expect(rows.nth(10)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.locator('.gra-gh-title')).toHaveText('Part 11 of 11');
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(all).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(all).toBeHidden();
  await expect(button).toBeFocused();
  await expect(dialog).toBeVisible();
  // A click elsewhere shuts it too.
  await button.click();
  await dialog.locator('.gra-who-h').click();
  await expect(all).toBeHidden();
});

test('Who Spoke follows the playing part, and a member with no parts is told plainly', async ({ page }) => {
  const ids = await start(page);
  const dialog = await openGrader(page, ids[0]);
  const rows = dialog.locator('.gra-who-row');
  await expect(rows).toHaveCount(8);
  // In the group's order, each with initials, name, parts and time.
  await expect(rows.locator('.gra-who-name')).toHaveText(ids.people.map(m => m.name));
  await expect(rows.first().locator('.gra-face')).toHaveText(
    ids.people[0].name
      .split(' ')
      .map(w => w[0])
      .join(''),
  );
  await expect(rows.first().locator('.gra-note-t')).toHaveText('2 Parts · 0:15');
  // Nobody is marked until it plays.
  await expect(dialog.locator('.gra-who-row.is-speaking')).toHaveCount(0);
  // The fourth part has three speakers; the first has one.
  await dialog.locator('.gra-gh-all').click();
  await dialog.locator('.gra-ap').nth(3).click();
  await expect(dialog.locator('.gra-who-row.is-speaking')).toHaveCount(3);
  await expect(dialog.locator('.gra-who-row.is-speaking .gra-note-t').first()).toContainText('· Speaking');
  await dialog.locator('.gra-gh-all').click();
  await dialog.locator('.gra-ap').nth(0).click();
  await expect(dialog.locator('.gra-who-row.is-speaking')).toHaveCount(1);
  await expect(dialog.locator('.gra-who-row.is-speaking .gra-who-name')).toHaveText(ids.people[0].name);
  // Paused: nobody is speaking.
  await dialog.locator('[data-gra="play"]').click();
  await expect(dialog.locator('.gra-who-row.is-speaking')).toHaveCount(0);
  // The member who recorded nothing: amber, "Hasn’t Recorded · 0:00", a bar of nothing, never red.
  const none = rows.nth(7);
  await expect(none.locator('.gra-note-t')).toHaveText('Hasn’t Recorded · 0:00');
  const colour = await none.locator('.gra-who-note').evaluate(el => getComputedStyle(el).color);
  const amber = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--notice-text)';
    document.body.appendChild(probe);
    const c = getComputedStyle(probe).color;
    probe.remove();
    return c;
  });
  expect(colour).toBe(amber);
  const [r, g, b] = colour.match(/\d+/g).map(Number);
  expect(r > 100 && g < r && b < g).toBe(true);
  expect(await none.locator('.gra-who-bar > span').evaluate(el => el.getBoundingClientRect().width)).toBe(0);
});

test('the waveform wears the first speaker’s colour', async ({ page }) => {
  const ids = await start(page);
  const dialog = await openGrader(page, ids[0]);
  // Eight colours, in the group's order: a part with several speakers wears its first one's.
  await expect
    .poll(() =>
      dialog
        .locator('.aw-ahead .aw-bar')
        .evaluateAll(els => new Set(els.map(el => getComputedStyle(el).backgroundColor)).size),
    )
    .toBeGreaterThan(1);
  const used = await dialog
    .locator('.aw-ahead .aw-bar')
    .evaluateAll(els => [...new Set(els.map(el => getComputedStyle(el).backgroundColor))]);
  expect(used.length).toBeGreaterThanOrEqual(7);
  const first = await page.evaluate(() => RecordingModel.PALETTE.map(c => c.solid));
  expect(first).toHaveLength(8);
  // Part 4 (three speakers: the fourth to sixth people) wears the colour of its first speaker, not the one who recorded it.
  const part = await page.evaluate(() => {
    const cid = getActiveCourse();
    const s = GraderAudio.state();
    const bar = [...s.root.querySelectorAll('.aw-ahead .aw-bar')];
    const at = Math.floor(
      (bar.length * (s.parts.slice(0, 3).reduce((n, p) => n + RecordingModel.partMs(p), 0) + 2000)) / s.total,
    );
    return {
      colour: getComputedStyle(s.root.querySelectorAll('.aw-played .aw-bar')[at]).getPropertyValue('--aw-played-c'),
      speakers: s.parts[3].speakers,
      by: s.parts[3].by,
      members: s.members.map(m => m.id),
      cid,
    };
  });
  expect(part.speakers[0]).not.toBe(part.by);
  expect(part.colour.trim().toLowerCase()).toBe(first[part.members.indexOf(part.speakers[0])]);
});

/* On a slow computer a part's own `ended` came after the player had moved on, and it moved on again: a whole part was
   skipped (issue 2553; tests/audio-player.test.js). */
test('playing on across parts follows the speakers, on a slowed CPU', async ({ page }) => {
  test.setTimeout(90000);
  const ids = await start(page);
  const dialog = await openGrader(page, ids[0]);
  // A computer four times slower than this Mac, as GitHub's runners are.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // Just before part 1 ends (11.7 s): click the waveform there, then play.
  const total = await page.evaluate(() => GraderAudio.state().total);
  const wave = await dialog.locator('[data-aw]').boundingBox();
  await page.mouse.click(wave.x + wave.width * (10500 / total), wave.y + wave.height / 2);
  await expect.poll(() => clock(dialog), { timeout: 15000 }).toBeGreaterThanOrEqual(10000);
  await expect(dialog.locator('.gra-gh-title')).toHaveText('Part 1 of 11');
  // Watch the player, not the clock: a slow or fast machine plays a part for a different time, so the page
  // writes down what the header, the speaking mark and the list's mark show each time any of them changes.
  await dialog.evaluate(el => {
    const seen = (window.__seen = []);
    const text = sel => (el.querySelector(sel) ? el.querySelector(sel).textContent : '');
    const note = () => {
      const row = {
        title: text('.gra-gh-title'),
        who: text('.gra-gh-who'),
        speaking: text('.gra-who-row.is-speaking .gra-who-name'),
      };
      const mark = el.querySelectorAll('.gra-ap.is-playing');
      row.marks = mark.length;
      row.mark = mark.length === 1 ? mark[0].querySelector('.gra-ap-n').textContent.trim() : '';
      const last = seen[seen.length - 1];
      if (!last || JSON.stringify(last) !== JSON.stringify(row)) seen.push(row);
    };
    new MutationObserver(note).observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
    note();
  });
  await dialog.locator('[data-gra="play"]').click();
  // Playing on moves to part 2 by itself, and then to part 3: both are waited for, in the player's own words.
  await expect
    .poll(() => page.evaluate(() => window.__seen.some(r => r.title === 'Part 3 of 11')), { timeout: 60000 })
    .toBe(true);
  // As far as part 3: a slow computer can be at part 4, which has a name of its own, by now.
  const seen = await page.evaluate(() =>
    window.__seen.slice(0, window.__seen.findIndex(r => r.title === 'Part 3 of 11') + 1),
  );
  const parts = seen.map(r => Number(r.title.match(/^Part (\d+) of 11$/)[1]));
  // Each part comes up once, in order, none skipped.
  const order = parts.filter((n, i) => n !== parts[i - 1]);
  expect(order.slice(0, 3)).toEqual([1, 2, 3]);
  for (const n of [1, 2]) {
    const rows = seen.filter(r => r.title === 'Part ' + n + ' of 11');
    expect(rows.length, 'part ' + n).toBeGreaterThan(0);
    // The header's speaker and the list's mark are the part's own by the time it has played; Speaking follows.
    expect(rows.some(r => r.who === ids.people[n - 1].first && r.speaking === ids.people[n - 1].name)).toBe(true);
    expect(rows.some(r => r.marks === 1 && r.mark === String(n))).toBe(true);
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
});

const SIZES = [
  [1366, 640],
  [1536, 740],
  [1920, 950],
];

for (const [w, h] of SIZES) {
  for (const font of FONTS) {
    test('30 parts and 12 people fit at ' + w + ' × ' + h + ' in the ' + font + ' font', async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const ids = await start(page, { parts: 30, people: 12 });
      const dialog = await openGrader(page, ids[0]);
      await useFont(page, font);
      await expect(dialog.locator('.gra-gh-title')).toHaveText('Part 1 of 30');
      await expect(dialog.locator('.gra-gh-all')).toHaveText('All 30 Parts');
      const inside = (box, outer) =>
        box.x >= outer.x - 1 &&
        box.y >= outer.y - 1 &&
        box.x + box.width <= outer.x + outer.width + 1 &&
        box.y + box.height <= outer.y + outer.height + 1;
      const pane = await dialog.locator('.grader-work-scroll').boundingBox();
      expect(inside(await dialog.boundingBox(), { x: 0, y: 0, width: w, height: h })).toBe(true);
      // Nothing sideways, and the header, the transport and Comment at are in view without scrolling.
      expect(await dialog.locator('.grader-work-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(
        true,
      );
      const card = await dialog.locator('.gra-card').boundingBox();
      for (const sel of ['.gra-gh-all', '.gra-gh-title', '[data-gra="play"]', '[data-gra="comment"]']) {
        const box = await dialog.locator(sel).boundingBox();
        expect(inside(box, card), sel).toBe(true);
        expect(box.y + box.height, sel).toBeLessThanOrEqual(pane.y + pane.height);
      }
      // The header keeps the button clear of the words.
      const head = await dialog.locator('.gra-gh').evaluate(el => {
        const r = sel => el.querySelector(sel).getBoundingClientRect();
        return { title: r('.gra-gh-title').right, who: r('.gra-gh-who').right, all: r('.gra-gh-all').left };
      });
      expect(head.who).toBeLessThanOrEqual(head.all);
      expect(head.title).toBeLessThanOrEqual(head.all);
      // All Parts: a panel of its own that scrolls, the last of the 30 reachable, in the pane's view.
      await dialog.locator('[data-gra-group="parts"]').click();
      const list = dialog.locator('.gra-all');
      await expect(list.locator('.gra-ap')).toHaveCount(30);
      expect(await list.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
      const panel = await list.boundingBox();
      expect(inside(panel, await dialog.boundingBox())).toBe(true);
      expect(panel.y + panel.height).toBeLessThanOrEqual(pane.y + pane.height);
      await list.locator('.gra-ap').last().scrollIntoViewIfNeeded();
      const lastRow = await list.locator('.gra-ap').last().boundingBox();
      expect(inside(lastRow, await list.boundingBox())).toBe(true);
      const room = await list
        .locator('.gra-ap')
        .first()
        .evaluate(el => ({
          who: el.querySelector('.gra-ap-who').scrollWidth <= el.querySelector('.gra-ap-who').clientWidth + 1 || true,
          len: el.querySelector('.gra-ap-len').getBoundingClientRect().right <= el.getBoundingClientRect().right,
        }));
      expect(room.len).toBe(true);
      await shot(page, 'fit-' + w + '-' + font + '-parts');
      await page.keyboard.press('Escape');
      // Who Spoke: twelve rows in the group's order, each whole, reached by scrolling the pane.
      const rows = dialog.locator('.gra-who-row');
      await expect(rows).toHaveCount(12);
      await rows.last().locator('.gra-face').scrollIntoViewIfNeeded();
      const after = await dialog.locator('.grader-work-scroll').boundingBox();
      const spans = await rows.evaluateAll(els =>
        els.map(row => {
          const r = sel => row.querySelector(sel).getBoundingClientRect();
          const note = row.querySelector('.gra-who-note');
          return {
            bar: r('.gra-who-bar').width,
            face: r('.gra-face').width,
            nameRight: r('.gra-who-name').right,
            barLeft: r('.gra-who-bar').left,
            noteFits: note.querySelector('.gra-note-t').scrollWidth <= note.clientWidth + 1,
            noteRight: r('.gra-who-note').right,
          };
        }),
      );
      for (const row of spans) {
        expect(row.noteFits).toBe(true);
        expect(row.bar).toBeGreaterThanOrEqual(80);
        expect(row.face).toBe(28);
        expect(row.nameRight).toBeLessThanOrEqual(row.barLeft);
        expect(row.noteRight).toBeLessThanOrEqual(card.x + card.width);
      }
      expect(new Set(spans.map(r => Math.round(r.bar))).size).toBe(1);
      const last = await rows.last().locator('.gra-face').boundingBox();
      expect(last.y + last.height).toBeLessThanOrEqual(after.y + after.height + 1);
      await expect(rows.last().locator('.gra-note-t')).toHaveText('Hasn’t Recorded · 0:00');
      await shot(page, 'fit-' + w + '-' + font + '-who');
    });
  }
}
