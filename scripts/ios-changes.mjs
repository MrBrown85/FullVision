// Which apps a change can reach, for .github/workflows/ios.yml. The teachers' iPhone app is packed from the web's
// own files, so what counts is what its pack holds, asked of the pack itself: a file that goes into it is never missed. The
// Mac app's pack isn't asked: nothing builds or tests that app (docs/decisions/2026-12-29-mac-app-on-ice.md).
//
//   git diff --name-only … | node scripts/ios-changes.mjs     prints students= and teacher=, each true|false
import { fileURLToPath } from 'node:url';
import { packForPhone } from './build-teacher-pack.mjs';
import { madeSwift } from './door-swift.mjs';

/* The apps themselves, what the students' app links to, and the sample class every app carries. */
const APPS = /^(ios\/|docs\/api\/|assets\/sample-|\.github\/workflows\/ios\.yml$|scripts\/ios-changes\.mjs$)/;
/* What makes the pack (Vite reads tsconfig.json), and what the app's tests read (EngineTests.swift). */
const TEACHER = new Set([
  'scripts/build-teacher-pack.mjs',
  'scripts/layer-in-app.mjs',
  'scripts/door-swift.mjs',
  'package-lock.json',
  'tsconfig.json',
  'tests/fixtures/golden-grades.json',
]);

/** Every file of the web's that the teachers' iPhone app is packed from, or its Swift made from. */
export async function packedFrom() {
  const { sources } = await packForPhone();
  return new Set([...sources, ...madeSwift().from]);
}

export function reached(changed, held) {
  const students = changed.some(file => APPS.test(file));
  const packed = changed.some(file => TEACHER.has(file) || held.has(file));
  return { students, teacher: students || packed };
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
  const { students, teacher } = reached((await piped()).split('\n'), await packedFrom());
  console.log(`students=${students}\nteacher=${teacher}`);
}
