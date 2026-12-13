/**
 * The student list and the Help panel slide when their buttons are pressed,
 * and the page beside them follows their edge frame by frame, in the same
 * motion: no gap, no overlap, and the page part-way between its widths while
 * the panel is part-way (Colin, Dec 2 2026: "shouldn't they match so it looks
 * fluid?"; docs/decisions/2026-12-02-page-follows-panels.md). They end fully
 * open or fully closed, even when pressed again mid-slide. The top tabs' lit
 * pill glides from the page left to the page opened, and so does every other
 * slider's, here and on the phone, even one drawn again on the click. With
 * reduced motion there is no slide or glide: the change is complete at once.
 *
 * FV_SLOW=4 runs the desktop tests here with the CPU slowed four times
 * (Chromium), as GitHub's runners are; 12 or more is a runner under load:
 * FV_SLOW=4 npx playwright test e2e/panel-motion.spec.js
 */
import { test, expect } from '@playwright/test';
import { FONTS, useFont } from './wide-font.js';
import { appBooted } from './app-booted.js';

test.use({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });

async function openDemo(page, route = '/assignments') {
  await page.route('**/help/index.json', r => r.fulfill({ contentType: 'application/json', body: '[]' }));
  await page.goto('/login.html?demo=1');
  await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  await appBooted(page);
  if (route !== '/dashboard') await page.evaluate(r => window.Router.navigate(r), route);
  // Moving from a drawn Dashboard glides the dock's lit pill over; the move used to land before boot drew the dock,
  // so there was no glide. Let it land, so a test reads the lit tab as it rests.
  await expect(page.locator('.tb-seg .seg-glide')).toHaveCount(0);
  await page.locator('#gb-sidebar').waitFor();
  // The toolbar too: its views' control is fitted as it is drawn (assign-views.js).
  if (route === '/assignments') await page.locator('.assess-toolbar :is(.atb-views, .atb-view-btn)').waitFor();
  // The page is loaded at full speed; what the test then does runs slowed.
  if (process.env.FV_SLOW) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.FV_SLOW) });
  }
  // Called once a frame by the frame watchers below: the first time a panel's
  // slide is running, it is held at its middle for two frames, then runs on.
  // So every slide shows at least one frame part-way, however slow the
  // machine: on GitHub's runners a whole slide could pass between two frames
  // and no frame landed part-way (run 47045779075). Every running transition
  // on the list's column, the list and the Help panel is held together.
  await page.evaluate(() => {
    const ids = ['sidebar-mount', 'gb-sidebar', 'help-panel', 'class-results'];
    window.__holdMid = state => {
      if (state.done) return false;
      if (state.held) {
        if (++state.ticks >= 2) {
          state.held.forEach(a => a.play());
          state.done = true;
        }
        return false;
      }
      const run = document
        .getAnimations()
        .filter(a => a.playState === 'running' && a.effect && a.effect.target && ids.includes(a.effect.target.id));
      if (!run.length) return false;
      run.forEach(a => {
        a.pause();
        a.currentTime = a.effect.getComputedTiming().duration / 2;
      });
      state.held = run;
      state.ticks = 0;
      return true;
    };
  });
}
const sidebarWidth = page =>
  page.evaluate(() => document.getElementById('sidebar-mount').getBoundingClientRect().width);
const helpWidth = page =>
  page.evaluate(() => {
    const p = document.getElementById('help-panel');
    return p ? p.getBoundingClientRect().width : 0;
  });
const mainWidth = page => page.evaluate(() => document.querySelector('.page-main').getBoundingClientRect().width);

/* Every frame from a press of `action` until the slide has ended and a few
   frames after (not a fixed time: a slow machine stretches it): the panel's
   edge that faces the page (null while it is not drawn), the page's edges,
   whether the toolbar's class picker shows, and the window's sideways
   scroll. */
