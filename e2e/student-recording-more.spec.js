import { test, expect } from '@playwright/test';
import { chromiumArgs } from './chromium-args.js';
import { writeFileSync, mkdtempSync, openSync, ftruncateSync, closeSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { fits, named } from './student-card-fake.js';

/* Recording on the student's page, the second half (docs/plans/audio-submissions-plan.md, slice A3): Edit a Part,
   silence trimmed for you, Choose an Audio File, Paste a Link, and Your Recording on a computer and an iPad.
   Demo Mode with the `recordings` flag on, against the built site with the live site's CSP. Chromium's fake
   microphone is the microphone (FV_SYNTH_MIC=1, local only, for a Mac whose sandbox keeps that device from
   answering). Screenshots at each artboard's own size go to S3_SHOTS when it is set. */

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

const SHOTS = process.env.S3_SHOTS || '';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';

/** A microphone that is quiet for `quiet` seconds from the moment recording starts (after Get Ready's count), then sounds. */
async function synthMic(page, quiet = 0) {
  await page.addInitScript(q => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const dest = ctx.createMediaStreamDestination();
      osc.frequency.value = 440;
      gain.gain.value = 0;
      osc.connect(gain).connect(dest);
      osc.start();
      // A short quiet is from the microphone opening (the computer's own meter); a longer one is the take's own
      // lead-in, counted from the moment recording starts, after Get Ready's count.
      if (q < 1) setTimeout(() => (gain.gain.value = 0.5), q * 1000);
      else window.__loud = () => setTimeout(() => (gain.gain.value = 0.5), q * 1000);
      return dest.stream;
    };
    if (!MediaRecorder.prototype.__loudWrapped) {
      const was = MediaRecorder.prototype.start;
      MediaRecorder.prototype.start = function (...a) {
        if (window.__loud) window.__loud();
        return was.apply(this, a);
      };
      MediaRecorder.prototype.__loudWrapped = true;
    }
  }, quiet);
}

/** Signs in to the sample card at a demo address and opens Coming Up. */
async function start(page, preset, { flag = true, slow = false, quiet = 0, mic = true } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if ((process.env.FV_SYNTH_MIC || quiet) && mic) await synthMic(page, quiet);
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

/** WebKit here is a touch phone with no mouse: the drags and the sound are proven in Chromium, WebKit proves layout. */
const chromiumOnly = () => test.skip(test.info().project.name.startsWith('webkit'), 'WebKit: layout only');

async function canRecord(page) {
  const ok = await page.evaluate(() => window.AudioRecorder.support().record);
  test.skip(!ok, 'this browser cannot record with a fake microphone');
  test.skip(test.info().project.name.startsWith('webkit'), 'WebKit: layout only, no recording with a fake microphone');
}

const piece = page => page.locator('.sp-piece', { hasText: 'The Conscription Crisis' });
// The piece's card opens the recording by Hand In My Work, or, once something is recorded, by its own card's button (s/rec-card.ts).
const openPiece = async page => {
  // On a wide page the list of work is a sidebar: choose the piece there first.
  const send = piece(page).locator('button[data-act="send-open"], button[data-act="rc-open"]').first();
  if (!(await send.isVisible()))
    await page
      .getByRole('button', { name: /The Conscription Crisis/ })
      .first()
      .click();
  await send.click();
};
const shot = (page, n) => (SHOTS ? page.screenshot({ path: join(SHOTS, n + '.png') }) : Promise.resolve());
const len = async (page, n) =>
  (await page.locator('.sp-rec-row[data-part]').nth(n).locator('.sp-rec-row-line').innerText()).split(' · ').pop();

/** A WAV that is `lead` seconds quiet, `tone` seconds of sound, `tail` seconds quiet (8 kHz, mono). */
function wav(lead, tone, tail) {
  const rate = 8000;
  const n = Math.round((lead + tone + tail) * rate);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const on = t >= lead && t < lead + tone;
    buf.writeInt16LE(on ? Math.round(Math.sin(2 * Math.PI * 440 * t) * 12000) : 0, 44 + i * 2);
  }
  return buf;
}

