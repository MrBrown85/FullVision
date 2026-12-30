import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { fits, named, contrast } from './student-card-fake.js';

/* Recording on the student's page (docs/plans/audio-submissions-plan.md, slice A2): Demo Mode with the
   `recordings` flag on, against the built site with the live site's CSP. Chromium's fake microphone is the
   microphone (FV_SYNTH_MIC=1, local only, for a Mac whose sandbox keeps that device from answering).
   Parts are kept by s/rec-data.ts's Demo Mode, so nothing leaves the browser. Everything again with the CPU
   slowed four times, and the screens in a wide font. */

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

const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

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

/** Signs in to the sample card at a demo address and opens Coming Up. */
async function start(page, preset, { flag = true, slow = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (process.env.FV_SYNTH_MIC) await synthMic(page);
  await page.addInitScript(on => localStorage.setItem('fv-build-recordings', on ? '1' : '0'), flag);
  if (slow) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }
  await page.goto('/s/#demo-card-' + preset);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Student Number').fill('1234567');
  await page.getByRole('button', { name: 'Yes' }).click();
  await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
  await page.getByRole('button', { name: /Coming Up/ }).click();
  return errors;
}

/** Playwright's WebKit may not record at all (no fake device): the tests that need a microphone say so and stop. */
async function canRecord(page) {
  const ok = await page.evaluate(() => window.AudioRecorder.support().record);
  test.skip(!ok, 'this browser cannot record with a fake microphone');
  // Playwright's WebKit records one take with the stand-in microphone, then the next never opens: the recording
  // flows are proven in Chromium, and WebKit proves the layout of every screen that needs no microphone.
  test.skip(test.info().project.name.startsWith('webkit'), 'WebKit: layout only, no recording with a fake microphone');
}

const piece = page => page.locator('.sp-piece', { hasText: 'The Conscription Crisis' });
// The piece's card opens the recording by Hand In My Work, or, once something is recorded, by its own card's button (s/rec-card.ts).
const openPiece = page =>
  piece(page).locator('button[data-act="send-open"], button[data-act="rc-open"]').first().click();
const names = page => page.locator('.sp-rec-row[data-part] .sp-rec-row-name').allInnerTexts();
const ids = page => page.locator('.sp-rec-row[data-part]').evaluateAll(rows => rows.map(r => r.dataset.part));

