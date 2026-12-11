/**
 * The sticker reader in its worker gives exactly the answers it gave on the page's own thread
 * (shared/scan-label-read.js, shared/scan-label-worker.js, shared/scan-label-look.js; issue 1881).
 *
 * Every page is read three ways and the three answers must be the same, page by page:
 *   before    the reader as it was before the worker (e2e/fixtures/scan-label-read-before.js)
 *   worker    ScanLabelRead.read as the app calls it: in the background worker
 *   here      ScanLabelRead.read with no worker: the fallback, on the page's own thread
 * A page sorted to the wrong student shows one student's work under another's name, so a sticker
 * read must be read exactly as before and a sticker found before must still be found.
 *
 * Here: the unit tests' pages and small JPEG pages (a sticker, turned 90° and 270°, upside down, beside a
 * handout's QR, two different stickers, the same twice, lightly marked, torn, none). With
 * STICKER_COMPARE=all, also e2e/add-work-stickers.spec.js's 12-page scan and
 * scripts/sticker-read-trial.mjs's pages (every size and scan, its six cases, STICKER_COMPARE_TRIALS of
 * each, default 2): those are full-size pages, minutes on GitHub's runners, so they run on the Mac before
 * a change to the reader (`STICKER_COMPARE=all npx playwright test e2e/scan-label-worker.spec.js --timeout 0`).
 */
import { test, expect } from '@playwright/test';
import { resolve } from 'path';
import { installStickerPages } from './sticker-pages.js';
import { appSource } from '../tests/helpers/app-source.js';

const root = resolve(__dirname, '..');
const ALL = process.env.STICKER_COMPARE === 'all';
const TRIALS = Number(process.env.STICKER_COMPARE_TRIALS) || 2;
const FILES = [
  'vendor/qrcode.js',
  'vendor/jsqr/jsQR.js',
  'shared/photo-shrink.js',
  'shared/scan-label-look.js',
  'shared/scan-label-pool.js',
  'shared/scan-label-read.js',
  'e2e/fixtures/scan-label-read-before.js',
];

/* A bare page on the test server's own address, so the worker loads from the site as it does in the app.
   jsQR on the page counts its looks: the worker's reads must make none here. */
async function open(page) {
  await page.route('**/__sticker-compare', r =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }),
  );
  await page.goto('/__sticker-compare');
  for (const f of FILES) await page.addScriptTag({ content: appSource(resolve(root, f)) });
  await page.evaluate(() => {
    const real = window.jsQR;
    window.__pageLooks = 0;
    window.jsQR = function () {
      window.__pageLooks++;
      return real.apply(this, arguments);
    };
  });
  await installStickerPages(page);
}

/* Each page read before; in the workers, 1 to 4 of them (all pages asked at once: answers must come back
   to their own page); and here. */
async function compare(page, set, args, pick = [0, Infinity]) {
  return page.evaluate(
    async ({ set, args, pick }) => {
      const pages = (await window.StickerPages[set](...args)).slice(pick[0], pick[1] === null ? undefined : pick[1]);
      const answer = p =>
        p.then(
          g => g,
          e => 'rejected: ' + (e && (e.reason || e.message)),
        );
      const R = window.ScanLabelRead;
      const before = [];
      for (const p of pages) before.push(await answer(window.ScanLabelReadBefore.read(p.picture)));
      const looks0 = window.__pageLooks;
      const workers = {};
      for (const n of [1, 2, 3, 4]) {
        R.configure({ worker: undefined, workers: n });
        workers[n] = await Promise.all(pages.map(p => answer(R.read(p.picture))));
      }
      R.configure({ workers: null });
      const workerPageLooks = window.__pageLooks - looks0;
      R.configure({ worker: null });
      const here = [];
      for (const p of pages) here.push(await answer(R.read(p.picture)));
      R.configure({ worker: undefined });
      return {
        workerPageLooks,
        rows: pages.map((p, i) => ({
          name: p.name,
          before: before[i],
          workers: [1, 2, 3, 4].map(n => workers[n][i]),
          here: here[i],
        })),
      };
    },
    { set, args, pick: [pick[0], Number.isFinite(pick[1]) ? pick[1] : null] },
  );
}

function same(out) {
  expect(out.workerPageLooks, 'the worker read every page itself').toBe(0);
  for (const r of out.rows) {
    r.workers.forEach((got, i) => expect(got, r.name + ' (' + (i + 1) + ' workers)').toEqual(r.before));
    expect(r.here, r.name + ' (page thread)').toEqual(r.before);
  }
  return out.rows;
}

