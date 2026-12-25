// The builders' index of every board, and the named-values table: plain pages that open from the disk.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escaped } from './board.mjs';
import { namesIn, OUT, readJson } from './place.mjs';
import { PAGES } from './states.mjs';
import { handRows, motionRows, movingRows, sameRows, tokenRows } from './values.mjs';

const STYLE = `body{margin:0 auto;max-width:1560px;padding:24px;font:15px/1.5 -apple-system,sans-serif;color:#1d1d1f}
h1{font-size:26px;margin:0}h2{font-size:21px;margin:36px 0 8px}h3{font-size:16px;margin:24px 0 6px}
img{max-width:100%;border:1px solid #d1d1d6}table{border-collapse:collapse;margin:8px 0 16px;font-size:13px}
td,th{padding:4px 10px;border-bottom:1px solid #d1d1d6;text-align:left;vertical-align:top}th{background:#f5f5f7}
pre{padding:12px;background:#f5f5f7;overflow:auto}code{font:12px ui-monospace,monospace}
.i{display:inline-block;width:14px;height:14px;border:1px solid #0003;vertical-align:-2px;margin-right:4px}
nav a{margin-right:14px}summary{cursor:pointer}`;

const TOOL = 'node /Users/brown_colin/FullVision/.claude/worktrees/look-boards/scripts/look/boards.mjs';
const HOW = `# After a Mac change: the pictures (a Swift turn, from your own worktree, committed). Name one test to go faster.
FV_PICTURES=/tmp/my-pictures m5-test GradebookPictures/takesTheGrader
# Then the board of just that page or part, from those pictures. A few seconds. No Swift, no build.
${TOOL} board --only grader --mac claude/mac-look-grader --from /tmp/my-pictures
# Only when the web app has changed: its pictures again (all, or --only new-assessment,segments).
heavy ${TOOL} web --only new-assessment`;

