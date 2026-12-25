// One board: the web's picture on the left and the Mac's on the right, at one scale, with what differs by number. Each is
// kept as a picture (boards/<id>.png) and its facts (boards/<id>.json), and the index is made from all the facts there are.
import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { compare } from './compare.mjs';
import { pictureAt } from './pixels.mjs';
import { git, isAsked, macFolder, namesIn, OUT, readJson } from './place.mjs';
import { PAGES } from './states.mjs';

/** The Mac's pages as they were before the look was changed. */
export const BEFORE = 'claude/all-mac-pages-next';
export const escaped = text =>
  String(text).replace(/[&<>"]/g, each => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[each]);

/** Puts a picture run's files with the branch's others, and remembers each one's commit. */
export function gather(branch, from, commit) {
  const folder = macFolder(branch);
  mkdirSync(folder, { recursive: true });
  const { commits = {} } = readJson(join(folder, 'branch.json')) ?? {};
  for (const file of namesIn(from, '.png')) {
    const name = file.slice(0, -4);
    commits[name] = commit;
    cpSync(join(from, file), join(folder, file), { preserveTimestamps: true });
    // A picture without measurements must not keep an older one's.
    rmSync(join(folder, `${name}.json`), { force: true });
    if (existsSync(join(from, `${name}.json`))) cpSync(join(from, `${name}.json`), join(folder, `${name}.json`));
  }
  writeFileSync(join(folder, 'branch.json'), JSON.stringify({ branch, commits }, null, 1));
}

/** The Mac's picture by its name, as one branch has it. */
function macPicture(name, branch) {
  const folder = macFolder(branch);
  const file = name && join(folder, `${name}.png`);
  if (!file || !existsSync(file)) return null;
  const commit = readJson(join(folder, 'branch.json'))?.commits[name] ?? '';
  return { file, branch, commit, at: statSync(file).mtimeMs, said: readJson(file.replace(/png$/, 'json')) };
}

/** One state: the web's picture, the Mac's before tonight's work, and the Mac's from the branch that changes it. */
function pair(id, name, mac, branch) {
  const file = join(OUT, 'web', `${id}.png`);
  const web = existsSync(file) ? { file, said: readJson(file.replace(/png$/, 'json')) } : null;
  const before = macPicture(mac, BEFORE);
  const after = branch === BEFORE ? null : macPicture(mac, branch);
  const last = after ?? before;
  const table = web && last?.said ? compare(web.said, last.said, pictureAt(web.file), pictureAt(last.file)) : null;
  return { id, name, mac, web, before, after, table };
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
    const rows = own.map(id => pair(id, stateName(id), macs.get(partKey(id)) ?? '', from));
    const used = new Set(own.map(partKey));
    const longer = parts.filter(each => each.startsWith(`${part}-`));
    for (const [key, file] of macs) {
      if (!key.startsWith(`${part}-`) || used.has(key) || longer.some(each => key.startsWith(`${each}-`))) continue;
      if (!/dark/i.test(file)) rows.push(pair(`${part}--${key.slice(part.length + 1)}`, stateName(file), file, from));
    }
    return { id: part, title: stateName(part), page: 'Shared Parts', rows };
  });
}
const TOUCHED = ['hover', 'pressed', 'focused', 'disabled'];
const order = id => TOUCHED.findIndex(each => id.endsWith(each)) + 1;
const PART = { 'button-main': 'Main Button', 'button-outline': 'Outlined Button', 'button-tinted': 'Tinted Button' };
const TOUCH = {
  hover: 'Under the Pointer',
  pressed: 'Pressed',
  focused: 'Chosen by Keyboard',
  disabled: 'Can’t Be Used',
};
const capital = word => word.charAt(0).toUpperCase() + word.slice(1);
/** A story's own name in plain words: Storybook writes ACountOfNone as acount-of-none. */
const stateName = id => {
  const words = (PART[id] ?? id.split('--').at(-1))
    .replace(/(^|-)a(count|filter|hint|line|list|number|short|title)/g, '$1a-$2')
    .split('-');
  const touch = TOUCH[words.at(-1)];
  if (touch) words.pop();
  const rest = words
    .filter(word => word !== 'resting')
    .map(capital)
    .join(' ');
  return [rest, touch].filter(Boolean).join(', ') || 'At Rest';
};