async function slideFrames(page, action) {
  const frames = page.evaluate(
    action =>
      new Promise(resolve => {
        const out = [];
        const start = performance.now();
        let seen = false;
        let after = 0;
        const hold = {};
        const tick = () => {
          window.__holdMid(hold);
          const layout = document.getElementById('page-layout');
          const sliding = /sidebar-sliding|help-sliding/.test(layout.className);
          const list = document.getElementById('gb-sidebar');
          const help = document.getElementById('help-panel');
          const main = document.querySelector('.page-main').getBoundingClientRect();
          const picker = document.querySelector('.assess-course-select, .dash-course-select');
          let edge = null;
          if (action === 'toggleSidebar' && getComputedStyle(list).display !== 'none')
            edge = list.getBoundingClientRect().right;
          if (action === 'toggleHelp' && help) edge = help.getBoundingClientRect().left;
          out.push({
            edge,
            left: main.left,
            right: main.right,
            width: main.width,
            picker: !!picker && getComputedStyle(picker).display !== 'none',
            scrollX: window.scrollX,
          });
          if (sliding) seen = true;
          else if (seen) after++;
          if (after < 4 && performance.now() - start < 8000) requestAnimationFrame(tick);
          else resolve(out);
        };
        requestAnimationFrame(tick);
      }),
    action,
  );
  await page.click(`[data-action="${action}"]`);
  return frames;
}

/* The page followed the panel, from the page's width `from` to `to`: in
   every frame the panel is drawn, the page's edge is against the panel's
   edge; some frames are part-way, and in each of them the panel is there
   beside the page; before them the page is at `from` and after them at `to`,
   so neither the page nor the panel moves on without the other (they finish
   together) and nothing jumps. Returns the part-way frames. */
