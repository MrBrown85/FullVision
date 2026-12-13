import { test, expect } from '@playwright/test';
import { mockAuth, seedCourse, seedStudents, seedAssessments, gotoApp, TEST_ASSESSMENT } from './helpers.js';

// The slanted Scores header is just tall enough for its titles, and a height
// the teacher drags to is kept.

test.describe('Scores header height', () => {
  test('fits short titles and keeps a dragged height', async ({ page }) => {
    await mockAuth(page);
    await seedCourse(page);
    await seedStudents(page);
    await seedAssessments(page, [{ ...TEST_ASSESSMENT, title: 'Quiz 1' }]);
    await gotoApp(page, '/gradebook');
    const height = () => page.evaluate(() => document.querySelector('.gb-grid-colhead').getBoundingClientRect().height);
    expect(await height()).toBeLessThan(150);

    const handle = await page.locator('.gb-header-resize-handle').boundingBox();
    await page.mouse.move(handle.x + 200, handle.y + 3);
    await page.mouse.down();
    await page.mouse.move(handle.x + 200, handle.y + 63);
    await page.mouse.up();
    const dragged = await height();
    await page.reload();
    await expect(page.locator('.gb-grid-colhead').first()).toBeVisible();
    expect(await height()).toBe(dragged);
  });

  /* A save still in the outbox when the page is opened again: the reload asks bootstrap_teacher before the
     save reaches the server, so its answer holds the old height, and start-up put that on screen (Dec 13 2026:
     the header came back at 100, about one run in six). The seed scripts rewrite this device's copy of the
     settings on every load, so the height can only come back from the outbox. The save is refused before the
     reload (window.__e2eFailWrites), so it waits; on the reload bootstrap_teacher's answer, read before the save
     arrived, is held until the save has been answered ('sent'), or the save is still on its way when the answer
     is taken ('waiting'). */
  for (const when of ['sent', 'waiting']) {
    test(`keeps a dragged height whose save had not gone when the page was opened again (${when})`, async ({
      page,
    }) => {
      await mockAuth(page);
      await seedCourse(page);
      await seedStudents(page);
      await seedAssessments(page, [{ ...TEST_ASSESSMENT, title: 'Quiz 1' }]);
      await page.addInitScript(when => {
        if (!sessionStorage.getItem('e2e-reloaded')) return;
        const sb = window._supabase;
        const rpc = sb.rpc;
        if (when === 'waiting') window.__e2eWriteDelayMs = 1500;
        let saved;
        const answered = new Promise(resolve => (saved = resolve));
        sb.rpc = function (name, params) {
          const res = rpc.call(this, name, params);
          if (name === 'patch_teacher_preferences') res.then(saved);
          if (name === 'bootstrap_teacher' && when === 'sent') return res.then(answer => answered.then(() => answer));
          return res;
        };
      }, when);
      await gotoApp(page, '/gradebook');
      const height = () =>
        page.evaluate(() => document.querySelector('.gb-grid-colhead').getBoundingClientRect().height);
      await page.evaluate(() => (window.__e2eFailWrites = true));
      const handle = await page.locator('.gb-header-resize-handle').boundingBox();
      await page.mouse.move(handle.x + 200, handle.y + 3);
      await page.mouse.down();
      await page.mouse.move(handle.x + 200, handle.y + 63);
      await page.mouse.up();
      const dragged = await height();
      expect(dragged).toBe(160);
      await expect.poll(() => page.evaluate(() => window.v2Queue.queued('patch_teacher_preferences').length)).toBe(1);
      await page.evaluate(() => sessionStorage.setItem('e2e-reloaded', '1'));
      await page.reload();
      await expect(page.locator('.gb-grid-colhead').first()).toBeVisible();
      // The save goes once the reload's sign-in check has passed, and the server then holds it.
      await expect
        .poll(() =>
          page.evaluate(() => JSON.parse(sessionStorage.getItem('e2e-server-dashboard-prefs') || '{}').view || {}),
        )
        .toEqual({ gb_headerHeight: '160' });
      await expect.poll(height).toBe(dragged);
      await expect.poll(() => page.evaluate(() => window.v2Queue.queued('patch_teacher_preferences').length)).toBe(0);
      expect(await height()).toBe(dragged);
    });
  }

  /* A height dragged to on another computer, which this one's server answer brings, when the page here was
     drawn from this computer's saved copy before the answer came. Opening the Gradebook saves the class that is
     already open (setActiveCourse), which start-up took for a change made since the draw and kept this
     computer's copy of every setting over the answer's (Dec 13 2026). */
  test('takes a height dragged to on another computer when the page was drawn before the answer', async ({ page }) => {
    await mockAuth(page);
    await seedCourse(page);
    await seedStudents(page);
    await seedAssessments(page, [{ ...TEST_ASSESSMENT, title: 'Quiz 1' }]);
    await page.addInitScript(() => {
      if (!sessionStorage.getItem('e2e-reloaded')) return;
      // bootstrap_teacher answers once the Scores header has been drawn.
      const drawn = new Promise(resolve => {
        const look = () => (document.querySelector('.gb-grid-colhead') ? resolve() : requestAnimationFrame(look));
        look();
      });
      const sb = window._supabase;
      const rpc = sb.rpc;
      sb.rpc = function (name, params) {
        const res = rpc.call(this, name, params);
        if (name === 'bootstrap_teacher') return res.then(answer => drawn.then(() => answer));
        return res;
      };
    });
    await gotoApp(page, '/gradebook');
    const height = () => page.evaluate(() => document.querySelector('.gb-grid-colhead').getBoundingClientRect().height);
    expect(await height()).toBe(100);
    // The other computer's drag, as the server holds it.
    await page.evaluate(() => {
      sessionStorage.setItem('e2e-server-dashboard-prefs', JSON.stringify({ view: { gb_headerHeight: '160' } }));
      sessionStorage.setItem('e2e-reloaded', '1');
    });
    await page.reload();
    await expect(page.locator('.gb-grid-colhead').first()).toBeVisible();
    await expect.poll(height).toBe(160);
    expect(await page.evaluate(() => window.getViewPref('gb_headerHeight'))).toBe('160');
  });

  // The height is worked out from the titles' text before the draw is
  // written: it must be what measuring each drawn title gives.
  test('a redraw sizes the header as measuring the titles on the page does', async ({ page }) => {
    await mockAuth(page);
    await seedCourse(page);
    await seedStudents(page);
    await seedAssessments(page, [
      { ...TEST_ASSESSMENT, title: 'Quiz 1' },
      { ...TEST_ASSESSMENT, id: 'a-long', title: 'Ecosystems and Energy Flow Lab' },
    ]);
    await gotoApp(page, '/gradebook');
    const height = () => page.evaluate(() => document.querySelector('.gb-grid-colhead').getBoundingClientRect().height);
    const measured = () =>
      page.evaluate(() => {
        const ctx = document.createElement('canvas').getContext('2d');
        let widest = 0;
        document
          .querySelectorAll('#gb-colheads .gb-scores-assess-name, #gb-colheads .gb-scores-assess-meta')
          .forEach(el => {
            const cs = getComputedStyle(el);
            ctx.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
            widest = Math.max(widest, ctx.measureText(el.textContent).width);
          });
        return Math.max(100, Math.min(170, Math.ceil((widest + 48) / Math.SQRT2)));
      });
    const want = await measured();
    expect(want).toBeGreaterThan(100);
    expect(await height()).toBe(want);
    // Competencies and back: the Scores header drawn again.
    await page.locator('[data-action="setView"][data-mode="detailed"]').click();
    await page.locator('[data-action="setView"][data-mode="scores"]').click();
    await expect(page.locator('.gb-grid-colhead').first()).toBeVisible();
    expect(await height()).toBe(want);
  });
});