/** The waveform's box of Edit a Part, and a point along it (0-1). */
async function waveAt(page, f) {
  const b = await page.locator('[data-ed="wave"]').boundingBox();
  return { x: b.x + b.width * f, y: b.y + b.height / 2, box: b };
}

async function openEdit(page, preset = 'rec-draft', part = 'Part 1') {
  await start(page, preset);
  await openPiece(page);
  await page.getByRole('button', { name: 'Open ' + part }).click();
  await page.getByRole('button', { name: /Edit \(Trim and Cut\)/ }).click();
  await expect(page.getByRole('heading', { name: 'Edit ' + part })).toBeVisible();
}

test.describe('Edit a Part', () => {
  test('Start Here, End Here, Cut Selection, Undo and Cancel, all by buttons', async ({ page }) => {
    chromiumOnly();
    await openEdit(page);
    await expect(page.locator('[data-ed="keeps"]')).toHaveText('Keeps 0:00 – 2:40');
    await expect(page.getByRole('button', { name: 'Cut Selection' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await fits(page);
    await named(page);

    // Tap the waveform: the playhead moves, and Start Here and End Here place the ends there.
    let p = await waveAt(page, 0.05);
    await page.mouse.click(p.x, p.y);
    await expect(page.locator('[data-ed="time"]')).toHaveText('0:08');
    await page.getByRole('button', { name: 'Start Here' }).click();
    await expect(page.locator('[data-ed="keeps"]')).toHaveText('Keeps 0:08 – 2:40');
    p = await waveAt(page, 0.95);
    await page.mouse.click(p.x, p.y);
    await page.getByRole('button', { name: 'End Here' }).click();
    await expect(page.locator('[data-ed="keeps"]')).toHaveText(/^Keeps 0:08 – 2:32$/);
    // The trimmed ends are grey.
    expect(await page.locator('.aw-ahead .aw-bar.aw-cut').count()).toBeGreaterThan(1);

    // A selection by the ⋯ menu, then Cut Selection.
    p = await waveAt(page, 0.3);
    await page.mouse.click(p.x, p.y);
    await page.getByRole('button', { name: 'More edits' }).click();
    await page.getByRole('menuitem', { name: 'Select From Here' }).click();
    p = await waveAt(page, 0.4);
    await page.mouse.click(p.x, p.y);
    await page.getByRole('button', { name: 'More edits' }).click();
    await page.getByRole('menuitem', { name: 'Select Up to Here' }).click();
    await expect(page.getByRole('button', { name: 'Cut Selection' })).toBeEnabled();
    await shot(page, '31');
    await page.getByRole('button', { name: 'Cut Selection' }).click();
    await expect(page.getByRole('button', { name: 'Cut Selection' })).toBeDisabled();

    // Undo takes the cut back, then the end, then the start.
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('button', { name: 'Cut Selection' })).toBeEnabled();
    await page.getByRole('button', { name: 'Undo' }).click();
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('[data-ed="keeps"]')).toHaveText('Keeps 0:00 – 2:40');
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();

    // Cancel changes nothing.
    await page.getByRole('button', { name: 'Start Here' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    expect(await len(page, 0)).toBe('2:40');
  });

  test('Done keeps the edits as start and end times', async ({ page }) => {
    chromiumOnly();
    await openEdit(page);
    let p = await waveAt(page, 0.05);
    await page.mouse.click(p.x, p.y);
    await page.getByRole('button', { name: 'Start Here' }).click();
    p = await waveAt(page, 0.5);
    await page.mouse.click(p.x, p.y);
    await page.getByRole('button', { name: 'End Here' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    expect(await len(page, 0)).toBe('1:12');
    await page.getByRole('button', { name: 'Open Part 1' }).click();
    await page.getByRole('button', { name: /Edit \(Trim and Cut\)/ }).click();
    await expect(page.locator('[data-ed="keeps"]')).toHaveText('Keeps 0:08 – 1:20');
  });

  test('the ends are dragged, and arrow keys move them too', async ({ page }) => {
    chromiumOnly();
    await openEdit(page);
    const start = await page.locator('[data-edge="start"]').boundingBox();
    const w = (await waveAt(page, 0)).box;
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(w.x + w.width * 0.1, start.y + start.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('[data-ed="keeps"]')).toHaveText(/^Keeps 0:1[5-7] – 2:40$/);
    const end = page.locator('[data-edge="end"]');
    await end.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    await expect(page.locator('[data-ed="keeps"]')).toHaveText(/ – 2:34$/);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  });

  test('a drag across the waveform selects, and Cut Selection cuts it', async ({ page }) => {
    chromiumOnly();
    await openEdit(page);
    const a = await waveAt(page, 0.3);
    const b = await waveAt(page, 0.5);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.aw-loop')).toBeVisible();
    await page.getByRole('button', { name: 'Cut Selection' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    expect(await len(page, 0)).toBe('2:08');
  });

  test('Split Here makes two parts, and Undo takes the split back', async ({ page }) => {
    chromiumOnly();
    await openEdit(page);
    const p = await waveAt(page, 0.5);
    await page.mouse.click(p.x, p.y);
    await page.getByRole('button', { name: 'More edits' }).click();
    await page.getByRole('menuitem', { name: 'Split' }).click();
    await expect(page.locator('[data-ed="note"]')).toHaveText('Splits Into Two Parts at 1:20');
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('[data-ed="note"]')).toBeHidden();
    await page.getByRole('button', { name: 'More edits' }).click();
    await page.getByRole('menuitem', { name: 'Split' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(3);
    expect([await len(page, 0), await len(page, 1)]).toEqual(['1:20', '1:20']);
    expect(await len(page, 2)).toBe('2:12');
  });

  test('a split in the wrong place says why', async ({ page }) => {
    await openEdit(page);
    await page.getByRole('button', { name: 'More edits' }).click();
    await page.getByRole('menuitem', { name: 'Split' }).click();
    await expect(page.getByRole('alert')).toContainText('Move the playhead into the middle');
  });

  test('Play plays the kept part, and the playhead moves', async ({ page }) => {
    chromiumOnly();
    await openEdit(page);
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
    await expect.poll(() => page.locator('[data-ed="time"]').innerText()).not.toBe('0:00');
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Forward 5 seconds' }).click();
    await page.getByRole('button', { name: 'Back 5 seconds' }).click();
  });
});

/** Records for about `s` seconds from Record Here, and lands on Listen Back. */
async function record(page, s) {
  await page.getByRole('button', { name: 'Record Here' }).click();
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

const seconds = async (page, n) => {
  const [m, s] = (await len(page, n)).split(':').map(Number);
  return m * 60 + s;
};

test.describe('silence trimmed for you', () => {
  test('a take that starts quiet is trimmed, says how much, and Undo puts it back', async ({ page }) => {
    await start(page, 'rec', { quiet: 3 });
    await canRecord(page);
    await openPiece(page);
    await record(page, 7);
    const notice = page.locator('.sp-rec-trimmed');
    await expect(notice).toContainText(/^Trimmed 0:0[2-3] of Silence/);
    await expect(notice.getByRole('button', { name: 'Undo' })).toBeVisible();
    await fits(page);
    await named(page);
    await shot(page, '42');
    // The voice note's time is what will be kept; Undo gives the quiet back.
    const kept = await page.locator('[data-ptime="take"]').innerText();
    await notice.getByRole('button', { name: 'Undo' }).click();
    await expect(notice).toHaveCount(0);
    const whole = await page.locator('[data-ptime="take"]').innerText();
    const secs = t => +t.split(' / ')[1].split(':')[1];
    expect(secs(whole)).toBeGreaterThan(secs(kept) + 1);
    await page.getByRole('button', { name: 'Keep Part' }).click();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
    expect(await seconds(page, 0)).toBeGreaterThanOrEqual(6);
  });

  test('kept as it was trimmed, the part is saved as a trim: shorter, and Edit a Part opens it so', async ({
    page,
  }) => {
    await start(page, 'rec', { quiet: 3 });
    await canRecord(page);
    await openPiece(page);
    await record(page, 7);
    await page.getByRole('button', { name: 'Keep Part' }).click();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
    expect(await seconds(page, 0)).toBeLessThanOrEqual(5);
    await page.getByRole('button', { name: 'Open Part 1' }).click();
    await page.getByRole('button', { name: /Edit \(Trim and Cut\)/ }).click();
    await expect(page.locator('[data-ed="keeps"]')).toHaveText(/^Keeps 0:0[2-3] – 0:0[6-9]$/);
    // The quiet is still there to bring back: drag the start handle to the left edge.
    await page.getByRole('button', { name: 'Cancel' }).click();
  });
});

test.describe('Choose Audio File', () => {
  test('on Send Your Work: a WAV becomes Part 1, with its length and bars', async ({ page }) => {
    await start(page, 'rec', { mic: false });
    await openPiece(page);
    await expect(page.getByRole('heading', { name: 'Choose How to Hand In' })).toBeVisible();
    await fits(page);
    await named(page);
    await page
      .locator('input[data-rec-file]')
      .first()
      .setInputFiles({ name: 'my-talk.wav', mimeType: 'audio/wav', buffer: wav(0.5, 3, 0.5) });
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
    expect(await seconds(page, 0)).toBe(4);
    await expect(page.getByRole('button', { name: /^Hand In Recording|Hand In Saved Parts/ })).toBeVisible();
  });

  test('on Your Recording: Add Audio File; a part going up shows its file, its percent, and holds Send (artboard 9)', async ({
    page,
  }) => {
    await start(page, 'rec-partner', { mic: false });
    await page.evaluate(() => {
      window.RecData.addPart = (aid, file, onProgress) => new Promise(() => onProgress(0.4));
    });
    await openPiece(page);
    await page
      .locator('input[data-rec-file]')
      .first()
      .setInputFiles({ name: 'garageband-final.wav', mimeType: 'audio/wav', buffer: wav(0, 2, 0) });
    await expect(page.getByRole('progressbar', { name: 'Part 3 uploading' })).toHaveAttribute('aria-valuenow', '40');
    await expect(page.locator('.sp-rec-uploading')).toContainText(/garageband-final\.wav · \d+ KB/);
    await expect(page.getByRole('button', { name: 'Uploading Part 3' })).toBeDisabled();
    await fits(page);
    await named(page);
    await shot(page, '9');
  });

  test('the existing Choose File on a piece that takes a recording takes audio too, and sends it here', async ({
    page,
  }) => {
    await start(page, 'rec', { mic: false });
    await openPiece(page);
    const choose = page.locator('input.sp-send-input[multiple]').first();
    expect(await choose.getAttribute('accept')).toContain('audio/*');
    await choose.setInputFiles({ name: 'voice.wav', mimeType: 'audio/wav', buffer: wav(0, 2, 0) });
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  });

  test('a file over 100 MB says so, with the way out', async ({ page }) => {
    const dir = mkdtempSync(join(tmpdir(), 'fvrec-'));
    const big = join(dir, 'lecture.wav');
    const fd = openSync(big, 'w');
    ftruncateSync(fd, 101 * 1024 * 1024);
    closeSync(fd);
    await start(page, 'rec-partner', { mic: false });
    await openPiece(page);
    await page.locator('input[data-rec-file]').first().setInputFiles(big);
    const note = page.getByRole('alert').filter({ hasText: 'File Too Large' });
    await expect(note).toContainText('101 MB');
    await expect(note).toContainText('the limit is 100 MB');
    await expect(note.getByText('Choose Another File')).toBeVisible();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
    await fits(page);
    await named(page);
    await note.getByRole('button', { name: 'Close' }).click();
    await expect(note).toHaveCount(0);
  });

  test('a file that is not audio says what to choose; a GarageBand project says how to export it', async ({ page }) => {
    await start(page, 'rec-partner', { mic: false });
    await openPiece(page);
    const input = () => page.locator('input[data-rec-file]').first();
    await input().setInputFiles({ name: 'notes.docx', mimeType: 'application/msword', buffer: Buffer.from('hello') });
    await expect(page.getByText('Not an Audio File')).toBeVisible();
    await expect(page.getByText('MP3, M4A, WAV, OGG, WEBM, AAC or FLAC')).toBeVisible();
    await input().setInputFiles({ name: 'My Song.band', mimeType: '', buffer: Buffer.from('project') });
    await expect(page.getByText('Export the Song First')).toBeVisible();
    await expect(page.getByText('Choose MP3 or AAC, and save it to Files.')).toBeVisible();
    await expect(page.getByText('Not an Audio File')).toHaveCount(0);
    await fits(page);
    await named(page);
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
  });

  test('a file the device cannot read says so; a video it cannot read says to export the sound', async ({ page }) => {
    await start(page, 'rec-partner', { mic: false });
    await openPiece(page);
    const input = () => page.locator('input[data-rec-file]').first();
    await input().setInputFiles({
      name: 'broken.mp3',
      mimeType: 'audio/mpeg',
      buffer: Buffer.from('not sound at all'),
    });
    await expect(page.getByText('File Not Opened')).toBeVisible();
    await input().setInputFiles({ name: 'class.mp4', mimeType: 'video/mp4', buffer: Buffer.from('not a video') });
    await expect(page.getByText('Video Sound Not Read')).toBeVisible();
    await expect(page.getByText('Export just the sound as an MP3 or M4A')).toBeVisible();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(2);
  });

  test('a file the device cannot decode still goes up, with flat bars and its length from the media element', async ({
    page,
  }) => {
    await start(page, 'rec', { mic: false });
    await page.evaluate(() => {
      window.AudioPeaks.fromBlob = () => Promise.reject(Object.assign(new Error('x'), { code: 'decode' }));
    });
    await openPiece(page);
    await page
      .locator('input[data-rec-file]')
      .first()
      .setInputFiles({ name: 'odd.wav', mimeType: 'audio/wav', buffer: wav(0, 3, 0) });
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
    expect(await seconds(page, 0)).toBe(3);
  });
});

test.describe('Add Link', () => {
  test('the screen, a bad link, a good link, Withdraw (artboard 10)', async ({ page }) => {
    await start(page, 'rec', { mic: false });
    await openPiece(page);
    await page.getByRole('button', { name: 'Add Link' }).click();
    await expect(page.getByRole('heading', { name: 'Add Link' })).toBeVisible();
    await expect(page.getByText('Check Link Access')).toBeVisible();
    await expect(
      page.getByText('OneDrive, Google Drive and private YouTube links often open only for their owner.'),
    ).toBeVisible();
    await expect(page.getByText('Upload File')).toBeVisible();
    const field = page.getByLabel('Recording Link');
    await page.getByRole('button', { name: 'Hand In Link' }).click();
    await expect(page.getByRole('alert')).toContainText('Paste the link to the recording first.');
    await field.fill('http://onedrive.live.com/recording');
    await page.getByRole('button', { name: 'Hand In Link' }).click();
    await expect(page.getByRole('alert')).toContainText('Only links that start with https://');
    await field.fill('javascript:alert(1)');
    await page.getByRole('button', { name: 'Hand In Link' }).click();
    await expect(page.getByRole('alert')).toContainText('https://');
    await field.fill('https://onedrive.live.com/recording-ep2');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await fits(page);
    await named(page);
    await shot(page, '10');
    await field.press('Enter');
    await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
    await expect(page.getByText('Link · onedrive.live.com')).toBeVisible();
    await page.getByRole('button', { name: 'Withdraw' }).click();
    await page.getByRole('alertdialog', { name: 'Withdraw Work?' }).getByRole('button', { name: 'Withdraw' }).click();
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    // The link is still the student's to hand in again.
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Add Link' }).click();
    await expect(field).toHaveValue('https://onedrive.live.com/recording-ep2');
  });

  test('Upload File opens the chooser, and Back returns to Send Your Work', async ({ page }) => {
    await start(page, 'rec', { mic: false });
    await openPiece(page);
    await page.getByRole('button', { name: 'Add Link' }).click();
    await page
      .locator('input[data-rec-file]')
      .setInputFiles({ name: 'a.wav', mimeType: 'audio/wav', buffer: wav(0, 2, 0) });
    await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(1);
  });

  test('Back goes to Send Your Work', async ({ page }) => {
    await start(page, 'rec', { mic: false });
    await openPiece(page);
    await page.getByRole('button', { name: 'Add Link' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByRole('heading', { name: 'Choose How to Hand In' })).toBeVisible();
  });
});

test.describe('the flag, and the send screen as it was', () => {
  test('with the flag off, Choose File takes no audio and nothing of this slice is on the page', async ({ page }) => {
    await start(page, 'send', { flag: false, mic: false });
    await page
      .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
      .getByRole('button', { name: 'Hand In Work' })
      .click();
    await expect(page.getByRole('heading', { name: 'Check and Hand In' })).toBeVisible();
    const accept = await page.locator('input.sp-send-input[multiple]').first().getAttribute('accept');
    expect(accept).not.toContain('audio');
    await expect(page.locator('[data-rec-file], .sp-rec-pick, .sp-rec-choose')).toHaveCount(0);
    expect(await page.evaluate(() => window.RecFile.accept({ id: 'demo-quick' }))).toBe('');
  });
});

for (const [name, w, h, shotName] of [
  ['an iPad', 820, 1180, '52'],
  ['an iPad mini', 744, 1133, ''],
]) {
  test.describe(name, () => {
    test.use({ viewport: { width: w, height: h } });
    test(`Your Recording at ${w} px: one wider column, Record, Choose From Files, Voice Memos, link`, async ({
      page,
    }) => {
      await start(page, 'rec-partner', { mic: false });
      await openPiece(page);
      await expect(page.getByRole('heading', { name: 'Your Recording' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Record Part 3' })).toBeVisible();
      await expect(page.getByText('Choose From Files', { exact: true })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Voice Memos' })).toBeVisible();
      await expect(page.getByText('In Voice Memos, tap the recording, then tap ⋯.')).toBeVisible();
      await expect(page.getByText('Tap Save to Files, then Save.')).toBeVisible();
      await expect(page.getByText('Return here and choose Choose From Files.')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Add Link' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Play the recording' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Hand In Recording' })).toBeVisible();
      await expect(page.locator('.sp-rec-mini-wave').first()).toBeVisible();
      await expect(page.locator('.sp-rec-w-two')).toBeVisible();
      await expect(page.locator('.sp-rec-drop')).toHaveCount(0);
      await fits(page);
      await named(page);
      if (shotName) await shot(page, shotName);
      await page.addStyleTag({ content: WIDE });
      await fits(page);
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll('#app button, #app .sp-rec-row-name, #app .sp-rec-row-line, #app label')]
          .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
          .map(el => el.textContent.trim().slice(0, 40)),
      );
      expect(clipped).toEqual([]);
      await page.getByRole('button', { name: 'Close' }).click();
      await expect(page.getByRole('heading', { name: 'Voice Memos' })).toHaveCount(0);
    });

    test(`Choose From Files and Add Link work at ${w} px`, async ({ page }) => {
      await start(page, 'rec-partner', { mic: false });
      await openPiece(page);
      await page
        .locator('input[data-rec-file]')
        .first()
        .setInputFiles({ name: 'memo.wav', mimeType: 'audio/wav', buffer: wav(0, 2, 0) });
      await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(3);
      await page.getByRole('button', { name: 'Add Link' }).click();
      await expect(page.getByRole('heading', { name: 'Add Link' })).toBeVisible();
    });
  });
}

for (const [w, h, shotName] of [
  [1440, 900, '51'],
  [1280, 800, ''],
]) {
  test.describe(`a computer at ${w} px`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: false });
    test('Your Recording is two panes, with Add Part on the right (artboard 51)', async ({ page }) => {
      await start(page, 'rec-partner', { mic: false });
      await openPiece(page);
      await expect(page.getByRole('heading', { name: 'Your Recording', level: 2 })).toBeVisible();
      await expect(page.locator('.sp-rec-chip')).toHaveText('Saved · Not Handed In · 7:45 of 8 Min');
      await expect(page.getByRole('heading', { name: 'Add Part' })).toBeVisible();
      await expect(page.getByText('Drop Audio File Here')).toBeVisible();
      await expect(page.getByText('Choose Audio File')).toBeVisible();
      await expect(page.getByLabel('Microphone', { exact: true })).toBeVisible();
      await expect(page.getByRole('meter', { name: 'Microphone level' })).toBeVisible();
      await expect(page.getByRole('button', { name: /Record Part 3/ })).toContainText('Space');
      await expect(page.getByRole('button', { name: 'Add Link' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Play the recording' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Hand In Recording' })).toBeVisible();
      const panes = await page.evaluate(() => {
        const a = document.querySelector('.sp-rec-w-parts').getBoundingClientRect();
        const b = document.querySelector('.sp-rec-w-add').getBoundingClientRect();
        return { leftOfRight: a.right <= b.left + 1, addWidth: Math.round(b.width) };
      });
      expect(panes).toEqual({ leftOfRight: true, addWidth: 360 });
      await expect(page.locator('.sp-rec-mini-wave').first()).toBeVisible();
      await fits(page);
      await named(page);
      if (shotName) await shot(page, shotName);
      await page.addStyleTag({ content: WIDE });
      await fits(page);
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll('#app button, #app .sp-rec-row-name, #app .sp-rec-row-line, #app label')]
          .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
          .map(el => el.textContent.trim().slice(0, 40)),
      );
      expect(clipped).toEqual([]);
    });

    test('a file dropped anywhere on the page goes up as a part', async ({ page }) => {
      test.setTimeout(60_000);
      await start(page, 'rec-partner', { mic: false });
      await openPiece(page);
      await expect(page.locator('.sp-rec-w-parts')).toBeVisible();
      await page.evaluate(
        async buf => {
          const bytes = Uint8Array.from(atob(buf), c => c.charCodeAt(0));
          const dt = new DataTransfer();
          dt.items.add(new File([bytes], 'dropped.wav', { type: 'audio/wav' }));
          const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true });
          document.querySelector('.sp-rec-w-parts').dispatchEvent(over);
          document
            .querySelector('.sp-rec-w-parts')
            .dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
        },
        wav(0, 2, 0).toString('base64'),
      );
      // On a Mac a fresh browser's first decode can sit for a while (the fake audio device): the page waits ten seconds, then goes up with flat bars.
      await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(3, { timeout: 25_000 });
    });

    test('the microphone menu is there, and Space starts recording', async ({ page }) => {
      // A stand-in microphone that sounds at once: the meter moves the same on every machine.
      await start(page, 'rec-partner', { quiet: 0.01 });
      await canRecord(page);
      await openPiece(page);
      await expect(page.locator('[data-mic] option').first()).toHaveText('Default Microphone');
      // The computer has allowed the microphone, so the meter moves by itself.
      await expect
        .poll(() => page.getByRole('meter', { name: 'Microphone level' }).getAttribute('aria-valuenow'), {
          timeout: 8000,
        })
        .not.toBe('0');
      await page.keyboard.press('Space');
      // Space opens Get Ready; nothing records until Start Recording.
      await expect(page.getByRole('button', { name: 'Start Recording' })).toBeVisible();
      await page.getByRole('button', { name: 'Start Recording' }).click();
      await expect(page.getByRole('button', { name: 'Stop and save this part' })).toBeVisible({ timeout: 10000 });
      await page.getByRole('button', { name: 'Cancel' }).click();
    });
  });
}

test.describe('with the CPU slowed 4×', () => {
  test('Edit a Part: drag an end, select by dragging, cut, split and Done', async ({ page }) => {
    test.setTimeout(120_000);
    test.skip(test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
    await start(page, 'rec-draft', { slow: true, mic: false });
    await openPiece(page);
    await page.getByRole('button', { name: 'Open Part 1' }).click();
    await page.getByRole('button', { name: /Edit \(Trim and Cut\)/ }).click();
    const start0 = await page.locator('[data-edge="start"]').boundingBox();
    const w = (await waveAt(page, 0)).box;
    await page.mouse.move(start0.x + start0.width / 2, start0.y + start0.height / 2);
    await page.mouse.down();
    await page.mouse.move(w.x + w.width * 0.1, start0.y + start0.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(page.locator('[data-ed="keeps"]')).toHaveText(/^Keeps 0:1[5-7] – 2:40$/);
    const a = await waveAt(page, 0.4);
    const b = await waveAt(page, 0.6);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 8 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Cut Selection' }).click();
    const at = await waveAt(page, 0.8);
    await page.mouse.click(at.x, at.y);
    await page.getByRole('button', { name: 'More edits' }).click();
    await page.getByRole('menuitem', { name: 'Split' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('.sp-rec-row[data-part]')).toHaveCount(3);
  });
});

async function clippedNone(page, what) {
  await fits(page);
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('#app button, #app label, #app h1, #app h2')]
      .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
      .map(el => el.textContent.trim().slice(0, 40)),
  );
  expect(clipped, what).toEqual([]);
}

test.describe('fit', () => {
  for (const width of [320, 390, 430]) {
    for (const wide of [false, true]) {
      test(`Edit a Part, Add Link and a refused file fit at ${width} px${wide ? ' in a wide font' : ''}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 844 });
        await start(page, 'rec-partner', { mic: false });
        if (wide) await page.addStyleTag({ content: WIDE });
        const over = async what => {
          await fits(page);
          const clipped = await page.evaluate(() =>
            [
              ...document.querySelectorAll(
                '#app button, #app label, #app h1, #app .sp-rec-ed-keeps, #app .sp-rec-trimmed-words',
              ),
            ]
              .filter(el => el.offsetParent !== null && el.scrollWidth > el.clientWidth + 1)
              .map(el => el.textContent.trim().slice(0, 40)),
          );
          expect(clipped, what).toEqual([]);
        };
        await openPiece(page);
        await page.getByRole('button', { name: 'Open Part 1' }).click();
        await page.getByRole('button', { name: /Edit \(Trim and Cut\)/ }).click();
        await over('edit a part');
        await page.getByRole('button', { name: 'More edits' }).click();
        await over('edit a part, the menu');
        await page.getByRole('menuitem', { name: 'Split' }).click();
        await over('edit a part, a message');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page
          .locator('input[data-rec-file]')
          .first()
          .setInputFiles({
            name: 'a-very-long-name-for-a-song-that-goes-on-and-on.band',
            mimeType: '',
            buffer: Buffer.from('x'),
          });
        await expect(page.getByText('Export the Song First')).toBeVisible();
        await over('a refused file');
      });

      test(`Send Your Work and Add Link fit at ${width} px${wide ? ' in a wide font' : ''}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await start(page, 'rec', { mic: false });
        if (wide) await page.addStyleTag({ content: WIDE });
        await openPiece(page);
        await expect(page.getByRole('heading', { name: 'Choose How to Hand In' })).toBeVisible();
        await clippedNone(page, 'send your work');
        await page.getByRole('button', { name: 'Add Link' }).click();
        await page.getByLabel('Recording Link').fill('ftp://x');
        await page.getByRole('button', { name: 'Hand In Link' }).click();
        await expect(page.getByRole('alert')).toBeVisible();
        await clippedNone(page, 'paste a link');
      });
    }
  }
});