const picture = (side, one, missing) => {
  if (!one) return `<div class="none">${escaped(missing)}</div>`;
  const width = one.said ? one.said.width * 2 : pictureAt(one.file).width;
  return `<img src="${pathToFileURL(one.file).href}?${statSync(one.file).mtimeMs}" style="width:${width / 2 / side}px">`;
};
const STYLE = `body{margin:0;font:14px/1.4 -apple-system,sans-serif;color:#1d1d1f;background:#fff}
main{display:inline-block;padding:20px}h1{font-size:20px;margin:0 0 2px}p{margin:0 0 12px;color:#636366}
.row{display:grid;grid-template-columns:var(--cols);gap:16px;align-items:start;margin-bottom:16px}
.row>b{font-weight:600}img{display:block;outline:1px solid #c7c7cc}.shot{max-height:1500px;overflow:hidden}
.none{display:grid;place-items:center;min-height:60px;padding:20px;background:#d1d1d6;color:#1d1d1f;text-align:center}`;

const when = ({ at }) =>
  new Date(at).toLocaleString('en-CA', { timeZone: 'America/Vancouver', dateStyle: 'medium', timeStyle: 'short' });
const newest = (rows, side) => rows.map(row => row[side]).sort((a, b) => (b?.at ?? 0) - (a?.at ?? 0))[0];

/** The board as a page. A whole page is drawn at half size, and a part at its own. */
function boardPage({ title, rows, isPart }) {
  const side = isPart ? 1 : 2;
  const [before, after] = [newest(rows, 'before'), newest(rows, 'after')];
  const macs = [before && 'before', after && 'after'].filter(Boolean);
  if (!macs.length) macs.push('before');
  const cols = `${isPart ? '150px ' : ''}repeat(${macs.length + 1}, ${isPart ? 'minmax(330px, auto)' : '720px'})`;
  const lines = rows.map(row => {
    const name = isPart ? `<b>${escaped(row.name)}</b>` : '';
    const web = picture(side, row.web, 'No picture of the React app.');
    const shots = macs.map(each => picture(side, row[each], 'No picture of the Mac app.'));
    return `<div class="row">${name}${[web, ...shots].map(each => `<div class="shot">${each}</div>`).join('')}</div>`;
  });
  const said = {
    before: before ? `Mac App, Before (${when(before)})` : 'Mac App',
    after: after && `Mac App, After (${when(after)})`,
  };
  const heads = ['React App', ...macs.map(each => said[each])].map(each => `<b>${each}</b>`).join('');
  return `<!doctype html><meta charset="utf-8"><style>${STYLE}main{--cols:${cols}}</style>
<main><h1>${escaped(title)}</h1><div class="row">${isPart ? '<b></b>' : ''}${heads}</div>${lines.join('\n')}</main>`;
}

export async function makeBoards(only, branch) {
  mkdirSync(join(OUT, 'boards'), { recursive: true });
  const pages = PAGES.flatMap(({ page, builder, states }) =>
    states
      .filter(({ id }) => isAsked(only, id))
      .map(({ id, name, mac, builder: own }) => {
        return { id, title: `${page}: ${name}`, page, rows: [pair(id, name, mac, branch ?? own ?? builder)] };
      }),
  );
  const boards = [...pages, ...partBoards(only, branch).map(each => ({ ...each, isPart: true }))];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 2300, height: 900 }, deviceScaleFactor: 2 });
  for (const board of boards) {
    const file = join(OUT, 'boards', `${board.id}.html`);
    writeFileSync(file, boardPage(board));
    await page.goto(pathToFileURL(file).href);
    await page.locator('main').screenshot({ path: file.replace(/html$/, 'png') });
    const kept = one =>
      one && { branch: one.branch, commit: one.commit, at: one.at, taken: when(one), hasSaid: !!one.said };
    const rows = board.rows.map(({ web, before, after, ...row }) => {
      return { ...row, web: web?.said?.commit ?? '', before: kept(before), after: kept(after) };
    });
    const facts = { id: board.id, title: board.title, page: board.page, isPart: !!board.isPart, rows };
    writeFileSync(file.replace(/html$/, 'json'), JSON.stringify(facts, null, 1));
    console.log(`  boards/${board.id}.png`);
  }
  await browser.close();
  return boards.map(({ id }) => id);
}

export const headOf = branch => git('rev-parse', '--verify', `${branch}^{commit}`);
