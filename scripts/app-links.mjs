/* Writes /.well-known/apple-app-site-association into a build: the file iOS reads to open a scanned student card in
   FullVision for Students instead of Safari (ios/StudentApp/Model/Session+Scanned.swift).

     FV_APPLE_TEAM=<team id> node scripts/app-links.mjs dist

   Only a card's address is claimed, /s/# and eight characters. A questionnaire's slip is shorter and has no screen in
   the app, so it stays on the web page.
   The file names the Apple team id, which is never committed: Netlify has it as FV_APPLE_TEAM. Without it no file is
   written, and a scanned card opens the web page as before. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] || 'dist';
const team = process.env.FV_APPLE_TEAM || '';

if (!/^[A-Z0-9]{10}$/.test(team)) {
  console.warn('app-links: FV_APPLE_TEAM is not set, so scanned cards open the web page.');
} else {
  const card = { '#': '????????', comment: "A student card's code" };
  const links = {
    applinks: {
      details: [
        { appIDs: [`${team}.ca.fullvision.student`], components: ['/s', '/s/'].map(at => ({ '/': at, ...card })) },
      ],
    },
  };
  mkdirSync(join(out, '.well-known'), { recursive: true });
  writeFileSync(join(out, '.well-known/apple-app-site-association'), JSON.stringify(links, null, 2) + '\n');
}