function followed(frames, side, from, to) {
  const pageEdge = f => (side === 'left' ? f.left : f.right);
  for (const f of frames) if (f.edge !== null) expect(Math.abs(pageEdge(f) - f.edge)).toBeLessThan(0.5);
  const isMid = f => Math.abs(f.width - from) >= 0.5 && Math.abs(f.width - to) >= 0.5;
  const first = frames.findIndex(isMid);
  const last = frames.findLastIndex(isMid);
  expect(first).toBeGreaterThan(0);
  const mid = frames.slice(first, last + 1);
  expect(mid.every(f => isMid(f) && f.edge !== null)).toBe(true);
  // Part-way: between the two widths, and still moving toward `to`.
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  expect(mid.every(f => f.width > lo && f.width < hi)).toBe(true);
  for (const f of frames.slice(0, first)) expect(f.width).toBeCloseTo(from, 0);
  for (const f of frames.slice(last + 1)) expect(f.width).toBeCloseTo(to, 0);
  return mid;
}

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('the student list slides, the page follows its edge, and it ends fully shut and fully open', async ({
    page,
  }) => {
    await openDemo(page);
    const full = await sidebarWidth(page);
    const mainFull = await mainWidth(page);
    expect(full).toBeGreaterThan(100);
    const shutting = await slideFrames(page, 'toggleSidebar');
    const mid = followed(shutting, 'left', mainFull, mainFull + full);
    // The toolbar's own class picker waits until the list is gone.
    expect(mid.some(f => f.picker)).toBe(false);
    await expect.poll(() => sidebarWidth(page)).toBe(0);
    await expect(page.locator('#page-layout')).not.toHaveClass(/sidebar-sliding/);
    await expect(page.locator('.assess-course-select')).toBeVisible();
    await expect(page.locator('#gb-sidebar')).toBeHidden();
    const opening = await slideFrames(page, 'toggleSidebar');
    followed(opening, 'left', mainFull + full, mainFull);
    await expect.poll(() => sidebarWidth(page)).toBe(full);
    await expect(page.locator('#gb-sidebar')).toBeVisible();
    await expect(page.locator('#sidebar-mount')).not.toHaveAttribute('style', /width/);
    // Pressed again and again, quickly: it still settles on the last press.
    for (let i = 0; i < 5; i++) {
      await page.click('[data-action="toggleSidebar"]');
      await page.waitForTimeout(70);
    }
    await expect.poll(() => sidebarWidth(page)).toBe(0);
    await expect.poll(() => mainWidth(page)).toBeCloseTo(mainFull + full, 0);
  });

  test('the Help panel slides in and out, the page follows its edge, and it ends fully open or gone', async ({
    page,
  }) => {
    await openDemo(page);
    const mainFull = await mainWidth(page);
    const left = await page.evaluate(() => document.querySelector('.page-main').getBoundingClientRect().left);
    const opening = await slideFrames(page, 'toggleHelp');
    followed(opening, 'right', mainFull, mainFull - 400);
    // The panel past the window's edge never scrolls the page sideways.
    expect(opening.every(f => f.scrollX === 0 && Math.abs(f.left - left) < 0.5)).toBe(true);
    await expect.poll(() => helpWidth(page)).toBe(400);
    await expect(page.locator('#help-panel')).not.toHaveClass(/help-sliding/);
    await expect(page.locator('#page-layout')).not.toHaveClass(/help-sliding/);
    expect(await mainWidth(page)).toBeCloseTo(mainFull - 400, 0);
    const closing = await slideFrames(page, 'toggleHelp');
    followed(closing, 'right', mainFull - 400, mainFull);
    expect(closing.every(f => f.scrollX === 0 && Math.abs(f.left - left) < 0.5)).toBe(true);
    await expect(page.locator('#help-panel')).toHaveCount(0);
    expect(await mainWidth(page)).toBeCloseTo(mainFull, 0);
    // Quick presses, ending on open then on closed.
    for (let i = 0; i < 3; i++) {
      await page.click('[data-action="toggleHelp"]');
      await page.waitForTimeout(80);
    }
    await expect(page.locator('#help-panel')).not.toHaveClass(/help-sliding/);
    expect(await helpWidth(page)).toBe(400);
    expect(await mainWidth(page)).toBeCloseTo(mainFull - 400, 0);
    await page.click('[data-action="toggleHelp"]');
    await expect(page.locator('#help-panel')).toHaveCount(0);
  });

  /* Class Results slides as the Help panel does (its classes and motion), the
     page follows its edge, and its close button slides it shut. */
  test('the Class Results panel slides in and out like Help, and the page follows its edge', async ({ page }) => {
    await openDemo(page);
    const mainFull = await mainWidth(page);
    const frames = action =>
      page.evaluate(
        action =>
          new Promise(resolve => {
            const out = [];
            const start = performance.now();
            const hold = {};
            let seen = false;
            let after = 0;
            let pressed = false;
            const tick = () => {
              if (pressed) window.__holdMid(hold);
              const layout = document.getElementById('page-layout');
              const sliding = /help-sliding/.test(layout.className);
              const p = document.getElementById('class-results');
              const main = document.querySelector('.page-main').getBoundingClientRect();
              out.push({
                edge: p ? p.getBoundingClientRect().left : null,
                left: main.left,
                right: main.right,
                width: main.width,
                scrollX: window.scrollX,
              });
              if (sliding) seen = true;
              else if (seen) after++;
              if (!pressed) {
                // One frame at rest first, then the press, in a task of its own, as a teacher's click is. Not here
                // inside the frame: there the browser's animation clock stands at the frame's start, so the slide
                // was timed from before the press's own work (Class Results draws its whole panel in it). On a
                // GitHub runner slow enough for that work to outlast the slide's 240 ms, the slide was over by the
                // next frame and no frame was part-way (main, Dec 11 2026, issue #2633). After a click the slide
                // starts with the first frame drawn, however long the press took.
                pressed = true;
                setTimeout(() => {
                  if (action === 'open') window.ClassResults.open('sci8', 'sci8a4', {});
                  else document.querySelector('#class-results [data-cr="close"]').click();
                }, 0);
              }
              if (after < 4 && performance.now() - start < 8000) requestAnimationFrame(tick);
              else resolve(out);
            };
            requestAnimationFrame(tick);
          }),
        action,
      );
    const opening = await frames('open');
    followed(opening, 'right', mainFull, mainFull - 680);
    expect(opening.every(f => f.scrollX === 0)).toBe(true);
    await expect(page.locator('#class-results')).not.toHaveClass(/help-sliding|help-out/);
    expect(await page.evaluate(() => document.getElementById('class-results').getBoundingClientRect().width)).toBe(680);
    const closing = await frames('close');
    followed(closing, 'right', mainFull - 680, mainFull);
    expect(closing.every(f => f.scrollX === 0)).toBe(true);
    await expect(page.locator('#class-results')).toHaveCount(0);
    expect(await mainWidth(page)).toBeCloseTo(mainFull, 0);
  });

  /* A second press mid-slide turns the panel round from where it is: it
     never jumps to either end first, and the page stays against it. */
  test('pressed again mid-slide, each panel turns round from where it is', async ({ page }) => {
    await openDemo(page);
    const mainFull = await mainWidth(page);
    const full = await sidebarWidth(page);
    // The list shuts (the page widens) and Help opens (the page narrows).
    for (const [action, total, dir] of [
      ['toggleSidebar', full, 1],
      ['toggleHelp', 400, -1],
    ]) {
      const frames = page.evaluate(
        ([action]) =>
          new Promise(resolve => {
            const out = [];
            let turned = false;
            const start = performance.now();
            const hold = {};
            const tick = () => {
              // Turned at the slide's middle, held there for the press.
              const middle = !turned && window.__holdMid(hold);
              const w = document.querySelector('.page-main').getBoundingClientRect().width;
              out.push(w);
              if (middle) {
                turned = true;
                hold.done = true; // the press replaces the held slide; it is not run on
                out.push('turn');
                document.querySelector(`[data-action="${action}"]`).click();
              }
              const sliding = /sidebar-sliding|help-sliding/.test(document.getElementById('page-layout').className);
              if ((!turned || sliding) && performance.now() - start < 8000) requestAnimationFrame(tick);
              else resolve(out);
            };
            requestAnimationFrame(tick);
          }),
        [action, total],
      );
      await page.click(`[data-action="${action}"]`);
      const seen = await frames;
      const at = seen.indexOf('turn');
      expect(at).toBeGreaterThan(0);
      const before = seen[at - 1];
      // Turned part-way: well clear of both ends.
      expect(Math.abs(before - seen[0])).toBeGreaterThan(20);
      expect(Math.abs(before - seen[0])).toBeLessThan(total - 20);
      const after = seen.slice(at + 1);
      // No frame after the turn goes on past where it was turned.
      expect(Math.max(...after.map(w => dir * (w - before)))).toBeLessThan(2);
      expect(after[after.length - 1]).toBeCloseTo(mainFull, 0);
    }
    expect(await sidebarWidth(page)).toBe(full);
    await expect(page.locator('#help-panel')).toHaveCount(0);
  });

  /* The Dashboard is the heaviest page beside the panels: on a slow computer
     the page still follows each panel's edge in every frame drawn, both ways,
     in the page's own font and in a wide one (its tiles fit their words). */
  for (const font of FONTS) {
    test(`on a slow computer the Dashboard still follows both panels (${font} font)`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'slows the CPU through Chrome DevTools');
      await openDemo(page, '/dashboard');
      await useFont(page, font);
      const mainFull = await mainWidth(page);
      const full = await sidebarWidth(page);
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      followed(await slideFrames(page, 'toggleSidebar'), 'left', mainFull, mainFull + full);
      followed(await slideFrames(page, 'toggleSidebar'), 'left', mainFull + full, mainFull);
      followed(await slideFrames(page, 'toggleHelp'), 'right', mainFull, mainFull - 400);
      followed(await slideFrames(page, 'toggleHelp'), 'right', mainFull - 400, mainFull);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    });
  }

  test('the lit tab glides from the page left to the page opened', async ({ page }) => {
    await openDemo(page);
    const left = sel => page.evaluate(q => document.querySelector(q).getBoundingClientRect().left, sel);
    // Every frame from a click: where the gliding pill is, the lit tab's
    // name, and the colour of the lit tab's own pill. It watches until the
    // pill has glided and gone, and a few frames after, not for a fixed time:
    // on GitHub's runners the first visit to Reporting (its scripts load and
    // run) held the glide up past 800 ms, so no frame after it was ever seen.
    // (Giving up after 10 s ends a glide that never comes.)
    const watch = () =>
      page.evaluate(
        () =>
          new Promise(resolve => {
            const out = [];
            const start = performance.now();
            let seenGlide = false;
            let after = 0;
            const tick = () => {
              const glide = document.querySelector('.tb-seg .seg-glide');
              const on = document.querySelector('.tb-seg-active');
              out.push([
                glide ? glide.getBoundingClientRect().left : null,
                on.textContent,
                getComputedStyle(on).backgroundColor,
              ]);
              if (glide) seenGlide = true;
              else if (seenGlide) after++;
              if (after < 5 && performance.now() - start < 10000) requestAnimationFrame(tick);
              else resolve(out);
            };
            requestAnimationFrame(tick);
          }),
      );
    const thumb = await page.evaluate(() => getComputedStyle(document.querySelector('.tb-seg-active')).backgroundColor);
    // Once the glide's pill is gone the tab's own pill is there in full: no
    // frame with neither, and no fade back in.
    const landed = (seen, name) => {
      const after = seen.slice(seen.findIndex(([x]) => x !== null)).filter(([x]) => x === null);
      expect(after.length).toBeGreaterThan(0);
      expect(after.every(([, lit, bg]) => lit === name && bg === thumb)).toBe(true);
    };

    // Assignments to Dashboard: half-way through the glide the pill is part-way there. The glide is held at its
    // middle to look: on GitHub's runners the frames came too far apart to catch it moving (Nov 25, 2026).
    const from = await left('.tb-seg-active');
    const to = await left('.tb-seg-link[data-href="/dashboard"]');
    await page.evaluate(() => {
      window.__mid = null;
      const seen = new MutationObserver(list =>
        list.forEach(m =>
          m.addedNodes.forEach(n => {
            if (!n.classList || !n.classList.contains('seg-glide') || window.__mid !== null) return;
            const anim = n.getAnimations()[0];
            anim.ready.then(() => {
              anim.pause();
              anim.currentTime = anim.effect.getTiming().duration / 2;
              window.__mid = n.getBoundingClientRect().left;
              anim.play();
            });
          }),
        ),
      );
      seen.observe(document.querySelector('#dock-mount'), { childList: true, subtree: true });
    });
    let frames = watch();
    await page.click('.tb-seg-link[data-href="/dashboard"]');
    let seen = await frames;
    const mid = await page.evaluate(() => window.__mid);
    expect(mid).toBeLessThan(from - 5);
    expect(mid).toBeGreaterThan(to + 5);
    landed(seen, 'Dashboard');

    // Reporting loads its scripts on the first visit and draws the tabs
    // twice; the glide still runs and lands.
    frames = watch();
    await page.click('.tb-seg-link[data-href="/reports"]');
    seen = await frames;
    expect(seen.some(([x]) => x !== null)).toBe(true);
    landed(seen, 'Reporting');
    await expect(page.locator('.tb-seg .seg-glide')).toHaveCount(0);
    await expect(page.locator('.tb-seg')).not.toHaveClass(/seg-gliding/);

    // The same tab again (a link inside the page) moves nothing.
    await page.evaluate(() => window.Router.navigate('/reports'));
    await expect(page.locator('.tb-seg .seg-glide')).toHaveCount(0);
  });

  /* On a slow computer the Dashboard's draw holds the glide's start back by
     more than its safety timer, which ended the glide before it moved: the
     pill jumped, and this file's test above failed on GitHub's runners
     (Nov 25, 2026). The timer now counts from the glide's start. */
  test('on a slow computer the lit tab still glides all the way', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'slows the CPU through Chrome DevTools');
    await openDemo(page);
    // Each glide's pill, and whether its glide had run to the end when the pill was taken away.
    await page.evaluate(() => {
      window.__glides = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (frames, opts) {
        const anim = animate.call(this, frames, opts);
        if (this.classList.contains('seg-glide')) window.__glides.push({ el: this, anim, endedAs: null });
        return anim;
      };
      new MutationObserver(list =>
        list.forEach(m =>
          m.removedNodes.forEach(n => {
            const g = window.__glides.find(x => x.el === n || (n.contains && n.contains(x.el)));
            if (g && g.endedAs === null) g.endedAs = g.anim.playState;
          }),
        ),
      ).observe(document.body, { childList: true, subtree: true });
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 12 });
    await page.click('.tb-seg-link[data-href="/dashboard"]');
    await expect(page.locator('.tb-seg-active')).toHaveText('Dashboard');
    await expect(page.locator('.tb-seg .seg-glide')).toHaveCount(0, { timeout: 15000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const ended = await page.evaluate(() => window.__glides.map(g => g.endedAs));
    expect(ended.length).toBeGreaterThan(0);
    expect(ended).toEqual(ended.map(() => 'finished'));
  });
});

