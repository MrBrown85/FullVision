import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { fits, named, contrast } from './student-card-fake.js';

/* The student's recording cards, feedback and revision (docs/plans/audio-submissions-plan.md, slice A4): Demo
   Mode with the `recordings` flag on, against the built site with the live site's CSP. Each state of the
   Assignments card (artboards 18, 20, 23, 24, 25), Your Feedback with its ▶ moments (32), Listen to Your Work
   (33) and Returned for Revision (22), at 320, 390 and 430 px, in the page's font and in a wide one. What moves
   with the playhead is proved with a stand-in player (a preset's parts are longer than the sound behind them);
   one test plays the real engine from the start. The timing tests run again with the CPU slowed 4×. Set
   FV_SHOTS to a folder to save a picture of each artboard's screen, named by its number. */

test.use({
  launchOptions: {
    args: chromiumArgs([
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ]),
  },
  permissions: ['microphone'],
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});

const WIDTHS = [320, 390, 430];
const SHOTS = process.env.FV_SHOTS || '';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const PIECE = 'The Conscription Crisis';

async function synthMic(page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const dest = ctx.createMediaStreamDestination();
      osc.frequency.value = 440;
      osc.connect(gain).connect(dest);
      osc.start();
      setInterval(() => (gain.gain.value = gain.gain.value > 0 ? 0 : 0.5), 500);
      return dest.stream;
    };
  });
}

/** Signs in to the sample card at a demo address and opens a tab. `segment` is To Do or Coming Up. */
async function start(page, preset, o = {}) {
  const { flag = true, slow = false, width = 390, wide = false, tab = 'assignments', segment = '' } = o;
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewportSize({ width, height: 844 });
  if (process.env.FV_SYNTH_MIC) await synthMic(page);
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  // Edit a Part (slice A3) is real now: pin RecEdit to a stand-in, or to nothing, so the real one cannot replace it when s/rec-edit.ts loads.
  // A setter that keeps the stand-in, not a read-only value: s/rec-edit.ts is a module, which is strict, so its
  // bridge line (window.RecEdit = RecEdit) would throw on a read-only property where the classic script's was ignored.
  await page.addInitScript(edit => {
    const stand = edit ? { open: a => (window.__edit = a) } : undefined;
    Object.defineProperty(window, 'RecEdit', { get: () => stand, set: () => {}, configurable: true });
  }, !!o.edit);
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.goto('/s/#demo-card-' + preset);
  if (wide) await page.addStyleTag({ content: WIDE });
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page
    .locator('.sp-tab[data-tab="' + tab + '"]')
    .locator('visible=true')
    .first()
    .click();
  if (segment) await page.getByRole('button', { name: new RegExp(segment) }).click();
  return errors;
}

const card = page => page.locator('.sp-piece', { hasText: PIECE });
const rc = page => card(page).locator('.sp-rc');
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: SHOTS + '/' + name + '.png' });
};

/** The Assignments card in one state: its words, its buttons, and that it fits and is named. */
const STATES = [
  {
    preset: 'rec-draft',
    segment: 'Coming Up',
    state: 'unfinished',
    words: ['Started · Not Handed In', '2 Parts · 4:52', /Last recorded/],
    button: 'Continue Recording',
    art: '23',
  },
  {
    preset: 'rec-partner',
    segment: 'Coming Up',
    state: 'partner',
    words: ['Your partner added Part 2', /· 4:05/, 'Not Handed In', '2 Parts · 7:45'],
    button: 'View Recording',
    art: '18',
  },
  {
    preset: 'rec-sent',
    segment: 'Coming Up',
    state: 'sent',
    words: ['Handed in by you', /3 Parts · 8:57/, 'Part 2', 'Your Partner · 4:05'],
    button: 'Play All',
    art: '20',
  },
  {
    preset: 'rec-late',
    segment: 'To Do',
    state: 'late',
    words: [/^Was due \w{3}, \w{3} \d+$/, 'Saved · Not Handed In', '3:40 in All'],
    button: 'Hand In Saved Parts',
    art: '24',
  },
  {
    preset: 'rec-closed',
    segment: 'To Do',
    state: 'closed',
    words: [
      'Your saved part was never handed in.',
      /This assignment closed \w{3} \d+\. Ask your teacher\./,
      '1 Part · 3:40',
    ],
    button: 'Play your saved parts',
    art: '25',
  },
  {
    preset: 'rec-revise',
    segment: 'To Do',
    state: 'revise',
    words: ['Returned for Revision', /^Hand it in again by \w{3}, \w{3} \d+$/],
    button: 'Revise Recording',
    art: '22c',
  },
];

