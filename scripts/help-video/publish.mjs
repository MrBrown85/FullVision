#!/usr/bin/env node
/**
 * Sends the Help videos to their own repository, so this one holds no video.
 *
 *   node scripts/help-video/publish.mjs <folder>     the checkout of MrBrown85/fullvision-help-video
 *
 * build.mjs and trailer.mjs leave each .mp4 in help/video/, where git ignores it. This copies each one into the folder
 * under a name that carries its contents' hash (make-a-quiz.3f2a1c9d.mp4), so that site can tell browsers to keep a
 * video for a year: a new recording is a new name. An older copy of the same video is taken out of the folder. Then it
 * writes
 *   - help/video/videos.json here: where the videos are on that site and what each is called there, which the Help pages, the
 *     Help panel and tests/help-build.test.js read;
 *   - _redirects in the folder: a video's plain name goes on to its copy, for an address someone still has.
 * A video the folder holds and help/video/ does not (made on another computer) is kept.
 * Commit and push in the folder; then commit videos.json and the posters here.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const VIDEOS = resolve(HERE, '..', '..', 'help', 'video');
const LIST = join(VIDEOS, 'videos.json');
const folder = process.argv[2] && resolve(process.argv[2]);
if (!folder || !existsSync(join(folder, '.git'))) {
  console.error('Name the checkout of the videos’ repository: node scripts/help-video/publish.mjs <folder>');
  process.exit(1);
}

/** make-a-quiz.3f2a1c9d.mp4 is a copy of make-a-quiz.mp4. */
const HASHED = /^(.+)\.[0-9a-f]{8}\.mp4$/;
const plainOf = name => name.replace(HASHED, '$1.mp4');
const hashOf = file => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);

// The videos are in the folder's v/, the part of that site a browser may keep for a year.
const HOLD = join(folder, 'v');
mkdirSync(HOLD, { recursive: true });
const { site } = JSON.parse(readFileSync(LIST, 'utf-8'));
const made = readdirSync(VIDEOS).filter(name => name.endsWith('.mp4'));
for (const name of made) {
  const copy = name.replace(/\.mp4$/, `.${hashOf(join(VIDEOS, name))}.mp4`);
  for (const old of readdirSync(HOLD).filter(each => HASHED.test(each) && plainOf(each) === name && each !== copy))
    rmSync(join(HOLD, old));
  if (!existsSync(join(HOLD, copy))) copyFileSync(join(VIDEOS, name), join(HOLD, copy));
}

const held = readdirSync(HOLD)
  .filter(name => HASHED.test(name))
  .sort();
const files = Object.fromEntries(held.map(copy => [plainOf(copy), copy]));
writeFileSync(LIST, JSON.stringify({ site, files }, null, 2) + '\n');
writeFileSync(join(folder, '_redirects'), held.map(copy => `/${plainOf(copy)} /v/${copy} 302\n`).join(''));
console.log(
  `${made.length} here; the folder holds ${held.length}. Commit and push there, then commit videos.json here.`,
);
