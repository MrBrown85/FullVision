import { test, expect } from '@playwright/test';
import { resolve } from 'node:path';
import { PHONE, CHROMEBOOK, TODAY, serve, fits } from './student-card-fake.js';
import { WORK, fakeStudentSubmit, sampleCard } from '../tests/helpers/fake-student-submit.js';

/* The ways in on Check and Send follow the teacher's five ticks (docs/plans/student-work-card-plan.md, slice
   P1; s/send-ways.js): a real card against the student-submit function's own handler, whose `work` carries
   each piece's `takes` (migration 2026120205), and Preview as Student in Demo Mode, which draws the same
   screen through the same code from the ticks saved in the form. Phone width and Chromebook width, light and
   dark; the wide stand-in font too. Set FV_SHOTS to a folder to save a picture of each. */

const PHOTO = resolve('assets/sample-work/cell-lab-cece-1.jpg');
const SHOTS = process.env.FV_SHOTS || '';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const ALL = { photos: true, files: true, writing: true, recording: false, link: false };
const only = on => ({ photos: false, files: false, writing: false, recording: false, link: false, ...on });

// A list row for a piece that takes a recording, as rec-list answers it (s/rec-data-live.js).
const recRow = (aid, takes) => ({
  assessment_id: aid,
  settings: { takes_recording: takes.recording, takes_link: takes.link, minutes: null, per: 'all', open: true },
  summary: { status: 'none', parts: 0, ms: 0, last_at: null, new_from_partner: 0 },
});

async function openFair(page, piece, opts = {}) {
  const fn = fakeStudentSubmit({ cards: [sampleCard(TODAY)], sendWork: { [WORK.fair]: { open: true, ...piece } } });
  if (piece.takes && (piece.takes.recording || piece.takes.link)) {
    fn.state.recList = { ok: true, recordings: [recRow(WORK.fair, piece.takes)] };
  }
  const posts = await serve(page, fn);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  if (opts.wide)
    await page.addInitScript(css => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = css;
        document.head.appendChild(s);
      });
    }, WIDE);
  await page.goto('/s/#P3R8-WDK4');
  await page.getByLabel('Student Number').fill('0123456');
  await page.getByRole('button', { name: 'Yes, That’s Me' }).click();
  await page.getByRole('button', { name: 'Upcoming 1' }).click();
  await page
    .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
    .getByRole('button', { name: 'Send My Work' })
    .click();
  await expect(page.getByRole('heading', { name: 'Check and Send' })).toBeVisible();
  return { fn, posts, errors };
}

// The ways in, top to bottom, and which is filled; the file chooser's types; the line under them.
function ways(page) {
  return page.evaluate(() => {
    const els = [...document.querySelectorAll('.sp-rec-choice, .sp-send-start > .sp-btn')].sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
    );
    const fileInput = document.querySelector('.sp-send-start input.sp-send-input:not([capture])');
    return {
      order: els.map(e => e.textContent.trim()),
      filled: els
        .filter(e => getComputedStyle(e).backgroundColor === 'rgb(0, 102, 204)')
        .map(e => e.textContent.trim()),
      accept: fileInput ? fileInput.getAttribute('accept') : null,
      hint: (document.querySelector('.sp-send-start .sp-send-hint') || {}).textContent || '',
      send: !!document.querySelector('[data-act="send-go"]'),
      note: !!document.querySelector('#sp-send-note'),
    };
  });
}

const WORD =
  ',.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc,application/msword,.pages';

