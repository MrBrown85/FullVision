// Pictures and measurements of the new web app and the Mac app, side by side (docs/design.md, "The two apps side by
// side"). To judge by: it passes and fails nothing.
//
//   node scripts/look/boards.mjs values                              the named-values table
//   node scripts/look/boards.mjs web [--only new-assessment,button-main]   the web's pictures
//   node scripts/look/boards.mjs board [--only …] [--mac <branch> [--from <folder of pictures> [--at <their commit>]]]
//
// `--web` and `--mac` name the commit or branch of each app. The Mac's pictures are the ones a run of its picture tests
// left (FV_PICTURES names the folder); this starts no Swift.
import { gather, headOf, makeBoards } from './board.mjs';
import { writeFront } from './front.mjs';
import { writeBoards, writeValues } from './pages.mjs';
import { asked, commitOf, OUT } from './place.mjs';
import { takeWeb } from './web.mjs';

const [what, ...words] = process.argv.slice(2);
const said = asked(words);
const web = () => commitOf(said.web ?? 'origin/main');

if (what === 'web') {
  const failed = await takeWeb(web(), said.only);
  console.log(`In ${OUT}/web.${failed.length ? ` Not taken: ${failed.join(', ')}` : ''}`);
} else if (what === 'values') {
  const { differ, same } = writeValues(web(), commitOf(said.mac ?? 'claude/all-mac-pages-next'));
  console.log(`${differ.length} of ${same.length} differ: ${OUT}/values.html`);
} else if (what === 'board') {
  if (said.from) gather(said.mac, said.from, said.at ?? headOf(said.mac));
  const made = await makeBoards(said.only, said.mac);
  writeBoards();
  writeFront();
  console.log(made.length ? `${OUT}/index.html and builders.html` : `Nothing is called ${said.only}.`);
} else {
  console.log('values, web or board (see the top of scripts/look/boards.mjs).');
  process.exitCode = 2;
}