/* Every frame from a click on `go`: the glide's place, and the lit button's
   name and pill colour in `track`. It watches until the glide has run and
   gone, and a few frames after, not for a fixed time: on GitHub's runner a
   page drawn again on the click held the glide up past the 700 ms this once
   watched, so no frame after it was seen (Nov 26, 2026, as the top tabs'
   test above). `ms` ends a glide that never comes. */
async function glideFrames(page, track, go, ms = 10000) {
  const frames = page.evaluate(
    ([track, ms]) =>
      new Promise(resolve => {
        const out = [];
        const start = performance.now();
        let seenGlide = false;
        let after = 0;
        const tick = () => {
          const glide = document.querySelector('.seg-glide');
          if (glide) seenGlide = true;
          else if (seenGlide) after++;
          const t = document.querySelector(track);
          const on = t && SegGlide.lit(t);
          out.push([
            glide ? glide.getBoundingClientRect().left : null,
            on ? on.textContent.trim() : '',
            on ? getComputedStyle(on).backgroundColor : '',
          ]);
          if (after < 5 && performance.now() - start < ms) requestAnimationFrame(tick);
          else resolve(out);
        };
        requestAnimationFrame(tick);
      }),
    [track, ms],
  );
  await page.locator(go).click();
  return frames;
}

