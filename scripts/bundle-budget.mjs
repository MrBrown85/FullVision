// scripts/bundle-budget.mjs: how much each page of the Vite build downloads to open (docs/plans/vite-plan.md, slice 4).
//
// For each page entry in dist-vite/.vite/manifest.json: the entry file, every file its static `imports` reach (each
// once) and their `css`, as brotli bytes and a file count. Dynamic imports load on demand and are not counted; source
// maps are never fetched by a page and are not counted. The limits are tests/bundle-budget/<page>.json
// ({ "bytes": N, "files": N }), one file per page so two pull requests never edit one line.
//
// A byte budget has headroom: the measured number plus 2%, rounded up to the next 1,000. An exact budget made every
// pull request that added a line to a page edit that page's number, and two such pull requests then conflicted. The
// file count is exact.
//
//   npm run build:vite && npm run budget:vite     report, and exit 1 when a page is over
//   node scripts/bundle-budget.mjs --update       lower a byte budget (to the measured number with its headroom)
//                                                 once the page is more than 4% under it, and a file count to the
//                                                 measured count; never raises one
//
// Raising a budget is by hand in that page's file, with the reason in the pull request, as for scripts/size-limits.mjs.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BUDGET_DIR = 'tests/bundle-budget';

/** 'teacher/app.html' -> 'teacher-app': the budget file's name. */
export const budgetName = page => page.replace(/\.html$/, '').replace(/\//g, '-');

/** The files a page downloads to open: the entry, its static imports (each once) and their css. */
export function pageFiles(manifest, page) {
  const seen = new Set();
  const files = new Set();
  const visit = key => {
    if (seen.has(key)) return;
    seen.add(key);
    const chunk = manifest[key];
    files.add(chunk.file);
    (chunk.css || []).forEach(f => files.add(f));
    (chunk.imports || []).forEach(visit);
  };
  visit(page);
  return [...files];
}

/** { bytes (brotli, all files), files, biggest: the three largest as [name, bytes] } for one page. */
export function measurePage(manifest, page, dir) {
  const sizes = pageFiles(manifest, page).map(f => [
    f,
    zlib.brotliCompressSync(fs.readFileSync(path.join(dir, f))).length,
  ]);
  const biggest = sizes.sort((a, b) => b[1] - a[1]).slice(0, 3);
  return { bytes: sizes.reduce((n, s) => n + s[1], 0), files: sizes.length, biggest };
}

/** Plain sentences for each number over its budget; none when the page is within it. */
export function overBudget(page, now, budget) {
  const top = now.biggest.map(([f, b]) => `${f} (${b})`).join(', ');
  return ['bytes', 'files']
    .filter(k => now[k] > budget[k])
    .map(k => `${page} downloads ${now[k]} ${k} to open; its budget is ${budget[k]}. Biggest files: ${top}.`);
}

/** A byte budget for a page that measures `bytes`: 2% more, rounded up to the next 1,000. */
export const withHeadroom = bytes => Math.ceil((bytes * 1.02) / 1000) * 1000;

/** The budget after --update: each number only ever falls, and the bytes only once the page is more than 4% under
    them, so a small change to a page rewrites no budget. */
export const lowered = (now, budget) => ({
  bytes: now.bytes < budget.bytes * 0.96 ? Math.min(withHeadroom(now.bytes), budget.bytes) : budget.bytes,
  files: Math.min(now.files, budget.files),
});

export function run({
  dist = path.join(root, 'dist-vite'),
  budgetDir = path.join(root, BUDGET_DIR),
  update = false,
} = {}) {
  const manifestFile = path.join(dist, '.vite/manifest.json');
  if (!fs.existsSync(manifestFile)) return { code: 1, lines: [`No build at ${dist}. Run: npm run build:vite`] };
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const lines = [];
  let code = 0;
  for (const page of Object.keys(manifest).filter(k => manifest[k].isEntry && k.endsWith('.html'))) {
    const now = measurePage(manifest, page, dist);
    const file = path.join(budgetDir, budgetName(page) + '.json');
    const have = fs.existsSync(file);
    let budget = have ? JSON.parse(fs.readFileSync(file, 'utf8')) : { bytes: Infinity, files: Infinity };
    const over = overBudget(page, now, budget);
    if (!have && !update)
      over.push(`${page} has no budget file (${file}). Run: node scripts/bundle-budget.mjs --update`);
    if (over.length) code = 1;
    lines.push(...over);
    if (update && !over.length) {
      budget = lowered(now, budget);
      fs.mkdirSync(budgetDir, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(budget, null, 2) + '\n');
    }
    if (!over.length)
      lines.push(`${page}: ${now.bytes} bytes, ${now.files} files (budget ${budget.bytes}, ${budget.files}).`);
  }
  return { code, lines };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { code, lines } = run({ update: process.argv.includes('--update') });
  console.log(lines.join('\n'));
  process.exitCode = code;
}