const chip = text =>
  escaped(text).replace(/#[\da-f]{6}/g, each => `<span class="i" style="background:${each}"></span>${each}`);
const table = (heads, rows) =>
  `<table><tr>${heads.map(each => `<th>${each}</th>`).join('')}</tr>${rows
    .map(row => `<tr>${row.map(each => `<td>${chip(each)}</td>`).join('')}</tr>`)
    .join('\n')}</table>`;
export const page = (title, body) =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>${title}</title><style>${STYLE}</style>${body}</html>\n`;

function differences({ rows, isPart }) {
  return rows
    .map(({ name, web, before, after, table: found }) => {
      const last = after ?? before;
      const from = last ? `<code>web ${web.slice(0, 9)}, ${last.branch} ${last.commit.slice(0, 9)}</code> ` : '';
      const head = `${isPart ? `<b>${escaped(name)}.</b> ` : ''}${from}`;
      if (!last) return isPart ? '' : '<p>No Mac picture yet.</p>';
      if (!found) return `<p>${head}${web ? 'The Mac’s picture came with no measurements.' : 'No web picture.'}</p>`;
      if (!found.length) return `<p>${head}Nothing differs by number.</p>`;
      const list = found.map(({ what, web, mac }) => [what, web, mac]);
      const heads = ['What', 'Web', 'Mac'];
      const rest =
        list.length > 12
          ? `<details><summary>${list.length - 12} more</summary>${table(heads, list.slice(12))}</details>`
          : '';
      return `<p>${head}${list.length} differ by number.</p>${table(heads, list.slice(0, 12))}${rest}`;
    })
    .join('');
}

export function writeBoards() {
  const folder = join(OUT, 'boards');
  const facts = namesIn(folder, '.json').map(each => readJson(join(folder, each)));
  const groups = [...PAGES.map(({ page: name }) => name), 'Shared Parts'];
  const places = new Map(PAGES.flatMap(({ states }) => states.map(({ id }) => id)).map((id, at) => [id, at]));
  const link = name => name.toLowerCase().replaceAll(' ', '-');
  const missing = facts.filter(({ isPart, rows }) => !isPart && rows.some(({ mac }) => !mac)).map(({ title }) => title);
  const body = groups.map(name => {
    const own = facts
      .filter(each => each.page === name)
      .sort((a, b) => (places.get(a.id) ?? 0) - (places.get(b.id) ?? 0) || a.id.localeCompare(b.id));
    const boards = own.map(
      each => `<h3 id="${each.id}">${escaped(each.title)} <code>${each.id}</code></h3>
<a href="boards/${each.id}.png"><img loading="lazy" src="boards/${each.id}.png" alt=""></a>${differences(each)}`,
    );
    return `<h2 id="${link(name)}">${name}</h2>${boards.join('\n')}`;
  });
  const links = groups.map(name => `<a href="#${link(name)}">${name}</a>`).join('');
  writeFileSync(
    join(OUT, 'builders.html'),
    page(
      'Every Board, for the Builders',
      `<h1>Every Board, for the Builders</h1><pre>${escaped(HOW)}</pre>
<p><a href="values.html"><b>Named values: colours, sizes, shadows and motion</b></a></p><nav>${links}</nav>
<p>To judge by, not a test. It can’t see motion, what a page does under the pointer, or how it feels. Text never matches
dot for dot: the web’s is Inter and the Mac’s is San Francisco.</p>
<details><summary>No picture test on the Mac takes these ${missing.length} states</summary>${missing.map(escaped).join('<br>')}</details>
${body.join('\n')}`,
    ),
  );
}

export function writeValues(web, mac) {
  const [tokens, same, motion, hand, moving] = [
    tokenRows(web, mac),
    sameRows(web, mac),
    motionRows(web, mac),
    handRows(web, mac),
    movingRows(web, mac),
  ];
  const is = kind => tokens.filter(each => each.is === kind);
  const differ = same.filter(each => !each.isSame);
  const row = each => [each.what, each.web, each.mac, each.by, String(each.uses), each.place, each.at];
  const heads = ['What', 'Web', 'Mac', 'Where the Mac’s comes from', 'Places on the Mac', 'Web file', 'Swift file'];
  const faults = motion.filter(each => each.faults.length);
  const alone = hand.filter(each => each.is === 'the Mac’s alone');
  const body = `<h1>Named Values</h1><p>Web ${web.slice(0, 9)}, Mac ${mac.slice(0, 9)}. Light, on a Retina screen.
<a href="builders.html">The boards</a></p>
<h2>The Same Thing in Both Apps: ${differ.length} of ${same.length} Differ</h2>${table(heads, differ.map(row))}
<details><summary>${same.length - differ.length} are the same</summary>${table(heads, same.filter(each => each.isSame).map(row))}</details>
<h2>How Much Moves or Answers the Pointer</h2>
<p>Lines of code that animate, and that change under the pointer. Apple’s own controls and sheets animate without a line.</p>
${table(
  ['Page', 'Web animates', 'Mac animates', 'Web hovers', 'Mac hovers'],
  moving.map(each => [each.page, each.webMoves, each.macMoves, each.webHovers, each.macHovers].map(String)),
)}
<h2>The Mac’s Animations: ${faults.length} of ${motion.length} Are Not the Web’s</h2>
<p>The web’s curves are cubic-bezier(0.25, 0.1, 0.25, 1) (--ease-out) and cubic-bezier(0.2, 0.7, 0.2, 1) (--motion-ease).
SwiftUI’s own .easeOut is another curve. ${motion.filter(each => each.faults.includes('time')).length} also last a time no token has.</p>
${table(
  ['Swift', 'Time', 'Curve', 'Not the web’s', 'Line'],
  motion.map(each => [each.at, each.time, each.curve, each.faults.join(', '), each.text]),
)}
<h2>The Tokens</h2><p>${is('same').length} are made for Swift from shared/tokens.css (scripts/tokens-swift.mjs) and are the same.
${is('differs').length} differ. ${is('not on the Mac').length} have no Swift value, so whatever needs one is written by hand:</p>
${table(
  ['Token', 'Web'],
  is('not on the Mac').map(each => [each.name, each.web]),
)}
${
  is('differs').length
    ? table(
        ['Token', 'Web', 'Mac'],
        is('differs').map(each => [each.name, each.web, each.mac]),
      )
    : ''
}
<h2>Sizes Written by Hand in Swift</h2><p>${alone.length} are numbers the web never writes. The rest are between the tokens in both apps.</p>
${table(
  ['Kind', 'Size', 'Places on the Mac', 'Places on the web', 'It is', 'Token', 'Files'],
  hand.map(each => [
    each.kind,
    each.value,
    String(each.count),
    String(each.web),
    each.is,
    each.token,
    each.files.slice(0, 4).join(', '),
  ]),
)}`;
  writeFileSync(join(OUT, 'values.html'), page('Named Values', body));
  writeFileSync(join(OUT, 'values.json'), JSON.stringify({ web, mac, same, motion, moving, tokens, hand }, null, 1));
  return { differ, same, faults, motion, tokens };
}