// The unit tests' pages, in two halves so each test stays well inside the time limit on GitHub's runners.
test('the unit tests’ sticker pages read the same before, in the worker and on the page', async ({ page }) => {
  await open(page);
  const rows = same(await compare(page, 'unit', [], [0, 9]));
  const by = Object.fromEntries(rows.map(r => [r.name, r.before]));
  // What the yardstick says, so a reader that finds nothing anywhere cannot pass.
  expect(by['a sticker']).toEqual({ code: 'K7M4QX2PABCD', upsideDown: false, turn: 0 });
  expect(by['upside down']).toEqual({ code: '23456789ABCD', upsideDown: true, turn: 180 });
  expect(by['two different stickers']).toBeNull();
  expect(by['the same sticker twice']).toMatchObject({ code: 'ZZZZYYYYXXXX' });
  expect(by['no code']).toBeNull();
});

test('the unit tests’ codes that are not stickers read the same, and are never taken', async ({ page }) => {
  await open(page);
  const rows = same(await compare(page, 'unit', [], [9, Infinity]));
  expect(rows).toHaveLength(8);
  expect(rows.map(r => r.before)).toEqual(Array(8).fill(null));
});

test('small scanned pages read the same: turned, upside down, damaged, two stickers, none', async ({ page }) => {
  await open(page);
  const rows = same(await compare(page, 'small', []));
  const by = Object.fromEntries(rows.map(r => [r.name, r.before]));
  expect(by['small: a sticker']).toEqual({ code: 'QRSTUVWXYZ23', upsideDown: false, turn: 0 });
  expect(by['small: turned 90°']).toEqual({ code: 'QRSTUVWXYZ23', upsideDown: false, turn: 90 });
  expect(by['small: turned 270°']).toEqual({ code: 'ABCDEFGHJKLM', upsideDown: false, turn: 270 });
  expect(by['small: upside down']).toEqual({ code: 'ABCDEFGHJKLM', upsideDown: true, turn: 180 });
  expect(by['small: a handout QR and a sticker']).toMatchObject({ code: 'NPQRSTUVWXYZ' });
  expect(by['small: two different stickers']).toBeNull();
  expect(by['small: the same sticker twice']).toMatchObject({ code: 'NPQRSTUVWXYZ' });
  expect(by['small: a torn sticker']).toBeNull();
  expect(by['small: no sticker']).toBeNull();
  expect(by['small: a handout QR only']).toBeNull();
});

test('a stopped read ends its work in the worker and never answers for the next page', async ({ page }) => {
  await open(page);
  const out = await page.evaluate(async () => {
    const [a, b] = await window.StickerPages.small();
    const R = window.ScanLabelRead;
    const ctl = new AbortController();
    // A page with no sticker takes longest: it is stopped mid-read.
    const none = (await window.StickerPages.small()).find(p => p.name === 'small: no sticker');
    const stopped = R.read(none.picture, { signal: ctl.signal }).then(
      () => 'answered',
      e => e.reason,
    );
    const next = R.read(b.picture);
    ctl.abort();
    const after = R.read(a.picture);
    return { stopped: await stopped, next: await next, after: await after };
  });
  expect(out.stopped).toBe('stopped');
  expect(out.next).toEqual({ code: 'QRSTUVWXYZ23', upsideDown: false, turn: 90 });
  expect(out.after).toEqual({ code: 'QRSTUVWXYZ23', upsideDown: false, turn: 0 });
});

test('when the worker cannot load, pages are read on the page with the same answers', async ({ page }) => {
  await open(page);
  await page.route('**/shared/scan-label-worker.js', r => r.fulfill({ status: 404, body: '' }));
  const out = await page.evaluate(async () => {
    const pages = await window.StickerPages.small();
    const R = window.ScanLabelRead;
    R.configure({ worker: undefined });
    const looks0 = window.__pageLooks;
    const got = await Promise.all(pages.map(p => R.read(p.picture)));
    const before = [];
    for (const p of pages) before.push(await window.ScanLabelReadBefore.read(p.picture));
    return { got, before, pageLooks: window.__pageLooks - looks0 };
  });
  expect(out.got).toEqual(out.before);
  expect(out.pageLooks).toBeGreaterThan(0);
});

/* Two different stickers on one page name no one (DECISIONS, Add Work for the Class 4: a doubtful read is never
   taken). Each pair's two stickers are also read alone: when today's reader finds each alone, the page with both
   must name no one; when it finds only one alone, the page names that one or no one, never the other. One sticker
   seen in parts that overlap is one sticker: those pages read as before. Worker and page thread agree. */