test.describe('a real card', () => {
  test.use(PHONE);

  test('with no takes in the read, and with every tick at its default, the screen is exactly as before', async ({
    page,
  }) => {
    const before = await openFair(page, { students_send: 'photos_files' });
    const old = await page.locator('.sp-send-start').innerHTML();
    expect(await ways(page)).toEqual({
      order: ['Use the Camera', 'Choose a File', 'Write It Here'],
      filled: ['Use the Camera'],
      accept: 'image/*,application/pdf' + WORD,
      hint: 'Photos, PDFs or Word files.',
      send: true,
      note: true,
    });
    await page.close();
    const page2 = await page.context().newPage();
    await openFair(page2, { students_send: 'photos_files', takes: ALL });
    expect(await page2.locator('.sp-send-start').innerHTML()).toBe(old);
    expect(before.errors).toEqual([]);
  });

  const COMBOS = [
    {
      name: 'Photos alone: the camera, a saved photo, and the photo line',
      send: 'photos',
      takes: only({ photos: true }),
      want: {
        order: ['Use the Camera', 'Choose a File'],
        filled: ['Use the Camera'],
        accept: 'image/*',
        hint: 'Take a photo of each page.',
      },
    },
    {
      name: 'Files alone: Choose a File is the filled one and takes PDFs only; no line',
      send: 'photos_files',
      takes: only({ files: true }),
      want: { order: ['Choose a File'], filled: ['Choose a File'], accept: 'application/pdf', hint: '' },
    },
    {
      name: 'Text Editor alone: Choose a File for a Word file, then Write It Here',
      send: 'photos',
      takes: only({ writing: true }),
      want: { order: ['Choose a File', 'Write It Here'], filled: ['Choose a File'], accept: WORD.slice(1), hint: '' },
    },
    {
      name: 'Files and Text Editor: PDFs and Word files, no camera',
      send: 'photos_files',
      takes: only({ files: true, writing: true }),
      want: {
        order: ['Choose a File', 'Write It Here'],
        filled: ['Choose a File'],
        accept: 'application/pdf' + WORD,
        hint: '',
      },
    },
    {
      name: 'Photos and Files without Text Editor: today’s PDF line, and no Word file',
      send: 'photos_files',
      takes: only({ photos: true, files: true }),
      want: {
        order: ['Use the Camera', 'Choose a File'],
        filled: ['Use the Camera'],
        accept: 'image/*,application/pdf',
        hint: 'Photos or PDFs. Working in Word, PowerPoint or Google? Save it as a PDF, then choose it here.',
      },
    },
    {
      name: 'Link alone: Paste a Link, filled, and no Send or note',
      send: 'photos',
      takes: only({ link: true }),
      want: { order: ['Paste a Link'], filled: ['Paste a Link'], accept: null, hint: '', send: false, note: false },
    },
    {
      name: 'Photos and Link: the camera first, Paste a Link last',
      send: 'photos',
      takes: only({ photos: true, link: true }),
      want: {
        order: ['Use the Camera', 'Choose a File', 'Paste a Link'],
        filled: ['Use the Camera'],
        accept: 'image/*',
        hint: '',
      },
    },
    {
      name: 'Recording alone: Record Here and Choose an Audio File, no second file chooser, no Send',
      send: 'photos',
      takes: only({ recording: true }),
      want: {
        order: ['Record Here', 'Choose an Audio File'],
        filled: ['Record Here'],
        accept: null,
        hint: '',
        send: false,
        note: false,
      },
    },
    {
      name: 'Recording and Photos: Record Here filled, then Choose a File, then the camera',
      send: 'photos',
      takes: only({ recording: true, photos: true }),
      want: {
        order: ['Record Here', 'Choose an Audio File', 'Choose a File', 'Use the Camera'],
        filled: ['Record Here'],
        accept: 'image/*,audio/*',
        hint: '',
      },
    },
  ];
  for (const c of COMBOS) {
    test(c.name, async ({ page }) => {
      const { errors } = await openFair(page, { students_send: c.send, takes: c.takes });
      // Record Here's block waits on the recording list; the rest is drawn at once.
      if (c.takes.recording) await expect(page.getByRole('button', { name: 'Record Here' })).toBeVisible();
      expect(await ways(page)).toEqual({ send: true, note: true, ...c.want });
      await fits(page);
      expect(errors).toEqual([]);
    });
  }

  test('a page says it is a photo; the ticks changed while the page was open: said, kept, read again', async ({
    page,
  }) => {
    const { fn, posts } = await openFair(page, { students_send: 'photos_files', takes: ALL });
    await page.locator('.sp-send-start input.sp-send-input:not([capture])').setInputFiles(PHOTO);
    await expect(page.getByRole('img', { name: 'Photo of page 1' })).toBeVisible();
    await page.getByLabel(/Note for Your Teacher/i).fill('My first try.');
    // The teacher turns Photos off now.
    fn.world.assessments[WORK.fair].takes = only({ files: true, writing: true });
    await page.getByRole('button', { name: 'Send 1 Photo' }).click();
    await expect(page.getByRole('alert')).toHaveText('Your teacher changed how you can send this one. Try again.');
    const start = posts.filter(p => p.body.route === 'send-start');
    expect(start.map(p => p.body.pages.map(pg => pg.from))).toEqual([['photo']]);
    expect(fn.world.subs.size).toBe(0);
    // Nothing is lost: the photo and the note are still there.
    await expect(page.getByRole('img', { name: 'Photo of page 1' })).toBeVisible();
    await expect(page.getByLabel(/Note for Your Teacher/i)).toHaveValue('My first try.');
    // `work` was read again: Add Page or File now takes what the piece takes (PDFs and Word files).
    await expect
      .poll(() => page.locator('.sp-send-add-tile input').getAttribute('accept'))
      .toBe('application/pdf' + WORD);
    // A photo chosen now is refused on the page, before anything is sent.
    await page.locator('.sp-send-add-tile input').setInputFiles(PHOTO);
    await expect(page.getByRole('alert')).toHaveText('This one doesn’t take photos.');
    expect(posts.filter(p => p.body.route === 'send-start')).toHaveLength(1);
  });

  for (const scheme of ['light', 'dark']) {
    for (const wide of [false, true]) {
      test(`Link alone and Files alone fit at phone width, ${scheme}${wide ? ', wide font' : ''}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await openFair(page, { students_send: 'photos_files', takes: only({ files: true, link: true }) }, { wide });
        await expect(page.getByRole('button', { name: 'Paste a Link' })).toBeVisible();
        const box = await page.getByRole('button', { name: 'Paste a Link' }).boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(44);
        await fits(page);
        if (SHOTS)
          await page.screenshot({
            path: `${SHOTS}/phone-files-link-${scheme}${wide ? '-wide' : ''}.png`,
            fullPage: true,
          });
      });
    }
  }
});

test.describe('a Chromebook', () => {
  test.use(CHROMEBOOK);
  for (const scheme of ['light', 'dark']) {
    test(`Files and Text Editor at Chromebook width, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openFair(page, { students_send: 'photos_files', takes: only({ files: true, writing: true, link: true }) });
      expect((await ways(page)).order).toEqual(['Choose a File', 'Write It Here', 'Paste a Link']);
      await fits(page);
      if (SHOTS)
        await page.screenshot({ path: `${SHOTS}/chromebook-files-writing-link-${scheme}.png`, fullPage: true });
    });
  }
});

