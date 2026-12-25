// The page Colin opens: each page of the app as React draws it, beside the Mac now. No code words: the builders' page
// (builders.html) has those.
import { statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { escaped } from './board.mjs';
import { page } from './pages.mjs';
import { macFolder, OUT, readJson } from './place.mjs';
import { BOXES, KEPT, NOW, SHOWN } from './shown.mjs';
import { PAGES } from './states.mjs';

const STYLE = `<style>.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}.pair b{display:block}
.cut{display:block;overflow:hidden;border:1px solid #d1d1d6}.cut img{display:block;max-width:none;border:0}</style>`;
const STATES = new Map(PAGES.flatMap(({ states }) => states).map(state => [state.id, state]));
const MAC = relative(OUT, macFolder(NOW));
const link = name => name.toLowerCase().replaceAll(' ', '-');

/** A picture, or the part of it in the box; it opens whole when clicked. */
function picture(path, box) {
  const { mtimeMs } = statSync(join(OUT, path));
  const [x, y, width, height] = box ?? [0, 0, 1440, 0];
  const part = n => `${(n / width) * 100}%`;
  const cut = box ? ` style="aspect-ratio:${width}/${height}"` : '';
  const place = `width:${part(1440)};margin:-${part(y)} 0 0 -${part(x)}`;
  const size = box ? place : 'width:100%';
  return `<a class="cut" href="${path}"${cut}><img loading="lazy" src="${path}?${mtimeMs}" alt="" style="${size}"></a>`;
}

/** What someone read by eye: { "<state>": { commit, says: [], note? } }, kept beside the pictures. Another commit's is not shown. */
function view(id, notes, commits) {
  const { name, mac } = STATES.get(id);
  const kept = notes[id];
  const { says, note } = kept && commits[mac]?.startsWith(kept.commit) ? kept : { says: [] };
  const list = says.length
    ? `<p>What still differs:</p><ul>${says.map(each => `<li>${escaped(each)}</li>`).join('')}</ul>`
    : '';
  return `<h3 id="${id}">${escaped(name)}</h3><div class="pair"><div><b>React</b>${picture(`web/${id}.png`, BOXES[id])}</div>
<div><b>Mac Now</b>${picture(`${MAC}/${mac}.png`)}</div></div>${list}${note ? `<p>${escaped(note)}</p>` : ''}`;
}

export function writeFront() {
  const notes = readJson(join(OUT, 'notes.json')) ?? {};
  const { commits = {} } = readJson(join(OUT, MAC, 'branch.json')) ?? {};
  const names = [...Object.keys(SHOWN), KEPT.page];
  const body = Object.entries(SHOWN).map(
    ([name, ids]) => `<h2 id="${link(name)}">${name}</h2>${ids.map(id => view(id, notes, commits)).join('\n')}`,
  );
  const everywhere = (notes.everywhere?.says ?? []).map(each => `<li>${escaped(each)}</li>`).join('');
  writeFileSync(
    join(OUT, 'index.html'),
    page(
      'The React App and the Mac App',
      `${STYLE}<h1>The React App and the Mac App</h1>
<p><b>${escaped(notes.when ?? '')}</b></p>
<p>React is on the left and the Mac on the right, at the same width. Click a picture to see it large. Every name is from the
sample class.</p>
<nav>${names.map(name => `<a href="#${link(name)}">${name}</a>`).join('')}</nav>
${everywhere ? `<h2>On Most Pages</h2><ul>${everywhere}</ul>` : ''}
<p>Pictures can’t show what moves, or what happens under the pointer.</p>
${body.join('\n')}
<h2 id="${link(KEPT.page)}">${KEPT.page}</h2><p>You like this one as it is, so it stays.</p>
${picture(`${MAC}/${KEPT.mac}.png`)}
<p><a href="builders.html">For the builders: every board and every measurement</a></p>`,
    ),
  );
}
