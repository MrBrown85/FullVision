// The door (data-api/) and the data layer behind it, packed into one file for the Mac and iPad app, whose engine is not a
// browser, as scripts/build-teacher-pack.mjs packs the iPhone app's.
//
//   node scripts/build-door-pack.mjs [--out DIR]   writes door-pack.js and curriculum.json into DIR
//   node scripts/build-door-pack.mjs --browser     prints the door alone, for a browser test
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack } from './build-teacher-pack.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const DOOR = 'scripts/teacher-pack/door.mjs';

/** For the app's engine: what stands in for a browser, what the app gives it, the sample class, then the door. */
export const packDoorForMac = () =>
  pack([
    'scripts/teacher-pack/window.mjs',
    'scripts/teacher-pack/files.mjs',
    'scripts/teacher-pack/host.mjs',
    'scripts/teacher-pack/mac.mjs',
    DOOR,
    'shared/seed-data.js',
  ]);

if (process.argv[1] !== fileURLToPath(import.meta.url)) {
  // Imported for packDoorForMac.
} else if (process.argv.includes('--browser')) {
  // The browser has the rest.
  process.stdout.write((await pack([DOOR])).text);
} else {
  const at = process.argv.indexOf('--out');
  const dir = resolve(at > 0 ? process.argv[at + 1] : resolve(ROOT, 'ios/build/door-pack'));
  const { text } = await packDoorForMac();
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'door-pack.js'), text);
  copyFileSync(resolve(ROOT, 'curriculum_by_course.json'), resolve(dir, 'curriculum.json'));
  console.log(`wrote ${dir}/door-pack.js, ${Math.round(text.length / 1024)} KB`);
}