/** Records for about `s` seconds from the screen that has the button `from`, and lands on Listen Back. */
async function record(page, from, s = 2) {
  await page.getByRole('button', { name: from }).click();
  await page.getByRole('button', { name: 'Start Recording' }).click();
  await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
  await page.waitForFunction(n => {
    const t = document.querySelector('[data-rtime]');
    const m = t && /(\d+):(\d+)/.exec(t.textContent);
    return !!m && +m[1] * 60 + +m[2] >= n;
  }, s);
  await page.getByRole('button', { name: 'Stop and save this part' }).click();
  await expect(page.getByRole('heading', { name: 'Listen Back' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Keep Part' })).toBeEnabled();
}

for (const slow of [false, true]) {
  test.describe(slow ? 'with the CPU slowed 4×' : 'at full speed', () => {
    test('record a part, listen back, keep it, record another, rename, move, delete, send, unsend', async ({
      page,
    }) => {
      test.setTimeout(slow ? 150_000 : 60_000);
      test.skip(slow && test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
      const errors = await start(page, 'rec', { slow });
      await canRecord(page);
      await openPiece(page);
      await expect(page.getByRole('heading', { name: 'Choose How to Hand In' })).toBeVisible();
      // One filled choice: Record Here. Choose a File, Use the Camera and Write It Here are tinted, in that order.
      const filled = await page
        .locator('.sp-rec-choice, .sp-send-start > .sp-btn')
        .evaluateAll(els =>
          els.filter(e => getComputedStyle(e).backgroundColor === 'rgb(0, 102, 204)').map(e => e.textContent.trim()),
        );
      expect(filled).toEqual(['Record Here']);
      const order = await page
        .locator('.sp-rec-choice, .sp-send-start > .sp-btn')
        .evaluateAll(els =>
          els
            .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
            .map(e => e.textContent.trim()),
        );
      // Slice A3 adds Choose an Audio File and Paste a Link (s/rec-file.ts, s/rec-link.ts) under Record Here.
      expect(order).toEqual([
        'Record Here',
        'Choose Audio File',
        'Add Link',
        'Choose File',
        'Use Camera',
        'Write in FullVision',
      ]);
      await fits(page);

      // Part 1: recorded, listened to at 1.5×, kept.
      await record(page, 'Record Here');
      await fits(page);
      await page.getByRole('button', { name: 'Play Part 1' }).click();
      await expect(page.locator('[data-ptime="take"]')).not.toHaveText(/^0:00 \//);
      await page.getByRole('button', { name: 'Playback speed, 1 time' }).click();
      await expect(page.getByRole('button', { name: 'Playback speed, 1.5 times' })).toBeVisible();
      await page.getByRole('button', { name: /^Pause Part 1/ }).click();
      await page.getByRole('button', { name: 'Keep Part' }).click();
      await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
      await expect(page.locator('.sp-rec-chip')).toHaveText('Saved · Not Handed In');
      await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Continue: Record Part 2' })).toBeVisible();

      // Part 2.
      await record(page, 'Continue: Record Part 2');
      await page.getByRole('button', { name: 'Keep Part' }).click();
      await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
      await fits(page);
      await named(page);

      // Rename Part 1: 30 characters at most; unnamed stays "Part N".
      await page.getByRole('button', { name: 'Open Part 1' }).click();
      await page.getByRole('button', { name: 'Rename' }).click();
      const box = page.getByLabel(/Part 1 · You/);
      await expect(box).toBeFocused();
      await box.fill('The opening with a very long name that goes on');
      expect((await box.inputValue()).length).toBe(30);
      await box.fill('Opening');
      await page.getByRole('button', { name: 'Save Name' }).click();
      expect(await names(page)).toEqual(['Opening', 'Part 2']);

      // Move Part 2 up, then back down; the first and last cannot move past the ends.
      const before = await ids(page);
      await page.getByRole('button', { name: 'Open Part 2' }).click();
      await expect(page.getByRole('button', { name: 'Move Down' })).toBeDisabled();
      await page.getByRole('button', { name: 'Move Up' }).click();
      await expect.poll(() => ids(page)).toEqual([before[1], before[0]]);
      await expect(page.getByRole('button', { name: 'Move Up' })).toBeDisabled();
      await page.getByRole('button', { name: 'Close' }).click();

      // Delete asks first.
      await page
        .getByRole('button', { name: /^Open / })
        .first()
        .click();
      await page.getByRole('button', { name: 'Delete Part' }).click();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
      await page.getByRole('button', { name: 'Delete Part' }).click();
      await page.getByRole('button', { name: 'Delete Part' }).click();
      await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);

      // Play All, then Send and Unsend.
      await page.getByRole('button', { name: 'Play the recording' }).click();
      await expect(page.locator('[data-pwords="all"]')).toContainText('Pause ·');
      await page.getByRole('button', { name: 'Play the recording' }).click();
      await expect(page.locator('[data-pwords="all"]')).toContainText('Play All');
      await page.getByRole('button', { name: /^Hand In Recording|Hand In Saved Parts/ }).click();
      await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
      await expect(page.getByText(/^Recording · .* · 1 Part$/)).toBeVisible();
      await page.getByRole('button', { name: 'Withdraw' }).click();
      await page.getByRole('alertdialog', { name: 'Withdraw Work?' }).getByRole('button', { name: 'Withdraw' }).click();
      await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Hand In Recording|Hand In Saved Parts/ })).toBeVisible();
      expect(errors).toEqual([]);
    });
  });
}

test.describe('the flag, and the send screen as it was', () => {
  test('with the flag off, #demo-card-rec has no recording piece at all', async ({ page }) => {
    await start(page, 'rec', { flag: false });
    await expect(page.locator('.sp-piece', { hasText: 'The Conscription Crisis' })).toHaveCount(0);
  });

  test('with the flag off, #demo-card-send is as it was', async ({ page }) => {
    await start(page, 'send', { flag: false });
    await page
      .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
      .getByRole('button', { name: 'Hand In Work' })
      .click();
    await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record Here' })).toHaveCount(0);
    await expect(page.locator('.sp-rec-choose')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Use Camera' })).toBeVisible();
  });

  test("with the flag on, the sample class's own pieces are unchanged at #demo-card-send", async ({ page }) => {
    await start(page, 'send');
    await expect(page.locator('.sp-piece', { hasText: 'The Conscription Crisis' })).toHaveCount(0);
    await page
      .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
      .getByRole('button', { name: 'Hand In Work' })
      .click();
    await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record Here' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Use Camera' })).toBeVisible();
  });
});

