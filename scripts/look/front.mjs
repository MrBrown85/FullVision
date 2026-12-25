// The page Colin opens: each page of the app as React draws it, as the Mac drew it before, and as the Mac draws it after
// the change. No code words: the builders' page (builders.html) has those.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { escaped } from './board.mjs';
import { page } from './pages.mjs';
import { namesIn, OUT, readJson } from './place.mjs';
import { PAGES } from './states.mjs';

/** Colin's order (Dec 25 2026). He likes the Mac's Dashboard as it is, so it is last and shows no difference. */
const FIRST = ['New Assessment', 'Assignments', 'Reporting', 'Grader', 'Shared Parts'];
const KEPT = 'Dashboard';
/** The night the look was changed: a Mac picture from before it is an older app. */
const STARTED = Date.parse('2026-12-25T00:25:00-07:00');
const MEASURED = ['height', 'width', 'size', 'weight', 'colour', 'gap'];

const chip = text =>
  escaped(text).replace(/#[\da-f]{6}/g, each => `<span class="i" style="background:${each}"></span> this`);

/** The worst of each kind, so one bad row of buttons doesn't fill the list. */
function worst({ rows }) {
  const all = rows.flatMap(({ name, table }) => (table ?? []).map(each => ({ ...each, name })));
  const each = MEASURED.map(kind => all.filter(one => one.kind === kind && one.plain).sort((a, b) => b.by - a.by)[0]);
  return each.filter(Boolean).sort((a, b) => b.by - a.by);
}

function section(board) {
  const { rows } = board;
  const [before, after] = ['before', 'after'].map(side => rows.map(row => row[side]).filter(Boolean));
  const notes = [];
  if (!after.length) notes.push('No new Mac picture yet.');
  if (before.some(({ at }) => at < STARTED))
    notes.push(`This Mac picture is older than tonight’s work (${before[0].taken}).`);
  const found = worst(board).slice(0, 4);
  const about = after.length ? 'What still differs most' : 'What differs most';
  const list = found.length
    ? `<p>${about}:</p><ul>${found.map(({ plain }) => `<li>${chip(plain)}</li>`).join('')}</ul>`
    : '';
  return `<h3 id="${board.id}">${escaped(board.title.replace(/^.*?: /, ''))}</h3><p>${notes.join(' ')}</p>
<a href="boards/${board.id}.png"><img loading="lazy" src="boards/${board.id}.png?${Date.now()}" alt=""></a>${list}`;
}

const EVERYWHERE = [
  'Main buttons are 24 high on the Mac and 32 in the React app, with lighter words and a brighter blue.',
  'Other buttons are a plain grey block. In the React app they are white with a thin line around them.',
  'Boxes to type in are 25 high on the Mac and 40 in the React app, with smaller words and tighter corners.',
  'Menus to choose from have no box around them on the Mac.',
  'In a row of choices, the chosen one is dull grey and jumps. In the React app it is white, with a soft shadow, and slides.',
  'New Assessment is a narrow window of grey blocks. In the React app it is a wide page of white cards.',
  'The two apps use different lettering.',
  'Far less moves: the Grader has 4 movements on the Mac and 32 in the React app.',
];

export function writeFront() {
  const folder = join(OUT, 'boards');
  const facts = namesIn(folder, '.json').map(each => readJson(join(folder, each)));
  const places = new Map(PAGES.flatMap(({ states }) => states.map(({ id }) => id)).map((id, at) => [id, at]));
  const others = PAGES.map(({ page: name }) => name).filter(name => name !== KEPT);
  const names = [...new Set([...FIRST, ...others]), KEPT];
  const own = name =>
    facts
      .filter(each => each.page === name)
      // With no Mac picture there is nothing to compare: those are named at the top.
      .filter(each => each.rows.some(row => row.before || row.after))
      .sort((a, b) => (places.get(a.id) ?? 0) - (places.get(b.id) ?? 0) || a.id.localeCompare(b.id));
  const link = name => name.toLowerCase().replaceAll(' ', '-');
  const pages = facts.filter(each => !each.isPart && each.page !== KEPT);
  const old = pages.filter(({ rows }) => rows[0].before?.at < STARTED);
  const done = pages.filter(({ rows }) => rows[0].after);
  const none = pages.filter(({ rows }) => !rows[0].before && !rows[0].after);
  const titles = some => some.map(({ title }) => escaped(title)).join('<br>');
  const oldest = old.length
    ? `<details><summary><b>${old.length} of the “before” pictures are older than tonight’s work.</b> They show the Mac app
as it was on Dec 23 or 24, and each says so.</summary>${titles(old)}</details>`
    : '<p>Every Mac picture is from tonight.</p>';
  const body = names.map(name => {
    if (name === KEPT) return `<h2 id="${link(name)}">${name}</h2><p>You like this one as it is, so it stays.</p>`;
    const boards = own(name).map(section).join('\n');
    return `<h2 id="${link(name)}">${name}</h2>${boards || '<p>There is no picture of these on the Mac yet.</p>'}`;
  });
  writeFileSync(
    join(OUT, 'index.html'),
    page(
      'The React App and the Mac App',
      `<h1>The React App and the Mac App</h1>
<p>React on the left, then the Mac before, then the Mac after where the new work is done. ${done.length} of
${pages.length} have an after picture. Click a picture to see it large. Every name in them is from the sample class.</p>
${oldest}
<details><summary>${none.length} have no Mac picture at all</summary>${titles(none)}</details>
<nav>${names.map(name => `<a href="#${link(name)}">${name}</a>`).join('')}</nav>
<h2>Before Tonight, on Most Pages</h2><ul>${EVERYWHERE.map(each => `<li>${each}</li>`).join('')}</ul>
<p>Pictures can’t show what moves, what happens under the pointer, or how it feels. On the Mac’s pictures the list of
students on the left is blank, with a black edge: the picture can’t catch it, but the app shows it.</p>
${body.join('\n')}
<p><a href="builders.html">For the builders: every board and every measurement</a></p>`,
    ),
  );
}
