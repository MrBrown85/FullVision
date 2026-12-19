// The teacher's data layer and grade math, packed into one file for the iPhone teacher app
// (docs/plans/swift-teacher-app-plan.md, Stage 1: the grade-math bridge).
//
// The app runs this file in Apple's JavaScript engine, so shared/calc.ts stays the only place a grade is worked out
// and the phone reads a class exactly as the web page does. calc.ts asks the data layer for everything it reads
// (getAssessments, getScores and the rest), so the pack holds the phone page's own files from the first up to the
// grade math and the rubric scale, in teacher-mobile/entry.js's order, with Demo Mode's seed and the app's few calls
// (scripts/teacher-math/api.mjs). Screens are not in it. scripts/teacher-math/window.mjs stands in for what a browser
// has and the phone's engine doesn't.
//
// Built, never committed, like scripts/build-student-math.mjs's: pull requests that touch calc.ts would all collide on
// it. ios/test.sh builds it before the app.
//
//   node scripts/build-teacher-math.mjs                 writes the file
//   node scripts/build-teacher-math.mjs --fingerprint   prints the fingerprint only
//
// The fingerprint is a hash of every source file the pack holds: two copies with the same one work grades out the
// same way.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = 'ios/TeacherApp/Math/teacher-math.gen.js';
const LAST = '../shared/rubric-scale.ts';
const ENTRY = '\0teacher-math-entry';

/** The phone page's own imports, in order, up to the rubric scale, as paths from the repo's root. */
export function packedFiles(root = ROOT) {
  const text = readFileSync(resolve(root, 'teacher-mobile/entry.js'), 'utf8');
  const all = [...text.matchAll(/^import '([^']+)';$/gm)].map(m => m[1]);
  const end = all.indexOf(LAST);
  if (end < 0) throw new Error('teacher-mobile/entry.js no longer imports ' + LAST + ': say where the pack ends.');
  // The phone page's own files (./) are its screens; the shared and desktop files before them are the data layer.
  return all
    .slice(0, end + 1)
    .filter(p => p.startsWith('../'))
    .map(p => p.slice(3));
}

/** The packed file's text and its fingerprint. */
export async function packTeacherMath() {
  const files = [
    'scripts/teacher-math/window.mjs',
    ...packedFiles(),
    'shared/seed-data.js',
    'scripts/teacher-math/api.mjs',
  ];
  let sources = [];
  const out = await build({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    plugins: [
      {
        name: 'teacher-math',
        resolveId: id => (id === ENTRY ? ENTRY : null),
        load: id => (id === ENTRY ? files.map(f => `import ${JSON.stringify(resolve(ROOT, f))};`).join('\n') : null),
        buildEnd() {
          sources = [...this.getModuleIds()].filter(id => id.startsWith(ROOT + '/')).sort();
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      target: 'es2023',
      // One file: the phone's engine loads no modules.
      rollupOptions: { input: ENTRY, output: { format: 'iife', codeSplitting: false } },
    },
  });
  const code = [out].flat()[0].output[0].code;
  const hash = createHash('sha256');
  for (const id of sources) hash.update(relative(ROOT, id) + '\0' + readFileSync(id, 'utf8') + '\0');
  const fingerprint = hash.digest('hex').slice(0, 16);
  const text =
    '// Built by scripts/build-teacher-math.mjs. Never edited, never committed.\n' +
    code +
    `\nglobalThis.FullVisionTeacher.FINGERPRINT = '${fingerprint}';\n`;
  return { text, fingerprint, sources: sources.map(id => relative(ROOT, id)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { text, fingerprint, sources } = await packTeacherMath();
  if (process.argv.includes('--fingerprint')) {
    console.log(fingerprint);
  } else {
    mkdirSync(dirname(resolve(ROOT, OUT)), { recursive: true });
    writeFileSync(resolve(ROOT, OUT), text);
    console.log(`wrote ${OUT}, ${Math.round(text.length / 1024)} KB, math ${fingerprint}, ${sources.length} files`);
  }
}