test.describe('Preview as Student, Demo Mode', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the preview follows the ticks saved in the form', async ({ page }) => {
    test.skip(test.info().project.name.startsWith('webkit'), 'the teacher app; the student page runs in WebKit above');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await page.waitForFunction(() => {
      const cid = typeof getActiveCourse === 'function' && getActiveCourse();
      return !!cid && getAssessments(cid).some(a => a.id === 'sci8a21');
    });
    const save = kinds =>
      page.evaluate(k => {
        saveAssessmentStudentWork('sci8', 'sci8a21', {
          students_send: k.files ? 'photos_files' : 'photos',
          after_due: 'keep',
          accept_until: null,
          group_work: 'each',
          students_see_markup: true,
          takes_photos: k.photos,
          takes_writing: k.writing,
          takes_recording: k.recording,
          takes_link: k.link,
        });
      }, kinds);
    await page.evaluate(() => setCourseSendWork('sci8', { send_work: true }));
    await save(only({ files: true }));
    await page.goto('/assignments');
    const title = await page.evaluate(() => getAssessments(getActiveCourse()).find(a => a.id === 'sci8a21').title);
    const card = page.locator('.assess-card', { hasText: title }).first();
    await card.locator('.assess-bar, .assess-head, h3, .assess-title').first().click();
    const open = page.locator('.assess-card.open').first();
    await open.locator('[data-action="toggleCardMenu"]').first().click();
    await open.locator('.assess-menu:not([hidden]) [data-action="viewAsStudent"]').click();
    const overlay = page.locator('#preview-student');
    await overlay.locator('[data-act="send-open"][data-piece="sci8a21"]').click();
    await expect(overlay.locator('#sp-send-title')).toBeVisible();
    // Files alone: Choose a File for PDFs, filled; no camera, no line.
    expect(await ways(page)).toEqual({
      order: ['Choose a File'],
      filled: ['Choose a File'],
      accept: 'application/pdf',
      hint: '',
      send: true,
      note: true,
    });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/preview-files-alone.png` });
  });
});