for (const wide of [false, true]) {
  test.describe(wide ? 'in a wide font' : 'in the page’s font', () => {
    for (const s of STATES) {
      for (const width of WIDTHS) {
        test(`${s.state} card at ${width} px`, async ({ page }) => {
          const errors = await start(page, s.preset, { width, wide, segment: s.segment });
          const block = rc(page);
          await expect(block).toHaveAttribute('data-rc', s.state);
          for (const w of s.words) await expect(block.getByText(w).first()).toBeVisible();
          await expect(block.getByRole('button', { name: s.button })).toBeVisible();
          await fits(page);
          const wider = await block.evaluate(
            el =>
              [...el.querySelectorAll('*')].filter(
                e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible',
              ).length,
          );
          expect(wider).toBe(0);
          await named(page);
          if (!wide && width === 390) {
            await card(page).scrollIntoViewIfNeeded();
            await shot(page, s.art);
          }
          expect(errors).toEqual([]);
        });
      }
    }
  });
}

test.describe('the cards act', () => {
  for (const slow of [false, true]) {
    test(`Withdraw takes a sent recording back, Hand In Saved Parts sends a late one${slow ? ' (CPU slowed 4×)' : ''}`, async ({
      page,
    }) => {
      test.setTimeout(slow ? 90_000 : 30_000);
      test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
      await start(page, 'rec-sent', { slow, segment: 'Coming Up' });
      const question = page.getByRole('alertdialog', { name: 'Withdraw Work?' });
      await rc(page).getByRole('button', { name: 'Withdraw' }).click();
      await question.getByRole('button', { name: 'Cancel' }).click();
      await expect(rc(page)).toHaveAttribute('data-rc', 'sent');
      await rc(page).getByRole('button', { name: 'Withdraw' }).click();
      await question.getByRole('button', { name: 'Withdraw' }).click();
      await expect(rc(page)).toHaveAttribute('data-rc', 'unfinished');
      await expect(rc(page).getByRole('button', { name: 'Withdraw' })).toHaveCount(0);
    });
    test(`a late recording is sent from its card${slow ? ' (CPU slowed 4×)' : ''}`, async ({ page }) => {
      test.setTimeout(slow ? 90_000 : 30_000);
      test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
      await start(page, 'rec-late', { slow, segment: 'To Do' });
      await rc(page).getByRole('button', { name: 'Hand In Saved Parts' }).click();
      await expect(rc(page)).toHaveAttribute('data-rc', 'sent');
      await expect(rc(page).getByText('Handed in by you')).toBeVisible();
    });
  }

  test('Keep Going and View Recording open the recording; the tab badge counts a partner’s new part', async ({
    page,
  }) => {
    await start(page, 'rec-partner', { segment: 'Coming Up' });
    const badge = page
      .locator(
        '.sp-tabs-bottom .sp-tab[data-tab="assignments"] .sp-tab-badge, .sp-tab[data-tab="assignments"] .sp-tab-badge',
      )
      .locator('visible=true')
      .first();
    await expect(badge).toHaveText('1');
    await rc(page).getByRole('button', { name: 'View Recording' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(rc(page)).toBeVisible();
  });

  test('Play All on a sent card plays, and pauses; so does a part', async ({ page }) => {
    await start(page, 'rec-sent', { segment: 'Coming Up' });
    const all = rc(page).locator('[data-play^="all:"]');
    await all.click();
    await expect(all).toHaveClass(/is-playing/);
    await expect(all).toHaveAccessibleName('Pause Your Recording');
    await all.click();
    await expect(all).not.toHaveClass(/is-playing/);
    const one = rc(page).locator('[data-play="part:dp-2"]');
    await one.click();
    await expect(one).toHaveClass(/is-playing/);
    await expect(all).not.toHaveClass(/is-playing/);
  });
});

/** A stand-in for the player: the test moves the playhead and reads what the screen does. */
async function fakePlayer(page) {
  await page.evaluate(() => {
    window.AudioPlayer.create = opts => {
      const total = opts.segments.reduce((n, s) => n + (s.to - s.from), 0);
      const st = { t: 0, on: false, h: {} };
      const api = {
        play: () => ((st.on = true), Promise.resolve()),
        pause: () => (st.on = false),
        toggle: () => ((st.on = !st.on), Promise.resolve()),
        seek: ms => (st.t = ms),
        time: () => st.t,
        duration: () => total,
        playing: () => st.on,
        rate: r => (window.__rate = r),
        on: (n, f) => ((st.h[n] = f), () => {}),
        destroy: () => {},
      };
      window.__fake = { move: ms => ((st.t = ms), st.h.time && st.h.time(ms)), state: st };
      return api;
    };
  });
}

const feedback = async (page, o = {}) => {
  const errors = await start(page, 'rec-returned', { tab: 'learning', ...o });
  await page.locator('.sp-ml-row, .sp-side-row, .sp-row', { hasText: PIECE }).first().click();
  await expect(page.getByRole('button', { name: /Listen to Recording/ })).toBeVisible();
  return errors;
};

for (const wide of [false, true]) {
  test.describe(wide ? 'feedback in a wide font' : 'feedback in the page’s font', () => {
    for (const width of WIDTHS) {
      test(`Your Feedback and Listen to Recording at ${width} px`, async ({ page }) => {
        const errors = await feedback(page, { width, wide });
        const listen = page.getByRole('button', { name: /Listen to Recording/ });
        await expect(listen).toContainText('3 Parts · 8:57 · 2 Comments');
        // Your Result is the page's own level display; each criterion keeps its level and gains its moment.
        await expect(page.locator('.sp-fb-big')).not.toBeEmpty();
        await expect(page.locator('.sp-fb-row .sp-level')).toHaveCount(2);
        await expect(page.getByRole('button', { name: 'Hear Communicating at 2:14' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Hear Questioning and Predicting at 5:30' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Reflect on Feedback' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'What the Levels Mean' })).toHaveCount(0);
        await fits(page);
        await named(page);
        if (!wide && width === 390) await shot(page, '32');
        await listen.click();
        await expect(page.getByRole('heading', { name: 'Listen to Recording' })).toBeVisible();
        await expect(page.locator('.sp-rcl-comment')).toHaveCount(2);
        await expect(page.locator('.sp-rcl-tag')).toHaveCount(3);
        await expect(page.getByRole('button', { name: 'Reflect on Feedback' })).toBeVisible();
        await fits(page);
        await named(page);
        if (!wide && width === 390) await shot(page, '33');
        expect(errors).toEqual([]);
      });
    }
  });
}

test.describe('Listen to Recording plays', () => {
  for (const slow of [false, true]) {
    test(`a comment plays from its moment and lights as the playhead passes it${slow ? ' (CPU slowed 4×)' : ''}`, async ({
      page,
    }) => {
      test.setTimeout(slow ? 90_000 : 30_000);
      test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
      await feedback(page, { slow });
      await fakePlayer(page);
      await page.getByRole('button', { name: 'Hear Questioning and Predicting at 5:30' }).click();
      const [one, two] = [page.locator('.sp-rcl-comment').nth(0), page.locator('.sp-rcl-comment').nth(1)];
      // Tapping a moment on Your Feedback plays from it, with that comment marked Playing.
      await expect(two).toHaveAttribute('aria-current', 'true');
      await expect(two.locator('[data-rcl-now]')).toHaveText('Playing');
      expect(await page.evaluate(() => window.__fake.state.t)).toBe(330000);
      // The playhead moves; the lit comment follows it.
      await page.evaluate(() => window.__fake.move(100000));
      await expect(page.locator('.sp-rcl-comment[aria-current]')).toHaveCount(0);
      await page.evaluate(() => window.__fake.move(140000));
      await expect(one).toHaveAttribute('aria-current', 'true');
      await expect(one.locator('[data-rcl-now]')).toHaveText('Playing');
      await expect(two.locator('[data-rcl-now]')).toHaveText('');
      await expect(page.locator('[data-rcl-time]')).toHaveText('2:20 / 8:57');
      const played = await page.locator('[data-aw]').evaluate(el => el.style.getPropertyValue('--aw-played'));
      expect(parseFloat(played)).toBeCloseTo((140000 / 537000) * 100, 0);
      await page.evaluate(() => window.__fake.move(335000));
      await expect(two).toHaveAttribute('aria-current', 'true');
      // Tapping a comment, or its pin on the waveform, plays from its moment.
      await one.click();
      expect(await page.evaluate(() => window.__fake.state.t)).toBe(134000);
      await expect(one).toHaveAttribute('aria-current', 'true');
      await page.getByRole('button', { name: 'Comment at 5:30, Questioning and Predicting' }).click({ force: true });
      expect(await page.evaluate(() => window.__fake.state.t)).toBe(330000);
      await expect(two).toHaveAttribute('aria-current', 'true');
      // Pause shows; speed goes round 1×, 1.5×, 2×.
      await page.getByRole('button', { name: 'Pause' }).click();
      await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
      await expect(two.locator('[data-rcl-now]')).toHaveText('');
      const speed = page.getByRole('button', { name: 'Playback speed' });
      await speed.click();
      await expect(speed).toHaveText('1.5×');
      await speed.click();
      await expect(speed).toHaveText('2×');
    });
  }

  test('a teacher’s level-click mark is not a comment; it is the criterion’s moment', async ({ page }) => {
    await feedback(page);
    // The sample sends two marks (mk-…, no words) beside two comments: the list shows the comments only.
    await page.getByRole('button', { name: /Listen to Recording/ }).click();
    // Wait for the list to draw before reading it: read once too early it is empty.
    await expect(page.locator('.sp-rcl-comment')).toHaveCount(2);
    const ids = await page.locator('.sp-rcl-comment').evaluateAll(els => els.map(e => e.dataset.id));
    expect(ids.length).toBe(2);
    expect(ids.some(id => id.startsWith('mk-'))).toBe(false);
    expect(await page.locator('.aw-pin').count()).toBe(2);
  });

  test('the real player plays from the start, and Back returns to Your Feedback', async ({ page }) => {
    test.skip(
      test.info().project.name.startsWith('webkit'),
      'Playwright’s WebKit does not play sound: the screens are proved there, the sound in Chromium',
    );
    await feedback(page);
    await page.getByRole('button', { name: /Listen to Recording/ }).click();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.locator('[data-rcl-time]')).not.toHaveText(/^0:00 \//);
    await page.getByRole('button', { name: 'Pause' }).click();
    await page.getByRole('button', { name: 'Feedback', exact: true }).click();
    await expect(page.getByRole('button', { name: /Listen to Recording/ })).toBeVisible();
  });

  test('Reflect on Feedback opens the page’s own reflection', async ({ page }) => {
    await feedback(page);
    await page.getByRole('button', { name: /Listen to Recording/ }).click();
    await page.getByRole('button', { name: 'Reflect on Feedback' }).click();
    await expect(page.getByRole('heading', { name: 'Listen to Recording' })).toHaveCount(0);
    await expect(page.locator('.sp-reflect, [data-act^="reflect"]').first()).toBeVisible();
  });
});

const revision = async (page, o = {}) => {
  const errors = await start(page, 'rec-revise', { segment: 'To Do', ...o });
  await rc(page).getByRole('button', { name: 'Revise Recording' }).click();
  await expect(page.getByText('Returned for Revision').first()).toBeVisible();
  return errors;
};

for (const wide of [false, true]) {
  test.describe(wide ? 'revision in a wide font' : 'revision in the page’s font', () => {
    for (const width of WIDTHS) {
      test(`Returned for Revision at ${width} px`, async ({ page }) => {
        const errors = await revision(page, { width, wide, edit: true });
        await expect(page.getByText(/^Hand it in again by \w{3}, \w{3} \d+$/)).toBeVisible();
        await expect(page.getByText('Say more about why the 1944 crisis mattered, then send it again.')).toBeVisible();
        const parts = page.locator('.sp-rcr-part');
        await expect(parts).toHaveCount(3);
        await expect(parts.nth(0).locator('.sp-rcr-count')).toHaveText('1 Comment');
        await expect(parts.nth(0).getByText('Communicating')).toBeVisible();
        await expect(parts.nth(0).getByRole('button', { name: 'Record Again' })).toBeVisible();
        await expect(parts.nth(0).getByRole('button', { name: 'Edit' })).toBeVisible();
        await expect(parts.nth(1).getByText('Your partner redoes this part.')).toBeVisible();
        await expect(parts.nth(1).getByRole('button', { name: 'Record Again' })).toHaveCount(0);
        await expect(parts.nth(2).locator('.sp-rcr-count')).toHaveText('No Comments');
        await expect(page.getByRole('button', { name: 'Hand In Again' })).toBeVisible();
        await fits(page);
        await named(page);
        if (!wide && width === 390) {
          await page.setViewportSize({ width: 390, height: 1040 });
          await shot(page, '22');
        }
        expect(errors).toEqual([]);
      });
    }
  });
}

test.describe('revising a recording', () => {
  test('Edit shows only when Edit a Part exists', async ({ page }) => {
    await revision(page);
    await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  });

  test('Edit opens Edit a Part on the part', async ({ page }) => {
    await revision(page, { edit: true });
    await page.locator('.sp-rcr-part').nth(0).getByRole('button', { name: 'Edit' }).click();
    expect(await page.evaluate(() => window.__edit)).toEqual({ aid: 'demo-rec-1', partId: 'dp-1' });
  });

  for (const slow of [false, true]) {
    test(`Record Again, then Send Again${slow ? ' (CPU slowed 4×)' : ''}`, async ({ page }) => {
      test.setTimeout(slow ? 150_000 : 60_000);
      test.skip(
        test.info().project.name.startsWith('webkit'),
        'WebKit: layout only, no recording with a fake microphone',
      );
      test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
      await revision(page, { slow });
      const ok = await page.evaluate(() => window.AudioRecorder.support().record);
      test.skip(!ok, 'this browser cannot record with a fake microphone');
      await page.locator('.sp-rcr-part').nth(0).getByRole('button', { name: 'Record Again' }).click();
      await page.getByRole('button', { name: 'Start Recording' }).click();
      await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
      await page.waitForFunction(() => {
        const t = document.querySelector('[data-rtime]');
        const m = t && /(\d+):(\d+)/.exec(t.textContent);
        return !!m && +m[1] * 60 + +m[2] >= 2;
      });
      await page.getByRole('button', { name: 'Stop and save this part' }).click();
      await page.getByRole('button', { name: 'Keep Part' }).click();
      await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
      await page.getByRole('button', { name: 'Back' }).click();
      // Leaving the recording screens comes back to the revision, with the part marked.
      await expect(page.locator('.sp-rcr-redone')).toHaveText('Redone Today');
      await page.getByRole('button', { name: 'Hand In Again' }).click();
      await expect(rc(page)).toHaveAttribute('data-rc', 'sent');
    });
  }

  test('Send Again sends it and the card says so', async ({ page }) => {
    await revision(page);
    await page.getByRole('button', { name: 'Hand In Again' }).click();
    await expect(rc(page)).toHaveAttribute('data-rc', 'sent');
  });
});

test('Your Recording, past its due date, says Was due and offers Hand In Saved Parts', async ({ page }) => {
  await start(page, 'rec-late', { segment: 'To Do' });
  await rc(page).getByRole('button', { name: 'Record Another Part' }).click();
  await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
  await expect(page.locator('.sp-send-late-panel')).toHaveText(/^Was due \w{3}, \w{3} \d+$/);
  await expect(page.getByRole('button', { name: 'Hand In Late' })).toHaveCount(0);
  await fits(page);
  await named(page);
  await page.getByRole('button', { name: 'Hand In Saved Parts' }).click();
  await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
});

test('Your Recording, not late, has no Was due line and says Send Recording', async ({ page }) => {
  await start(page, 'rec-draft', { segment: 'Coming Up' });
  await rc(page).getByRole('button', { name: 'Continue Recording' }).click();
  await expect(page.locator('.sp-send-late-panel')).toHaveCount(0);
});

test.describe('with the build flag off', () => {
  for (const preset of ['rec-returned', 'rec-revise', 'rec-draft', 'rec-partner']) {
    test(`${preset}: the Assignments tab and My Learning are today’s`, async ({ page }) => {
      await start(page, preset, { flag: false });
      await expect(page.locator('.sp-rc, .sp-rcf-card, .sp-rcf-moment, [data-act^="rc-"]')).toHaveCount(0);
      await expect(card(page)).toHaveCount(0);
      expect(
        await page.evaluate(() => [
          window.RecCard.html({ id: 'demo-rec-1' }),
          window.RecCard.news(),
          window.RecFeedback.listenHtml({ id: 'demo-rec-1' }),
        ]),
      ).toEqual(['', 0, '']);
      await page.locator('.sp-tab[data-tab="learning"]').locator('visible=true').first().click();
      await expect(page.getByText(PIECE)).toHaveCount(0);
      await expect(page.locator('.sp-rc, .sp-rcf-card')).toHaveCount(0);
    });
  }

  test('the badge on Assignments is the page’s own count', async ({ page }) => {
    await start(page, 'send', { flag: false });
    const base = await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().innerText();
    const page2 = await page.context().newPage();
    await start(page2, 'rec-partner', { flag: false });
    expect(await page2.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().innerText()).toBe(
      base,
    );
  });
});

test('the new screens read at 4.5 to 1 or better', async ({ page }) => {
  await feedback(page);
  await contrast(page);
  await page.getByRole('button', { name: /Listen to Recording/ }).click();
  await contrast(page);
});
