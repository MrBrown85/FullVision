import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PHONE, CHROMEBOOK, fits } from './student-card-fake.js';
import { WORK } from '../tests/helpers/fake-student-submit.js';
import { openFair, screens, PHOTO, LETTER, PDF, EMPTY } from './send-screens.js';
import { appBooted } from './app-booted.js';

/* The ways in on Check and Send follow the teacher's five ticks (docs/plans/student-work-card-plan.md, slice
   P1; s/send-ways.ts, s/send-ways-held.ts): a real card against the student-submit function's own handler,
   whose `work` carries each piece's `takes` (migration 2026120205), and Preview as Student in Demo Mode, which
   draws the same screen through the same code from the ticks saved in the form.

   - A piece with every tick at its default, and a read with no `takes`, draw every screen exactly as the
     released page does (e2e/fixtures/send-released/, taken from origin/production by
     scripts/capture-send-released.mjs). Edited by hand on Dec 4 2026 for Check and Hand In: no It's in …
     buttons (the Help button is in the header), Hand It In with its upload icon, Hand In Just the File.
   - Each combination of ticks: the ways in, their order, the filled one, what Choose a File takes, the line.
   - Record Here from the tick at once, the list asked again when it fails, and a line that says so.
   - The Word flow follows Text Editor; a page says where it came from (photo, pdf, word), end to end.
   - The ticks changed while the page is open: said plainly, what the piece no longer takes kept and held back,
     the rest sendable; files chosen that the piece does not take are left out and said.
   - Work Together beside the ticks. Phone and Chromebook widths, light and dark, the wide stand-in font.
   Set FV_SHOTS to a folder to save a picture of each layout. */

const SHOTS = process.env.FV_SHOTS || '';
const WIDE =
  '*, *::before, *::after { font-family: Verdana, "DejaVu Sans", sans-serif !important; letter-spacing: 0.04em !important; }';
const ALL = { photos: true, files: true, writing: true, recording: false, link: false };
const only = on => ({ photos: false, files: false, writing: false, recording: false, link: false, ...on });
const WORD =
  ',.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.doc,application/msword,.pages';
// PowerPoint, Excel, Keynote and Numbers files, handed in as they are where Files or Text Editor is on (2026121901).
const OFFICE =
  ',.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation,.ppt,application/vnd.ms-powerpoint,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.xls,application/vnd.ms-excel,.key,application/vnd.apple.keynote,.numbers,application/vnd.apple.numbers';
/* The one difference from the released markup, and only on the Word flow's two PDF choosers: data-from="word",
   which says their pages are the Word file's (s/send-word-view.ts). Nothing a student sees. */
const unmarked = got => {
  const out = {};
  for (const [k, v] of Object.entries(got)) out[k] = v.replace(/ data-from="word"/g, '');
  return out;
};
const RELEASED = send => JSON.parse(readFileSync(`e2e/fixtures/send-released/${send}.json`, 'utf8'));

// A list row for a piece that takes a recording or a link, as rec-list answers it (s/rec-data-live.ts).
const recList = takes => ({
  ok: true,
  recordings: [
    {
      assessment_id: WORK.fair,
      settings: { takes_recording: takes.recording, takes_link: takes.link, minutes: null, per: 'all', open: true },
      summary: { status: 'none', parts: 0, ms: 0, last_at: null, new_from_partner: 0 },
    },
  ],
});
const withTicks = (page, send, takes, opts = {}) =>
  openFair(page, { students_send: send, takes }, { recList: recList(takes), ...opts });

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
// A test that reads timing runs again with the CPU six times slower (docs/testing.md, "Timing"); Chromium only.
async function slowDown(page, slow) {
  if (!slow) return;
  test.skip(test.info().project.name.startsWith('webkit'), 'a slowed CPU needs Chromium');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
}
const chooser = page => page.locator('.sp-send-start input.sp-send-input:not([capture])');

test.describe('every screen as released', () => {
  test.use(PHONE);
  for (const send of ['photos', 'photos_files']) {
    test(`a ${send} piece, with no takes in the read and with every tick at its default`, async ({ browser }) => {
      test.setTimeout(90_000);
      const defaults = send === 'photos' ? { ...ALL, files: false } : ALL;
      expect(unmarked(await screens(browser, PHONE, { students_send: send }))).toEqual(RELEASED(send));
      expect(unmarked(await screens(browser, PHONE, { students_send: send, takes: defaults }))).toEqual(RELEASED(send));
    });
  }
});

