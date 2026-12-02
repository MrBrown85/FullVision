/**
 * TakeSync on the student page (docs/plans/audio-submissions-plan.md, "A take is saved to the server as it is recorded").
 * Nothing calls it yet, so with the recordings flag off and on the page loads and signs in as before with no error, and
 * the seam is there with its Demo half: a take's pieces are saved and recovered, and what a dead network left unsent in the
 * device's real store (IndexedDB) is sent by the next session's carry. The contract itself is tests/take-contract.test.js.
 */
import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 375, height: 700 }, isMobile: true, hasTouch: true });

async function open(page, flag) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  await page.goto('/s/#demo-card');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await expect(page.locator('.sp-tab[data-tab]').locator('visible=true').first()).toBeVisible();
  return errors;
}

for (const flag of [false, true]) {
  test(`the student page loads with the recordings flag ${flag ? 'on' : 'off'}, and TakeSync is there`, async ({
    page,
  }) => {
    const errors = await open(page, flag);
    const names = await page.evaluate(() => Object.keys(window.TakeSync).sort());
    expect(names).toEqual(
      expect.arrayContaining([
        'begin',
        'push',
        'flush',
        'closing',
        'kept',
        'dropped',
        'unfinished',
        'recover',
        'carry',
      ]),
    );
    expect(errors).toEqual([]);
  });
}

test('pieces are saved and recovered, and a dead network’s unsent pieces are carried by the next session', async ({
  page,
}) => {
  await open(page, true);
  const out = await page.evaluate(async () => {
    const until = async ok => {
      for (let i = 0; i < 100 && !(await ok()); i++) await new Promise(r => setTimeout(r, 50));
    };
    const D = window.TakeSyncDemo;
    D.sim.reset();
    const mk = () => window.TakeSyncMake({ demo: true, student: 'stu-1' }); // the page's real IndexedDB store
    const piece = n => new Blob([new Uint8Array(8).fill(n)], { type: 'audio/webm' });
    const a = mk();
    const take = a.begin('w1', { mime: 'audio/webm' });
    [0, 1, 2].forEach(n => a.push(take, n, piece(n + 1), 10000));
    await until(() => D.server.pieces('w1', 'stu-1').length === 3);
    const first = {
      pieces: D.server.pieces('w1', 'stu-1'),
      rec: await a.recover('w1').then(r => ({ ms: r.ms, size: r.blob.size })),
    };
    D.sim.reset();
    D.sim.network(false);
    const b = mk();
    const t2 = b.begin('w2', { mime: 'audio/webm' });
    [0, 1].forEach(n => b.push(t2, n, piece(n + 1), 10000));
    await until(async () => (await b.device.keys()).length === 2);
    b.signedOut();
    const held = (await b.device.keys()).length;
    D.sim.network(true);
    const c = mk();
    const carried = await c.carry();
    await until(async () => D.server.pieces('w2', 'stu-1').length === 2 && !(await c.device.keys()).length);
    return { first, held, carried, sent: D.server.pieces('w2', 'stu-1'), left: (await c.device.keys()).length };
  });
  expect(out.first).toEqual({ pieces: [0, 1, 2], rec: { ms: 30000, size: 24 } });
  expect(out.held).toBe(2);
  expect(out.carried).toEqual({ queued: 2, wiped: 0 });
  expect(out.sent).toEqual([0, 1]);
  expect(out.left).toBe(0);
});