/* The glide ran, and once its pill was gone the lit button's own pill was
   there in full: no frame with neither, no fade back in. */
function glidedAndLanded(seen, name, thumb) {
  const first = seen.findIndex(([x]) => x !== null);
  expect(first).toBeGreaterThanOrEqual(0);
  const after = seen.slice(first).filter(([x]) => x === null);
  expect(after.length).toBeGreaterThan(0);
  expect(after.every(([, lit, bg]) => lit.startsWith(name) && bg === thumb)).toBe(true);
}

test.describe('every slider', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('a slider drawn again on a click glides and lands (Assignments: Show)', async ({ page }) => {
    await openDemo(page);
    const track = '.atb-show:not(.dash-show)';
    const thumb = await page.evaluate(
      t => getComputedStyle(SegGlide.lit(document.querySelector(t))).backgroundColor,
      track,
    );
    const seen = await glideFrames(page, track, track + ' .seg-btn:nth-child(2)');
    glidedAndLanded(seen, 'Submitted', thumb);
    await expect(page.locator('.seg-glide')).toHaveCount(0);
    await expect(page.locator('.seg-gliding')).toHaveCount(0);
  });

  test("the Sentences sheet's parts glide (Browse Sentences: Strength)", async ({ page }) => {
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await page.waitForFunction(() => getAssessments('sci8').length > 0);
    await page.evaluate(r => window.Router.navigate(r), '/reports?tab=questionnaire&student=st1');
    await page.locator('#tq-narrative').waitFor({ state: 'attached' });
    await page.locator('#wc-head-grade').click();
    await page.locator('.wc-box[data-part="grade"] [data-do="wcBrowse"]').click();
    const track = '.qn-browse-parts';
    await page.locator(track).waitFor();
    const thumb = await page.evaluate(
      t => getComputedStyle(SegGlide.lit(document.querySelector(t))).backgroundColor,
      track,
    );
    const seen = await glideFrames(page, track, track + ' .qn-browse-tab[data-part="strengths"]');
    glidedAndLanded(seen, 'Strength', thumb);
  });

  test("the phone's sliders glide too (Grade: To Return)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/login.html');
    await page.locator('#demo-mode-btn').click();
    await page.waitForURL(/teacher-mobile\//);
    await page.locator('.m-tab-item[data-tab="observe"]').click();
    const track = '.m-obs-track';
    await page.locator(track).waitFor();
    const thumb = await page.evaluate(
      t => getComputedStyle(SegGlide.lit(document.querySelector(t))).backgroundColor,
      track,
    );
    const seen = await glideFrames(page, track, track + ' .m-seg-btn:nth-child(2)');
    glidedAndLanded(seen, 'Strength', thumb);
  });
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  /* Reduce Motion fades instead of switching motion off (docs/design.md "Motion"): the panel keeps its place and
     its width the whole time, and its opacity runs; the page takes or gives up the room when the fade is over. */
  /* The fade looked at in five places along it, the same on any runner: the page's animation clock is held still
     (DevTools' playback rate 0) while the panel opens or closes, each of the panel's animations is set to 10%, 30%,
     50%, 70% and 90% of its run, and then the clock runs again so the fade finishes and the page takes the room. */
  async function fadeFrames(page, action, id) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    await page.click(`[data-action="${action}"]`);
    const frames = await page.evaluate(id => {
      const el = document.getElementById(id);
      const anims = el ? el.getAnimations() : [];
      return [0.1, 0.3, 0.5, 0.7, 0.9].map(f => {
        anims.forEach(a => {
          const t = a.effect.getComputedTiming();
          a.currentTime = (t.delay || 0) + Number(t.duration) * f;
        });
        const r = el && el.getBoundingClientRect();
        return {
          opacity: el ? Number(getComputedStyle(el).opacity) : null,
          width: r ? r.width : 0,
          left: r ? r.left : 0,
        };
      });
    }, id);
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 });
    await cdp.detach();
    return frames;
  }
  // Never wider or narrower than at its widest, and never off its place, while its opacity is part-way.
  const heldWhileFading = frames => {
    const part = frames.filter(f => f.opacity !== null && f.opacity > 0.02 && f.opacity < 0.98);
    expect(part.length).toBeGreaterThan(0);
    const widest = Math.max(...frames.map(f => f.width));
    for (const f of part) {
      expect(f.width).toBeCloseTo(widest, 0);
      expect(f.left).toBeCloseTo(part[0].left, 0);
    }
  };

  test('both panels fade in place and then the page takes the room', async ({ page }) => {
    await openDemo(page);
    const full = await sidebarWidth(page);
    heldWhileFading(await fadeFrames(page, 'toggleSidebar', 'sidebar-mount'));
    await expect.poll(() => sidebarWidth(page)).toBe(0);
    heldWhileFading(await fadeFrames(page, 'toggleSidebar', 'sidebar-mount'));
    await expect.poll(() => sidebarWidth(page)).toBe(full);
    heldWhileFading(await fadeFrames(page, 'toggleHelp', 'help-panel'));
    await expect.poll(() => helpWidth(page)).toBe(400);
    await page.click('[data-action="toggleHelp"]');
    await expect(page.locator('#help-panel')).toHaveCount(0);
    await page.evaluate(() => window.ClassResults.open('sci8', 'sci8a4', {}));
    await expect(page.locator('#class-results')).not.toHaveClass(/help-out|help-sliding/);
    expect(await page.evaluate(() => document.getElementById('class-results').getBoundingClientRect().width)).toBe(680);
    await page.click('#class-results [data-cr="close"]');
    await expect(page.locator('#class-results')).toHaveCount(0);
  });

  test('the lit tab changes at once', async ({ page }) => {
    await openDemo(page);
    await page.click('.tb-seg-link[data-href="/reports"]');
    await expect(page.locator('.tb-seg-active')).toHaveText('Reporting');
    await expect(page.locator('.tb-seg .seg-glide')).toHaveCount(0);
  });

  test('a slider drawn again changes at once', async ({ page }) => {
    await openDemo(page);
    const seen = await glideFrames(page, '.atb-show', '.atb-show .seg-btn:nth-child(2)', 300);
    expect(seen.every(([x]) => x === null)).toBe(true);
    await expect(page.locator('.atb-show .seg-btn:nth-child(2)')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('closing', () => {
  test.use({ reducedMotion: 'no-preference' });

  // Dialogs and menus close at once, with nothing left fading in the page
  // (Colin, Nov 11: "Close instantly").
  test('a dialog closes at once, even with motion on', async ({ page }) => {
    await openDemo(page);
    await page.evaluate(() => window.showConfirm('Delete?', 'Sure?', 'Delete', 'danger', () => {}));
    await expect(page.locator('.confirm-overlay')).toHaveCount(1);
    await page.keyboard.press('Escape');
    expect(await page.locator('.confirm-overlay').count()).toBe(0);
  });
});
