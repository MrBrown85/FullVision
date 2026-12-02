#!/usr/bin/env node
/* Read one scanned file's stickers with two versions of the sticker reader, side by side
 * (shared/scan-label-look.js; pull request 2186, "Hold for real scan").
 *
 *   node scripts/sticker-read-file.mjs <scan.pdf | page.jpg | page.png> [other-ref]
 *
 * The file is made into pages exactly as Add Work does (PhotoShrink.prepare, pdf.js for a PDF), and
 * each page is read twice: by the reader in this checkout ("this"), and by the reader at `other-ref`
 * (default origin/claude/sticker-two-different, pull request 2186), taken from git. For each page it
 * prints the sticker code each one found, or "no one", which way up, and how long the read took.
 * Which student a code belongs to is the class's own list (Class Settings > Sticker Sheets); a code is
 * printed, never a name. Nothing is sent anywhere and no file is written: the page is served from
 * this checkout inside the browser. Run `git fetch origin` first so the other ref is current. */
/* global PhotoShrink, PhotoReaders, ScanLabelRead -- the evaluate below runs in the page */
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
import { basename, dirname, extname, resolve } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [file, otherRef = 'origin/claude/sticker-two-different'] = process.argv.slice(2);
if (!file || !existsSync(file)) {
  console.error('Usage: node scripts/sticker-read-file.mjs <scan.pdf | page.jpg | page.png> [other-ref]');
  process.exit(1);
}
const READER = ['shared/scan-label-look.js', 'shared/scan-label-pool.js', 'shared/scan-label-read.js'];
const fromGit = f => execFileSync('git', ['-C', root, 'show', otherRef + ':' + f], { encoding: 'utf-8' });
const readers = {
  this: READER.map(f => readFileSync(resolve(root, f), 'utf-8')),
  [otherRef]: READER.map(fromGit),
};
const TYPES = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
};
const MIME = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

const browser = await chromium.launch();
const out = {};
for (const [name, sources] of Object.entries(readers)) {
  const page = await browser.newPage();
  page.on('console', m => m.type() === 'error' && process.stderr.write(m.text() + '\n'));
  // A secure origin answered from this checkout: pdf.js and its worker load from vendor/ as in the app.
  await page.route('https://reader.localhost/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/')
      return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' });
    const local = resolve(root, '.' + path);
    if (!local.startsWith(root) || !existsSync(local)) return route.fulfill({ status: 404, body: '' });
    return route.fulfill({
      contentType: TYPES[extname(local)] || 'application/octet-stream',
      body: readFileSync(local),
    });
  });
  await page.goto('https://reader.localhost/');
  for (const f of ['vendor/jsqr/jsQR.js', 'shared/photo-readers.js', 'shared/photo-shrink.js'])
    await page.addScriptTag({ content: readFileSync(resolve(root, f), 'utf-8') });
  for (const src of sources) await page.addScriptTag({ content: src });
  const bytes = readFileSync(file).toString('base64');
  out[name] = await page.evaluate(
    async ({ bytes, fileName, type }) => {
      const bin = atob(bytes);
      const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      const prepared = await PhotoShrink.prepare(new File([u], fileName, { type }), {
        openPdf: PhotoReaders.openPdf,
        maxPages: 200,
      });
      if (!prepared || !prepared.ok) return { refused: JSON.stringify(prepared) };
      // Read on the page's own thread: the same look as the workers, with no server needed for them.
      ScanLabelRead.configure({ worker: null });
      const rows = [];
      for (const pg of prepared.pages) {
        const t0 = performance.now();
        const got = await ScanLabelRead.read(pg);
        rows.push({ size: pg.width + 'x' + pg.height, got, ms: Math.round(performance.now() - t0) });
      }
      return { rows };
    },
    { bytes, fileName: basename(file), type: MIME[extname(file).toLowerCase()] || '' },
  );
  await page.close();
}
await browser.close();

const say = r => (r.got ? 'sticker ' + r.got.code + (r.got.upsideDown ? ' (upside down)' : '') : 'no one');
const names = Object.keys(out);
for (const n of names) if (out[n].refused) console.log(n + ': the file was refused: ' + out[n].refused);
const pages = out.this.rows || [];
console.log(basename(file) + ': ' + pages.length + ' page(s)');
pages.forEach((r, i) => {
  const o = (out[otherRef].rows || [])[i];
  const differ = o && JSON.stringify(o.got) !== JSON.stringify(r.got) ? '   <- they differ' : '';
  console.log(
    'Page ' +
      (i + 1) +
      ' (' +
      r.size +
      ')\n' +
      '  this checkout: ' +
      say(r).padEnd(32) +
      r.ms +
      ' ms\n' +
      '  ' +
      otherRef +
      ': ' +
      (o ? say(o).padEnd(32) + o.ms + ' ms' : 'not read') +
      differ,
  );
});
