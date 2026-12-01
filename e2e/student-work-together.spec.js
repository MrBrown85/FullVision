import { test, expect } from '@playwright/test';
import { openDemo } from './student-screens.js';
import { fits } from './student-card-fake.js';

/* Work Together on the student's page (audio submissions plan, slice G2; artboards 69, 59, 60, 70), in Demo Mode
   at 320, 390 and 430 px, with the live site's CSP. Nothing leaves the browser. */

const SHOTS =
  '/private/tmp/claude-504/-Users-brown-colin-FullVision/829c2323-1b9b-4712-8b8d-6e4340b4e758/scratchpad/shots/teamstudent';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

async function toSend(page, preset, flag = true) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (flag)
    await page.addInitScript(() => {
      try {
        localStorage.setItem('fv-build-workTogether', '1');
      } catch (e) {
        /* about:blank has no storage */
      }
    });
  await openDemo(page, {}, 'demo-card-team' + (preset ? '-' + preset : ''));
  await page.getByRole('button', { name: 'Upcoming 1' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Send My Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Send' })).toBeVisible();
  return errors;
}

const code = page => page.locator('.sp-tm-code .sp-tm-boxes');
const typeCode = async (page, text) => {
  await page.locator('#sp-tm-code').fill(text);
};

for (const width of [320, 390, 430]) {
  test.describe(`at ${width} px`, () => {
    test.use({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });

    test('flag off: Send Your Work has no Work Together', async ({ page }) => {
      await toSend(page, '', false);
      await expect(page.locator('.sp-tm-block')).toHaveCount(0);
      await expect(page.getByText('Work Together')).toHaveCount(0);
    });

    test('start a group: the code, you alone, the wait for the teacher', async ({ page }) => {
      const errors = await toSend(page, '');
      const block = page.locator('.sp-tm-block');
      await expect(block.getByRole('heading', { name: 'Work Together' })).toBeVisible();
      await expect(block.getByText('Your teacher says OK first.')).toBeVisible();
      await expect(page.getByText('Same Group as Last Time')).toHaveCount(0);
      await fits(page);
      if (width === 390) await page.screenshot({ path: SHOTS + '/69.png' });
      await block.getByRole('button', { name: 'Start a Group' }).click();
      await expect(code(page)).toBeVisible();
      await expect(code(page).locator('.sp-tm-box')).toHaveCount(4);
      await expect(page.getByText('Waiting for Your Teacher’s OK')).toBeVisible();
      await expect(page.getByText('In Your Group · 1')).toBeVisible();
      await expect(page.getByText('Started It')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(0);
      await fits(page);
      await page.getByRole('button', { name: 'Leave the Group' }).click();
      await expect(page.getByRole('button', { name: 'Start a Group' })).toBeVisible();
    });

    test('a second person appears, remove, leave', async ({ page, browserName }) => {
      const errors = await toSend(page, 'started');
      // GitHub's runners are several times slower than a Mac: the same run with the CPU slowed four times.
      if (browserName === 'chromium' && width === 390) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      }
      await page.getByRole('button', { name: /^Your Group/ }).click();
      await expect(page.getByRole('heading', { name: 'Your Group’s Code' })).toBeVisible();
      await expect(page.getByText('In Your Group · 3')).toBeVisible();
      await expect(page.getByText('Waiting for Your Teacher’s OK')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(2);
      // Someone joins on another phone: the list follows without a press.
      await page.evaluate(() => {
        const w = window.TeamDataDemo.world();
        const t = Object.values(w.byAid)[0]
          .filter(x => x.members.some(m => m.id === 'demo-cece'))
          .pop();
        t.members.push({ id: 'demo-noor', at: new Date().toISOString() });
      });
      await expect(page.getByText('In Your Group · 4')).toBeVisible({ timeout: 6000 });
      await expect(page.getByText('Noor Al-Rashid')).toBeVisible();
      await fits(page);
      await page.getByRole('button', { name: 'Remove Noor Al-Rashid from the group' }).click();
      await expect(page.getByText('In Your Group · 3')).toBeVisible();
      await page.getByRole('button', { name: 'Add Our Work' }).click();
      await expect(page.getByRole('heading', { name: 'Check and Send' })).toBeVisible();
      await page.getByRole('button', { name: /^Your Group/ }).click();
      await page.getByRole('button', { name: 'Leave the Group' }).click();
      await expect(page.getByRole('heading', { name: 'Check and Send' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Start a Group' })).toBeVisible();
      expect(errors).toEqual([]);
    });

    test('Join With a Code: a wrong code, then the right one; pasting a whole code', async ({ page }) => {
      await toSend(page, '');
      await expect(page.getByText('Your teacher says OK first.')).toBeVisible();
      await expect(page.getByText('Same Group as Last Time')).toHaveCount(0);
      await page.getByRole('button', { name: 'Join With a Code' }).click();
      const join = page.getByRole('button', { name: 'Join the Group' });
      await expect(join).toBeDisabled();
      await typeCode(page, 'ab1k-3tv');
      await expect(page.locator('.sp-tm-box')).toHaveText(['B', 'K', 'T', 'V']);
      await expect(join).toBeEnabled();
      await fits(page);
      if (width === 390) await page.screenshot({ path: SHOTS + '/60.png' });
      await join.click();
      await expect(page.getByRole('alert')).toHaveText(/doesn't match a group/);
      await typeCode(page, 'KT');
      await expect(page.getByRole('alert')).toHaveCount(0);
      await expect(join).toBeDisabled();
      await page.locator('#sp-tm-code').fill('');
      await page.locator('#sp-tm-code').focus();
      await page.evaluate(() => {
        const el = document.getElementById('sp-tm-code');
        const dt = new DataTransfer();
        dt.setData('text', 'k t v m');
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true }));
        el.value = 'k t v m';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await expect(page.locator('.sp-tm-box')).toHaveText(['K', 'T', 'V', 'M']);
      await join.click();
      await expect(page.getByText('Waiting for Your Teacher’s OK')).toBeVisible();
      await expect(page.getByText('In Your Group · 3')).toBeVisible();
      await expect(page.getByText('Asked to Join')).toHaveCount(0);
      await fits(page);
    });

    test('a full group says so', async ({ page }) => {
      await toSend(page, '');
      await page.getByRole('button', { name: 'Join With a Code' }).click();
      await typeCode(page, 'HZPN');
      await page.getByRole('button', { name: 'Join the Group' }).click();
      await expect(page.getByRole('alert')).toHaveText('That group is full.');
    });

    test('waiting for the teacher, then the teacher answers', async ({ page }) => {
      await toSend(page, 'waiting');
      await page.getByRole('button', { name: /^Your Group/ }).click();
      await expect(page.getByText('Waiting for Your Teacher’s OK')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'You Can Start Now' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add Our Work' })).toBeVisible();
      await fits(page);
      if (width === 390) await page.screenshot({ path: SHOTS + '/70.png' });
      await page.evaluate(() => {
        Object.values(window.TeamDataDemo.world().byAid)[0].forEach(t => {
          if (t.members.some(m => m.id === 'demo-cece')) t.state = 'ok';
        });
      });
      await expect(page.getByText('Waiting for Your Teacher’s OK')).toHaveCount(0, { timeout: 6000 });
      await expect(page.getByRole('heading', { name: 'Your Group’s Code' })).toBeVisible();
      if (width === 390) await page.screenshot({ path: SHOTS + '/59.png' });
      await page.evaluate(() => {
        Object.values(window.TeamDataDemo.world().byAid)[0].forEach(t => {
          if (t.members.some(m => m.id === 'demo-cece')) t.state = 'no';
        });
      });
      await expect(page.getByText(/Your teacher said no to your group/)).toBeVisible({ timeout: 6000 });
      await expect(page.getByText(/keeps what you added yourself|Each of you keeps/)).toBeVisible();
      await fits(page);
    });

    test('refused: the Send screen says so, and a new group can start', async ({ page }) => {
      await toSend(page, 'refused');
      await expect(page.locator('.sp-tm-refused')).toContainText('Your teacher said no to your group');
      await expect(page.getByRole('button', { name: 'Start a Group' })).toBeVisible();
    });

    test('a long name stays on one line and Remove stays on the card, in both fonts', async ({ page }) => {
      await toSend(page, 'started');
      await page.getByRole('button', { name: /^Your Group/ }).click();
      await page.evaluate(() => {
        window.TeamDataDemo.world().byAid; // the piece's teams are made on first ask
        const t = Object.values(window.TeamDataDemo.world().byAid)[0].find(x =>
          x.members.some(m => m.id === 'demo-cece'),
        );
        t.members.push({ id: 'demo-long', at: new Date().toISOString() });
      });
      await page.evaluate(() => {
        window.TeamData.get = (
          get => aid =>
            get(aid).then(st => ({
              ...st,
              members: st.members.map(m =>
                m.id === 'demo-long' ? { ...m, name: 'Oluwaseun Adebayo-Richardson', initials: 'OA' } : m,
              ),
            }))
        )(window.TeamData.get);
      });
      await expect(page.getByText('Oluwaseun Adebayo-Richardson')).toBeVisible({ timeout: 6000 });
      for (const wide of [false, true]) {
        if (wide) await page.addStyleTag({ content: WIDE });
        await fits(page);
        for (const row of await page.locator('.sp-tm-person').all()) {
          const m = await row.evaluate(el => {
            const card = el.closest('.sp-tm-card').getBoundingClientRect();
            const name = el.querySelector('.sp-tm-name');
            const rm = el.querySelector('.sp-tm-remove');
            const r = rm ? rm.getBoundingClientRect() : null;
            return {
              lines: Math.round(
                name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight || 20),
              ),
              nameH: name.getBoundingClientRect().height,
              fs: parseFloat(getComputedStyle(name).fontSize),
              right: r ? r.right : 0,
              h: r ? r.height : 44,
              cardRight: card.right,
            };
          });
          expect(m.nameH).toBeLessThan(m.fs * 1.9);
          expect(m.right).toBeLessThanOrEqual(m.cardRight);
          expect(m.h).toBeGreaterThanOrEqual(44);
        }
      }
    });

    test('wide font: nothing spills', async ({ page }) => {
      await toSend(page, '');
      await page.addStyleTag({ content: WIDE });
      await fits(page);
      await page.getByRole('button', { name: 'Start a Group' }).click();
      await fits(page);
      for (const b of await page.locator('.sp-tm-box').all()) {
        const r = await b.evaluate(el => [el.scrollWidth, el.clientWidth]);
        expect(r[0]).toBeLessThanOrEqual(r[1]);
      }
    });
  });
}