test.describe('things go wrong', () => {
  test('a blocked microphone says what to do, and Try Again works once it is allowed', async ({ page }) => {
    // A GitHub runner has no microphone and WebKit on Linux has no stand-in for one (Chromium's is a launch
    // switch), so the page rightly says "We Can't Find a Microphone" before it asks for the blocked one.
    test.skip(
      test.info().project.name.startsWith('webkit') && process.platform === 'linux',
      'no microphone on the runner',
    );
    await start(page, 'rec');
    await page.evaluate(() => {
      window.__real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async () => {
        const e = new Error('blocked');
        e.name = 'NotAllowedError';
        throw e;
      };
    });
    await openPiece(page);
    await page.getByRole('button', { name: 'Record Here' }).click();
    await expect(page.getByRole('heading', { name: 'Microphone Blocked' })).toBeVisible();
    await expect(page.getByText('Click the lock beside the web address.')).toBeVisible();
    await expect(page.getByText('Open Settings, then Safari.')).toBeVisible();
    await fits(page);
    await named(page);
    await page.evaluate(() => (navigator.mediaDevices.getUserMedia = window.__real));
    await page.getByRole('button', { name: 'Try Again' }).click();
    // The microphone opens on Get Ready; nothing records until Start Recording.
    await expect(page.getByRole('button', { name: 'Start Recording' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stop and save this part' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
  });

  test('a recording cut off by a reload is found again, and Save Recording keeps it', async ({ page }) => {
    await start(page, 'rec');
    await canRecord(page);
    await openPiece(page);
    await page.getByRole('button', { name: 'Record Here' }).click();
    await page.getByRole('button', { name: 'Start Recording' }).click();
    await page.waitForFunction(() => /0:0[4-9]/.test(document.querySelector('[data-rtime]')?.textContent || ''));
    // A refresh keeps the sample signed in until Sign Out (Colin, Dec 5 2026).
    await page.reload();
    await page.locator('.sp-tab[data-tab="assignments"]').locator('visible=true').first().click();
    await page.getByRole('button', { name: /Coming Up/ }).click();
    await openPiece(page);
    await expect(page.getByRole('heading', { name: /^Recording Stopped at 0:0\d$/ })).toBeVisible();
    await expect(page.getByText(/^Saved up to 0:0\d\.$/)).toBeVisible();
    await fits(page);
    await named(page);
    await page.getByRole('button', { name: 'Save Recording' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  });

  test('a quiet microphone brings up No Sound Detected, and a part that is still going up holds the send', async ({
    page,
  }) => {
    await start(page, 'rec-partner');
    await canRecord(page);
    await page.evaluate(() => {
      navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
      window.RecData.addPart = (aid, file, onProgress) => new Promise(() => onProgress(0.4));
    });
    await openPiece(page);
    await page.getByRole('button', { name: 'Continue: Record Part 3' }).click();
    // Get Ready already says so, before anything is recorded.
    await expect(page.getByRole('alert').filter({ hasText: 'No Sound Detected' })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: 'Start Recording' }).click();
    await page.getByRole('button', { name: 'Stop and save this part' }).click({ timeout: 10_000 });
    await page.getByRole('button', { name: 'Keep Part' }).click();
    await expect(page.getByRole('progressbar', { name: 'Part 3 uploading' })).toHaveAttribute('aria-valuenow', '40');
    await expect(page.getByRole('button', { name: 'Uploading Part 3' })).toBeDisabled();
    await fits(page);
  });

  test('Cancel on a long recording asks before it throws the recording away', async ({ page }) => {
    await start(page, 'rec');
    await canRecord(page);
    await openPiece(page);
    await page.getByRole('button', { name: 'Record Here' }).click();
    await page.getByRole('button', { name: 'Start Recording' }).click();
    await page.waitForFunction(() => /0:0[4-9]/.test(document.querySelector('[data-rtime]')?.textContent || ''));
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByText('Delete Recording?')).toBeVisible();
    await page.getByRole('button', { name: 'Keep Recording' }).click();
    await expect(page.getByText('Delete Recording?')).toBeHidden();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
  });
});

test.describe('Your Recording', () => {
  test("a partner's new part is marked, and only the person who recorded a part can record it again or delete it", async ({
    page,
  }) => {
    await start(page, 'rec-partner');
    await openPiece(page);
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(page.locator('.sp-rec-new')).toHaveCount(1);
    await expect(page.locator('.sp-rec-length')).toContainText('7:45 of 8:00');
    await page.getByRole('button', { name: 'Open Part 2' }).click();
    await expect(page.getByRole('button', { name: 'Rename' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Move Up' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Record Again' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Delete Part' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Edit \(Trim and Cut\)/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Open Part 1' }).click();
    await expect(page.getByRole('button', { name: 'Record Again' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete Part' })).toBeVisible();
  });

  test('a part is moved by its handle: dragged, or with the arrow keys', async ({ page }) => {
    await start(page, 'rec-draft');
    await openPiece(page);
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
    expect(await ids(page)).toEqual(['dp-1', 'dp-2']);
    const handle = page.getByRole('button', { name: 'Drag to move Part 1' });
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + i * 14);
    await expect(page.locator('.sp-rec-row.is-drag')).toHaveCount(1);
    await page.mouse.up();
    await expect.poll(() => ids(page)).toEqual(['dp-2', 'dp-1']);
    await page.getByRole('button', { name: 'Drag to move Part 2' }).focus();
    await page.keyboard.press('ArrowUp');
    await expect.poll(() => ids(page)).toEqual(['dp-1', 'dp-2']);
  });

  test('Record Again on a saved part takes its place', async ({ page }) => {
    await start(page, 'rec-draft');
    await canRecord(page);
    await openPiece(page);
    await page.getByRole('button', { name: 'Open Part 2' }).click();
    await page.getByRole('button', { name: 'Record Again' }).click();
    await page.getByRole('button', { name: 'Start Recording' }).click();
    await page.waitForFunction(() => /0:0[2-9]/.test(document.querySelector('[data-rtime]')?.textContent || ''));
    await page.getByRole('button', { name: 'Stop and save this part' }).click();
    await page.getByRole('button', { name: 'Keep Part' }).click();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
    const now = await ids(page);
    expect(now[0]).toBe('dp-1');
    expect(now[1]).not.toBe('dp-2');
  });

  test('a sent recording opens read-only with Withdraw', async ({ page }) => {
    await start(page, 'rec-sent');
    await openPiece(page);
    await expect(page.locator('.sp-rec-chip')).toHaveText('Handed In');
    await expect(page.locator('.sp-rec-handle')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Open / })).toHaveCount(0);
    const withdraw = page.getByRole('button', { name: 'Withdraw' });
    const question = page.getByRole('alertdialog', { name: 'Withdraw Work?' });
    await withdraw.click();
    await expect(question).toContainText('returns to Assignments. After grading starts, ask your teacher instead.');
    await question.getByRole('button', { name: 'Cancel' }).click();
    await expect(question).toHaveCount(0);
    await expect(page.locator('.sp-rec-chip')).toHaveText('Handed In');
    await expect(withdraw).toBeFocused();
    await withdraw.click();
    await question.getByRole('button', { name: 'Withdraw' }).click();
    await expect(page.getByRole('button', { name: 'Hand In Recording' })).toBeVisible();
  });
});

test.describe('Show Script', () => {
  test('appears with Write in FullVision writing, scrolls by itself and changes size', async ({ page }) => {
    await start(page, 'rec');
    await canRecord(page);
    await openPiece(page);
    await page.getByRole('button', { name: 'Record Here' }).click();
    await page.getByRole('button', { name: 'Start Recording' }).click();
    await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('switch', { name: 'Show Script' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Write in FullVision' }).click();
    await page.locator('[contenteditable="true"], textarea').first().click();
    for (let i = 0; i < 12; i++) {
      await page.keyboard.type('Line ' + i + ' of what I want to say about the conscription crisis in my own words.');
      await page.keyboard.press('Enter');
    }
    await page.getByRole('button', { name: 'Back' }).first().click();
    await page.getByRole('button', { name: 'Record Here' }).click();
    await page.getByRole('button', { name: 'Start Recording' }).click();
    await expect(page.getByRole('switch', { name: 'Show Script' })).toHaveAttribute('aria-checked', 'true', {
      timeout: 10000,
    });
    await expect(page.getByText('Script', { exact: true })).toBeVisible();
    await expect(page.locator('.sp-rec-line.is-now')).toHaveCount(1);
    const size = () => page.locator('#sp-rec-script').evaluate(el => getComputedStyle(el).fontSize);
    const was = await size();
    await page.getByRole('button', { name: 'Larger text' }).click();
    expect(await size()).not.toBe(was);
    await page.getByRole('switch', { name: 'Scroll by Itself' }).click();
    await page.getByRole('button', { name: 'Fast' }).click();
    await expect(page.getByRole('button', { name: 'Fast' })).toHaveAttribute('aria-pressed', 'true');
    await expect
      .poll(() => page.locator('#sp-rec-script').evaluate(el => el.scrollTop), { timeout: 10_000 })
      .toBeGreaterThan(20);
    await fits(page);
    await page.getByRole('switch', { name: 'Show Script' }).click();
    await expect(page.getByText('Script', { exact: true })).toHaveCount(0);
  });
});

test.describe('fit', () => {
  for (const width of [320, 390, 430]) {
    for (const wide of [false, true]) {
      test(`every screen fits at ${width} px${wide ? ' in a wide font' : ''}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await start(page, 'rec-partner');
        if (wide) await page.addStyleTag({ content: WIDE });
        const over = async what => {
          await fits(page);
          const clipped = await page.evaluate(() =>
            [...document.querySelectorAll('#app button, #app .sp-rec-row-name, #app .sp-rec-row-line')]
              .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
              .map(el => el.textContent.trim().slice(0, 40)),
          );
          expect(clipped, what).toEqual([]);
        };
        await openPiece(page);
        await over('your recording');
        await page.getByRole('button', { name: 'Open Part 1' }).click();
        await over("a part's sheet");
        await page.getByRole('button', { name: 'Rename' }).click();
        await over('rename');
        await page.getByRole('button', { name: 'Cancel' }).click();
        if (test.info().project.name.startsWith('webkit')) return;
        await page.getByRole('button', { name: 'Continue: Record Part 3' }).click();
        await over('get ready');
        await page.getByRole('button', { name: 'Start Recording' }).click();
        await page.getByRole('button', { name: 'Stop and save this part' }).waitFor({ timeout: 10000 });
        await over('record');
        await page.waitForFunction(() => /0:0[1-9]/.test(document.querySelector('[data-rtime]')?.textContent || ''));
        await page.getByRole('button', { name: 'Stop and save this part' }).click();
        await expect(page.getByRole('heading', { name: 'Listen Back' })).toBeVisible();
        await over('listen back');
      });
    }
  }

  test('the colours pass contrast on Your Recording', async ({ page }) => {
    await start(page, 'rec-partner');
    await openPiece(page);
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await contrast(page);
  });
});
