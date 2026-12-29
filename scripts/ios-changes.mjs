// Which apps a change can reach, for .github/workflows/ios.yml. The teacher apps are packed from the web's own files, so
// what counts is what the packs hold, asked of the packs themselves: a file that goes into one is never missed.
//
//   git diff --name-only … | node scripts/ios-changes.mjs     prints students=, teacher= and mac=, each true|false
import { fileURLToPath } from 'node:url';
import { packDoorForMac } from './build-door-pack.mjs';
import { packForPhone } from './build-teacher-pack.mjs';
import { madeSwift } from './door-swift.mjs';

/* The apps themselves, what the students' app links to, and the sample class every app carries. */
const APPS = /^(ios\/|docs\/api\/|assets\/sample-|\.github\/workflows\/ios\.yml$|scripts\/ios-changes\.mjs$)/;
/* What is in an iPhone app alone: the Mac app is not built from it, so its tests say nothing about it (Colin, Dec 25
   2026). Of FullVisionKit the Mac has only FullVisionKeychain. A folder not named here runs the Mac's tests too. */
const PHONE =
  /^ios\/(StudentApp|StudentAppTests|StudentAPI|FullVisionShare|FullVisionWidgets|Shared|Live|TeacherApp|TeacherAppTests|TeacherAppUITests|TeacherShare|StudentApp\.xcodeproj|FullVisionKit\/Sources\/FullVisionKit)\//;
/* What makes the packs (Vite reads tsconfig.json), and what the apps' tests read (ios/test-mac.sh, EngineTests.swift). */
const TEACHER = new Set([
  'scripts/build-teacher-pack.mjs',
  'scripts/build-door-pack.mjs',
  'scripts/door-swift.mjs',
  'package-lock.json',
  'tsconfig.json',
  'tests/eval-fixture.js',
  'tests/fixtures/golden-grades.json',
  'features/print-reports/tests/madePaper.ts',
  'features/print-reports/tests/sides.json',
]);

/** Every file of the web's that a teacher app is packed from, or its Swift made from. */
export async function packedFrom() {
  // One after the other: they are on different data layers.
  const packs = [await packForPhone(), await packDoorForMac()];
  return new Set([...packs.flatMap(({ sources }) => sources), ...madeSwift().from]);
}

export function reached(changed, held) {
  const students = changed.some(file => APPS.test(file));
  const packed = changed.some(file => TEACHER.has(file) || held.has(file));
  const mac = packed || changed.some(file => APPS.test(file) && !PHONE.test(file));
  return { students, teacher: students || packed, mac };
}

/** Everything piped in. A plain read of a pipe with nothing in it yet fails (EAGAIN): a release's long list of changed
 * files did that on Dec 24 2026, where a pull request's short one never had. */
async function piped() {
  process.stdin.setEncoding('utf8');
  let text = '';
  for await (const part of process.stdin) text += part;
  return text;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { students, teacher, mac } = reached((await piped()).split('\n'), await packedFrom());
  console.log(`students=${students}\nteacher=${teacher}\nmac=${mac}`);
}