test.describe('a real card', () => {
  test.use(PHONE);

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
      want: { order: ['Choose a File'], filled: ['Choose a File'], accept: 'application/pdf' + OFFICE, hint: '' },
    },
    {
      name: 'Text Editor alone: Write It Here first and filled, then Choose a File for a Word file',
      send: 'photos',
      takes: only({ writing: true }),
      want: {
        order: ['Write It Here', 'Choose a File'],
        filled: ['Write It Here'],
        accept: WORD.slice(1) + OFFICE,
        hint: '',
      },
    },
    {
      name: 'Files and Text Editor: PDFs and Word files, no camera',
      send: 'photos_files',
      takes: only({ files: true, writing: true }),
      want: {
        order: ['Choose a File', 'Write It Here'],
        filled: ['Choose a File'],
        accept: 'application/pdf' + WORD + OFFICE,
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
        accept: 'image/*,application/pdf' + OFFICE,
        hint: 'Send photos, a PDF, or a PowerPoint or Excel file. Made it in Word or Google? Save it as a PDF first.',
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
      name: 'Recording, Link and Photos: Record Here filled, its Paste a Link, then Choose a File and the camera',
      send: 'photos',
      takes: only({ recording: true, link: true, photos: true }),
      want: {
        order: ['Record Here', 'Choose an Audio File', 'Paste a Link', 'Choose a File', 'Use the Camera'],
        filled: ['Record Here'],
        accept: 'image/*,audio/*',
        hint: '',
      },
    },
  ];
  for (const c of COMBOS) {
    test(c.name, async ({ page }) => {
      const { errors } = await withTicks(page, c.send, c.takes);
      expect(await ways(page)).toEqual({ send: true, note: true, ...c.want });
      await fits(page);
      expect(errors).toEqual([]);
    });
  }

  for (const slow of [false, true]) {
    test(`Record Here is drawn from the tick at once; Paste a Link does not move when the list comes${slow ? ', CPU 6× slower' : ''}`, async ({
      page,
    }) => {
      await slowDown(page, slow);
      let release;
      const held = new Promise(r => (release = r));
      let holding = false;
      const takes = only({ recording: true, link: true });
      await withTicks(page, 'photos', takes, {
        serve: { answer: async body => (body.route === 'rec-list' && holding ? (await held, null) : null) },
      });
      // The list asked again (as after kind_off) and its answer held back: the screen is drawn from the ticks.
      holding = true;
      await page.evaluate(() => window.RecStudent.refresh());
      expect((await ways(page)).order).toEqual(['Record Here', 'Choose an Audio File', 'Paste a Link']);
      const before = await page.getByRole('button', { name: 'Paste a Link' }).boundingBox();
      release();
      await page.waitForTimeout(300);
      expect(await page.getByRole('button', { name: 'Paste a Link' }).boundingBox()).toEqual(before);
    });

    test(`the recording list fails: Record Here still shows, a line says so, and it is asked again${slow ? ', CPU 6× slower' : ''}`, async ({
      page,
    }) => {
      test.setTimeout(60_000);
      await slowDown(page, slow);
      let fails = 2;
      const { posts } = await withTicks(page, 'photos', only({ recording: true }), {
        serve: { fail: body => body.route === 'rec-list' && fails-- > 0 },
      });
      await expect(page.getByRole('button', { name: 'Record Here' })).toBeVisible();
      await expect(
        page.getByText('Your recordings did not load. Check your internet. The page will try again.'),
      ).toBeVisible();
      // The line's place is kept: what is under it does not move when it goes.
      const under = () =>
        page.locator('.sp-rec-choose').evaluate(el => el.nextElementSibling.getBoundingClientRect().top);
      const before = await under();
      // Asked again every few seconds while the screen is open; the line goes once it is in.
      await expect(page.getByText('Your recordings did not load.', { exact: false })).toHaveCount(0, {
        timeout: 15_000,
      });
      expect(posts.filter(p => p.body.route === 'rec-list').length).toBeGreaterThanOrEqual(3);
      expect(await under()).toBe(before);
      await expect(page.getByRole('button', { name: 'Record Here' })).toBeVisible();
    });
  }

  test('a PDF’s pages say pdf and a photo says photo, end to end', async ({ page }) => {
    const { posts } = await withTicks(page, 'photos_files', ALL);
    await chooser(page).setInputFiles([PHOTO, PDF]);
    await expect(page.locator('.sp-send-page-img')).toHaveCount(2);
    await page.getByRole('button', { name: 'Hand It In', exact: true }).click();
    await expect
      .poll(() => posts.filter(p => p.body.route === 'send-start').map(p => p.body.pages.map(pg => pg.from)))
      .toEqual([['photo', 'pdf']]);
  });

  test('a Word file on a Photos and Text Editor piece (Files off): every screen as before, its pages say word', async ({
    page,
  }) => {
    const { fn } = await withTicks(page, 'photos', { ...ALL, files: false });
    await chooser(page).setInputFiles(LETTER);
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toBeVisible();
    await expect(page.getByText('Your teacher also gets mac-word-letter.docx.')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Picture 1' })).toBeVisible();
    await page.getByRole('button', { name: 'Hand It In', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Handed In' })).toBeVisible();
    expect(fn.state.writingSends.map(s => s.pages.map(pg => pg.from))).toEqual([['word']]);
  });

  test('Files off with a Word file that can’t become writing: Choose a PDF Instead, and its pages say word', async ({
    page,
  }) => {
    const { fn } = await withTicks(page, 'photos', { ...ALL, files: false });
    await chooser(page).setInputFiles(EMPTY);
    await expect(page.locator('.sp-wd-cant')).toBeVisible();
    await page.locator('.sp-wd-cant input[data-from="word"]').setInputFiles(PDF);
    await expect(page.locator('.sp-send-page-img')).toHaveCount(1);
    await page.getByRole('button', { name: 'Hand It In', exact: true }).click();
    await expect.poll(() => [...fn.world.subs.values()].map(s => s.from)).toEqual([['word']]);
  });

  test('Text Editor off with Files on: no Word file is taken, as a page without Write It Here', async ({ page }) => {
    await withTicks(page, 'photos_files', only({ photos: true, files: true }));
    expect(await chooser(page).getAttribute('accept')).toBe('image/*,application/pdf' + OFFICE);
    await chooser(page).setInputFiles(LETTER);
    await expect(page.getByRole('alert')).toHaveText('Save it as a PDF first, then choose the PDF.');
    await expect(page.getByRole('heading', { name: 'Check Your Writing' })).toHaveCount(0);
  });

  test('a photo and a PDF chosen where Photos is off: the PDF goes in, the photo is said', async ({ page }) => {
    await withTicks(page, 'photos_files', only({ files: true }));
    await chooser(page).setInputFiles([PHOTO, PDF]);
    await expect(page.locator('.sp-send-page-img')).toHaveCount(1);
    await expect(page.getByRole('alert')).toHaveText(
      '1 photo was not added. Your teacher is not taking photos for this assignment. Choose another way to send it below.',
    );
  });

  test('the ticks changed while the page was open: said, the photo held back, the PDF still sent', async ({ page }) => {
    const { fn, posts } = await withTicks(page, 'photos_files', ALL);
    await chooser(page).setInputFiles([PHOTO, PDF]);
    await expect(page.locator('.sp-send-page-img')).toHaveCount(2);
    await page.getByLabel('Note for Your Teacher').fill('My first try.');
    // The teacher turns Photos off now.
    fn.world.assessments[WORK.fair].takes = only({ files: true, writing: true });
    await page.getByRole('button', { name: 'Hand It In' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Your teacher is not taking photos for this assignment. You can still send your other work.',
    );
    expect(posts.filter(p => p.body.route === 'send-start').map(p => p.body.pages.map(pg => pg.from))).toEqual([
      ['photo', 'pdf'],
    ]);
    // Nothing is lost: the photo is held on the screen, under a line, and the note stays.
    await expect(page.getByText('1 photo will not be sent.', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Not handed in, page 1' })).toBeVisible();
    await expect(page.getByLabel('Note for Your Teacher')).toHaveValue('My first try.');
    // Send sends the rest: the PDF's page.
    await expect(page.locator('.sp-send-page-img')).toHaveCount(1);
    await page.getByRole('button', { name: 'Hand It In' }).click();
    await expect
      .poll(() => posts.filter(p => p.body.route === 'send-start').map(p => p.body.pages.map(pg => pg.from)))
      .toEqual([['photo', 'pdf'], ['pdf']]);
  });

  test('Text Editor turned off with writing in: the writing stays a draft, is said, and the photo still goes', async ({
    page,
  }) => {
    const draft = { v: 1, blocks: [{ t: 'p', c: [{ x: 'My poster is about cells.' }] }] };
    const { fn, posts } = await withTicks(page, 'photos', { ...ALL, files: false });
    fn.state.writing = {
      ok: true,
      draft: { body: draft, rev: 2, chars: 25, saved_at: new Date().toISOString() },
      sent: [],
    };
    // Opened again, so the draft is read.
    await page.getByRole('button', { name: 'Back' }).click();
    await page
      .locator('.sp-piece', { hasText: 'Science Fair Proposal' })
      .getByRole('button', { name: 'Hand In My Work' })
      .click();
    await expect(page.locator('.sp-wr-card')).toContainText('My poster is about cells.');
    await chooser(page).setInputFiles(PHOTO);
    await expect(page.locator('.sp-send-page-img')).toHaveCount(1);
    fn.world.assessments[WORK.fair].takes = only({ photos: true });
    await page.getByRole('button', { name: 'Hand It In' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Your teacher is not taking writing for this assignment. You can still send your other work.',
    );
    await expect(
      page.getByText(
        'Your writing is saved. It will not be sent. Your teacher is not taking writing for this assignment.',
      ),
    ).toBeVisible();
    // Send names only what goes now, and sends it: the photo, with no writing.
    // (Its upload is not served here: the start is what this test reads.)
    await page.getByRole('button', { name: 'Hand It In' }).click();
    await expect.poll(() => posts.filter(p => p.body.route === 'send-start').length).toBe(1);
    expect(fn.state.writingSends).toHaveLength(1);
  });

  for (const photos of [true, false]) {
    test(`a page that did not send: Retake Page 1 ${photos ? 'is there with Photos on' : 'is not there with Photos off'}`, async ({
      page,
    }) => {
      // The pages' upload links are not served here, so the first page does not go up.
      await withTicks(page, 'photos_files', photos ? ALL : only({ files: true }));
      await chooser(page).setInputFiles(photos ? PHOTO : PDF);
      await expect(page.locator('.sp-send-page-img')).toHaveCount(1);
      await page.getByRole('button', { name: 'Hand It In' }).click();
      await expect(page.getByRole('heading', { name: 'Page 1 Wasn’t Handed In' })).toBeVisible();
      await expect(page.getByText('Retake Page 1')).toHaveCount(photos ? 1 : 0);
      await expect(page.getByRole('button', { name: 'Hand In Page 1 Again' })).toBeVisible();
    });
  }

  test('the server refuses and nothing seems to have changed: Send is held, and the line says to ask', async ({
    page,
  }) => {
    const { posts } = await withTicks(page, 'photos_files', ALL, {
      serve: {
        answer: body => (body.route === 'send-start' ? { status: 200, json: { ok: false, error: 'kind_off' } } : null),
      },
    });
    await chooser(page).setInputFiles(PHOTO);
    await page.getByRole('button', { name: 'Hand It In' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Your teacher changed how to send this assignment. Ask your teacher what to send.',
    );
    await expect(page.getByRole('button', { name: 'Hand It In' })).toBeDisabled();
    expect(posts.filter(p => p.body.route === 'send-start')).toHaveLength(1);
  });

  for (const takes of [only({ link: true }), only({ photos: true }), only({ files: true, writing: true })]) {
    test(`Work Together beside the ticks: ${Object.keys(takes)
      .filter(k => takes[k])
      .join(', ')}`, async ({ page }) => {
      const team = {
        ok: true,
        team: { state: 'none', members: [], can_start: true, needs_ok: false, max: null, by_teacher: false },
      };
      // The piece is set to groups the students make: the `team` route offers Start or Join a Group.
      const fresh = await withTicks(page, 'photos_files', takes, {
        serve: { answer: body => (body.route === 'team' ? { status: 200, json: team } : null) },
      });
      await expect(page.getByRole('button', { name: 'Start a Group' })).toBeVisible();
      await fits(page);
      expect(fresh.errors).toEqual([]);
    });
  }

  for (const scheme of ['light', 'dark']) {
    for (const wide of [false, true]) {
      test(`held pages, Files and Link fit at phone width, ${scheme}${wide ? ', wide font' : ''}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        const { fn } = await withTicks(page, 'photos_files', { ...ALL, link: true }, wide ? { css: WIDE } : {});
        await chooser(page).setInputFiles(PHOTO);
        fn.world.assessments[WORK.fair].takes = only({ files: true, link: true });
        await page.getByRole('button', { name: 'Hand It In' }).click();
        // Every page held, and nothing else can go from here: the line says what to do, and Send cannot be pressed.
        await expect(page.getByText('1 photo will not be sent.', { exact: true })).toBeVisible();
        await expect(page.getByRole('alert')).toHaveText(
          'Your teacher is not taking photos or writing for this assignment. Choose another way to send it below.',
        );
        await expect(page.getByRole('button', { name: 'Hand It In' })).toBeDisabled();
        await fits(page);
        if (SHOTS) {
          await page.screenshot({ path: `${SHOTS}/phone-held-${scheme}${wide ? '-wide' : ''}.png`, fullPage: true });
        }
      });
    }
  }
});

test.describe('a Chromebook', () => {
  test.use(CHROMEBOOK);
  for (const scheme of ['light', 'dark']) {
    test(`Files, Text Editor and Link at Chromebook width, ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await withTicks(page, 'photos_files', only({ files: true, writing: true, link: true }));
      expect((await ways(page)).order).toEqual(['Choose a File', 'Write It Here', 'Paste a Link']);
      await fits(page);
      if (SHOTS)
        await page.screenshot({ path: `${SHOTS}/chromebook-files-writing-link-${scheme}.png`, fullPage: true });
    });
  }
});

test.describe('Preview as Student, Demo Mode', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  /* Demo Mode's sample class is read on every start from shared/seed-data.js. Fetched by a script tag until Dec 13
     2026, it held back the page's load event, so the class was there when goto returned; fetched with import() now,
     it is not (measured: at the load event the page still said Loading your classes), so each load waits for it. */
  const sampleLoaded = page =>
    page.waitForFunction(() => {
      const cid = typeof getActiveCourse === 'function' && getActiveCourse();
      return !!cid && getAssessments(cid).some(a => a.id === 'sci8a21');
    });

  async function preview(page, kinds) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/login.html?demo=1');
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
    await appBooted(page);
    await sampleLoaded(page);
    await page.evaluate(k => {
      setCourseSendWork('sci8', { send_work: true });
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
    await page.goto('/assignments');
    await sampleLoaded(page);
    const title = await page.evaluate(() => getAssessments(getActiveCourse()).find(a => a.id === 'sci8a21').title);
    const card = page.locator('.assess-card', { hasText: title }).first();
    await card.locator('.assess-bar, .assess-head, h3, .assess-title').first().click();
    const open = page.locator('.assess-card.open').first();
    await open.locator('[data-action="toggleCardMenu"]').first().click();
    await open.locator('.assess-menu:not([hidden]) [data-action="viewAsStudent"]').click();
    const overlay = page.locator('#preview-student');
    await overlay.locator('[data-act="send-open"][data-piece="sci8a21"]').click();
    await expect(overlay.locator('#sp-send-title')).toBeVisible();
    return overlay;
  }

  test('the preview follows the ticks saved in the form', async ({ page }) => {
    test.skip(test.info().project.name.startsWith('webkit'), 'the teacher app; the student page runs in WebKit above');
    await preview(page, only({ files: true }));
    expect(await ways(page)).toEqual({
      order: ['Choose a File'],
      filled: ['Choose a File'],
      // The teacher's preview does not load s/send-kept.ts, and hands nothing in: no Office files in its list.
      accept: 'application/pdf',
      hint: '',
      send: true,
      note: true,
    });
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/preview-files-alone.png` });
  });

  test('Recording and Link in the preview: shown as the student sees them, and not pressable', async ({ page }) => {
    test.skip(test.info().project.name.startsWith('webkit'), 'the teacher app');
    const overlay = await preview(page, only({ recording: true, link: true }));
    await expect(overlay.getByRole('button', { name: 'Record Here' })).toBeDisabled();
    await expect(overlay.getByRole('button', { name: 'Paste a Link' })).toBeDisabled();
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/preview-recording-link.png` });
  });
});
