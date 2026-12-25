// One board: the web's picture on the left and the Mac's on the right, at one scale, with what differs by number. Each is
// kept as a picture (boards/<id>.png) and its facts (boards/<id>.json), and the index is made from all the facts there are.
import { cpSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { compare } from './compare.mjs';
import { pictureAt } from './pixels.mjs';
import { git, isAsked, macFolder, namesIn, OUT, readJson } from './place.mjs';
import { PAGES } from './states.mjs';

const REST = 'claude/all-mac-pages-next';
export const escaped = text =>
  String(text).replace(/[&<>"]/g, each => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[each]);

/** Puts a picture run's files with the branch's others, and remembers the commit. */
export function gather(branch, from, commit) {
  const folder = macFolder(branch);
  mkdirSync(folder, { recursive: true });
  for (const file of [...namesIn(from, '.png'), ...namesIn(from, '.json')])
    cpSync(join(from, file), join(folder, file), { preserveTimestamps: true });
  writeFileSync(join(folder, 'branch.json'), JSON.stringify({ branch, commit }));
}

/** The Mac's picture by its name, from the branch asked for, or the page's own builder's, or the pages as they were. */
function macPicture(name, branches) {
  for (const branch of branches.filter(Boolean)) {
    const folder = macFolder(branch);
    const file = name && join(folder, `${name}.png`);
    if (!file || !existsSync(file)) continue;
    const { commit = '' } = readJson(join(folder, 'branch.json')) ?? {};
    const taken = statSync(file).mtime.toLocaleString('en-CA', { timeZone: 'America/Vancouver', hour12: false });
    return { file, branch, commit, taken: taken.slice(0, 17), said: readJson(file.replace(/png$/, 'json')) };
  }
  return null;
}

function pair(id, name, mac, branches) {
  const file = join(OUT, 'web', `${id}.png`);
  const web = existsSync(file) ? { file, said: readJson(file.replace(/png$/, 'json')) } : null;
  const there = macPicture(mac, branches);
  const table = web && there?.said ? compare(web.said, there.said, pictureAt(web.file), pictureAt(there.file)) : null;
  return { id, name, mac, web, there, table };
}

/** A part's Mac picture may be named with one dash or two, and with or without its look. */
const partKey = name => name.replace(/-?NSAppearanceNameAqua$|-light$/, '').replace(/-+/g, '-');

/** Every part with a web or Mac picture, as { id: 'segments', rows }. */
function partBoards(only, branch) {
  const pages = new Set(PAGES.flatMap(({ states }) => states.map(({ id }) => id.split('--')[0])));
  const ids = namesIn(join(OUT, 'web'), '.png')
    .map(each => each.slice(0, -4))
    .filter(id => !pages.has(id.split('--')[0]));
  const from = branch ?? 'claude/mac-look-controls';
  const macs = new Map(namesIn(macFolder(from), '.png').map(each => [partKey(each.slice(0, -4)), each.slice(0, -4)]));
  const parts = [...new Set(ids.map(id => id.split('--')[0]))].filter(part => isAsked(only, part));
  return parts.map(part => {
    const own = ids.filter(id => id.startsWith(`${part}--`)).sort((a, b) => order(a) - order(b));
    const rows = own.map(id => pair(id, stateName(id), macs.get(partKey(id)) ?? '', [from]));
    const used = new Set(own.map(partKey));
    const longer = parts.filter(each => each.startsWith(`${part}-`));
    for (const [key, file] of macs) {
      if (!key.startsWith(`${part}-`) || used.has(key) || longer.some(each => key.startsWith(`${each}-`))) continue;
      if (!/dark/i.test(file)) rows.push(pair(`${part}--${key.slice(part.length + 1)}`, stateName(file), file, [from]));
    }
    return { id: part, title: stateName(part), page: 'Shared Parts', rows };
  });
}
const TOUCHED = ['hover', 'pressed', 'focused', 'disabled'];
const order = id => TOUCHED.findIndex(each => id.endsWith(each)) + 1;
const stateName = id =>
  id
    .split('--')
    .at(-1)
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const picture = (side, one, missing) => {
  if (!one) return `<div class="none">${escaped(missing)}</div>`;
  const { width } = pictureSize(one.file);
  return `<img src="${pathToFileURL(one.file).href}?${statSync(one.file).mtimeMs}" style="width:${width / 2 / side}px">`;
};
const pictureSize = file => {
  const { width, height } = pictureAt(file);
  return { width, height };
};

const STYLE = `body{margin:0;font:14px/1.4 -apple-system,sans-serif;color:#1d1d1f;background:#fff}
main{display:inline-block;padding:20px}h1{font-size:20px;margin:0 0 2px}p{margin:0 0 12px;color:#636366}
.row{display:grid;grid-template-columns:var(--cols);gap:16px;align-items:start;margin-bottom:16px}
.row>b{font-weight:600}img{display:block;outline:1px solid #c7c7cc}.shot{max-height:760px;overflow:hidden}
.none{display:grid;place-items:center;min-height:60px;padding:20px;background:#d1d1d6;color:#1d1d1f;text-align:center}`;

const missingMac = (mac, name) =>
  mac ? `The Mac’s picture ${mac}.png has not been made.` : `No picture test on the Mac takes this: ${name}.`;

/** The board as a page. A whole page is drawn at half size, and a part at its own. */
function boardPage({ title, rows, isPart }, commits) {
  const side = isPart ? 1 : 2;
  const cols = isPart ? '150px minmax(330px, auto) minmax(330px, auto)' : '720px minmax(430px, 720px)';
  const lines = rows.map(row => {
    const name = isPart ? `<b>${escaped(row.name)}</b>` : '';
    const web = picture(side, row.web, 'The web’s picture has not been made.');
    const mac = picture(side, row.there, missingMac(row.mac, row.name));
    return `<div class="row">${name}<div class="shot">${web}</div><div class="shot">${mac}</div></div>`;
  });
  const heads = `<div class="row">${isPart ? '<b></b>' : ''}<b>Web, ${commits[0]}</b><b>Mac, ${commits[1]}</b></div>`;
  return `<!doctype html><meta charset="utf-8"><style>${STYLE}main{--cols:${cols}}</style>
<main><h1>${escaped(title)}</h1><p></p>${heads}${lines.join('\n')}</main>`;
}

export async function makeBoards(only, branch) {
  mkdirSync(join(OUT, 'boards'), { recursive: true });
  const pages = PAGES.flatMap(({ page, builder, states }) =>
    states
      .filter(({ id }) => isAsked(only, id))
      .map(({ id, name, mac }) => {
        const row = pair(id, name, mac, branch ? [branch] : [builder, REST]);
        return { id, title: `${page}: ${name}`, page, rows: [row] };
      }),
  );
  const boards = [...pages, ...partBoards(only, branch).map(each => ({ ...each, isPart: true }))];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1520, height: 900 }, deviceScaleFactor: 2 });
  for (const board of boards) {
    const { web } = board.rows.find(row => row.web) ?? {};
    const { there } = board.rows.find(row => row.there) ?? {};
    const commits = [
      web?.said?.commit.slice(0, 9) ?? 'no picture',
      there ? `${there.branch} ${there.commit.slice(0, 9)}, taken ${there.taken}` : 'no picture',
    ];
    const file = join(OUT, 'boards', `${board.id}.html`);
    writeFileSync(file, boardPage(board, commits));
    await page.goto(pathToFileURL(file).href);
    await page.locator('main').screenshot({ path: file.replace(/html$/, 'png') });
    const rows = board.rows.map(({ id, name, mac, web, there, table }) => ({
      id,
      name,
      mac,
      hasWeb: !!web,
      hasMac: !!there,
      table,
    }));
    const facts = { id: board.id, title: board.title, page: board.page, isPart: !!board.isPart, commits, rows };
    writeFileSync(file.replace(/html$/, 'json'), JSON.stringify(facts, null, 1));
    console.log(`  boards/${board.id}.png`);
  }
  await browser.close();
  return boards.map(({ id }) => id);
}

export const headOf = branch => git('rev-parse', '--verify', `${branch}^{commit}`);