async function twoRows(page, kind) {
  return page.evaluate(async kind => {
    const pages = await window.StickerPages.two(kind);
    const R = window.ScanLabelRead;
    const now = await Promise.all(pages.map(p => R.read(p.picture)));
    const before = [];
    for (const p of pages) before.push(await window.ScanLabelReadBefore.read(p.picture));
    R.configure({ worker: null });
    const here = [];
    for (const p of pages) here.push(await R.read(p.picture));
    R.configure({ worker: undefined });
    return pages.map((p, i) => ({ name: p.name, pair: p.pair, now: now[i], here: here[i], before: before[i] }));
  }, kind);
}

function twoRules(rows) {
  const changed = [];
  for (const r of rows) {
    expect(r.here, r.name + ' (page thread)').toEqual(r.now);
    if (r.name.startsWith('bare: ')) continue;
    if (!r.name.startsWith('two: ')) expect(r.now, r.name + ' reads as before').toEqual(r.before);
    if (JSON.stringify(r.now) !== JSON.stringify(r.before)) changed.push(r.name);
  }
  for (const r of rows.filter(x => x.name.startsWith('two: '))) {
    const a = rows.find(x => x.name === 'alone A: ' + r.pair).now;
    const b = rows.find(x => x.name === 'alone B: ' + r.pair).now;
    if (a && b) expect(r.now, r.name + ': both read alone, so no one').toBeNull();
    else if (r.now) expect(r.now, r.name + ': only the one read alone').toEqual(a || b);
  }
  // One sticker over overlapping parts is still named, every one (each is on a white label, as printed).
  for (const o of rows.filter(x => x.name.startsWith('overlap: ')))
    expect(o.now, o.name + ': one sticker over overlapping parts').toMatchObject({ code: 'TWAAAAAAAAAA' });
  return changed;
}

test('two different stickers on a small page name no one; one sticker over overlapping parts is one sticker', async ({
  page,
}) => {
  await open(page);
  const rows = await twoRows(page, 'small');
  const changed = twoRules(rows);
  expect(rows.filter(r => r.name.startsWith('overlap: '))).toHaveLength(3);
  console.log('Changed from before: ' + (changed.join('; ') || 'none'));
  // Each pair here has both stickers readable alone, in Chromium and WebKit.
  expect(rows.filter(r => r.name.startsWith('two: ')).map(r => r.now)).toEqual(Array(5).fill(null));
});

// A code drawn straight onto ruled lines, with no white label round it, is not found (issue 2185): jsQR needs the
// quiet zone a printed sticker has. Pinned as it is today, so a renamed page, a failed load or a half fix turns
// this red; the same stickers on a white label are found (the overlap pages above).
test('a code with no white margin, on ruled lines, is not found (issue 2185)', async ({ page }) => {
  await open(page);
  const got = await page.evaluate(async () => {
    const pages = (await window.StickerPages.two('small')).filter(p => p.name.startsWith('bare: '));
    return pages.map(p => p.name).concat(await Promise.all(pages.map(p => window.ScanLabelRead.read(p.picture))));
  });
  expect(got).toEqual([
    'bare: small 96 px on the ruled lines at 300,390, no margin',
    'bare: small 96 px on the ruled lines at 100,420, no margin',
    null,
    null,
  ]);
});

test.describe('full-size pages (STICKER_COMPARE=all)', () => {
  test.skip(!ALL, 'full-size pages run on the Mac: STICKER_COMPARE=all');

  test('two different stickers on a scanned letter page name no one', async ({ page }) => {
    await open(page);
    const changed = twoRules(await twoRows(page, 'letter'));
    console.log('Changed from before: ' + (changed.join('; ') || 'none'));
  });

  test('two different small stickers on a 200 dpi page name no one', async ({ page }) => {
    await open(page);
    const changed = twoRules(await twoRows(page, 'scan200'));
    console.log('Changed from before: ' + (changed.join('; ') || 'none'));
  });

  test('the Add Work spec’s 12-page scan reads the same', async ({ page }) => {
    await open(page);
    const rows = same(await compare(page, 'scan', []));
    expect(rows.filter(r => r.before && r.before.code)).toHaveLength(5);
    console.log(rows.map(r => r.name + ': ' + JSON.stringify(r.before)).join('\n'));
  });

  for (const size of [0.25, 0.3, 0.35, 0.4, 0.44])
    for (const dpi of [200, 300])
      test('trial pages, ' + size + ' in at ' + dpi + ' dpi, read the same', async ({ page }) => {
        await open(page);
        const rows = same(await compare(page, 'trial', [size, dpi, TRIALS]));
        const found = rows.filter(r => r.before && r.before.code).length;
        console.log('TRIAL ' + size + ' in ' + dpi + ' dpi: ' + found + '/' + rows.length + ' found by all three');
      });
});
