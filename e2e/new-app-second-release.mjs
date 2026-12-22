// Makes a second release of the new web app from the built one: every script has another name, in every file that names
// it, and the page says "two". Its service worker is built as the real one is.
//   node e2e/new-app-second-release.mjs <folder to write>
import { cpSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildWorker } from '../scripts/new-app-worker.mjs';

const folder = resolve(process.argv[2]);
cpSync('dist-app', folder, { recursive: true, filter: file => !file.endsWith('.map') });
rmSync(join(folder, 'sw.js'));

const assets = join(folder, 'assets');
const scripts = readdirSync(assets).filter(name => name.endsWith('.js'));
const renamed = text => scripts.reduce((all, name) => all.replaceAll(name, 'two-' + name), text);
for (const name of scripts) {
  writeFileSync(join(assets, name), renamed(readFileSync(join(assets, name), 'utf8')));
  renameSync(join(assets, name), join(assets, 'two-' + name));
}
const page = join(folder, 'app/index.html');
writeFileSync(page, renamed(readFileSync(page, 'utf8')).replace('</title>', '</title><meta name="two" />'));
await buildWorker(resolve('.'), folder);
