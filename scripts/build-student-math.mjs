// The grade math for the student-submit edge function, packed into one file
// (docs/plans/student-results-on-server-design.md).
//
// The student page's own files work out a student's results. This packs them
// for the server, so layer/grades/ stays the only place a grade is worked out. The
// file is built, never committed: pull requests that touch layer/grades/ would all
// collide on it. `npm run check:edge` builds it, and so must a deploy
// (docs/migrations.md, "Edge functions").
//
//   node scripts/build-student-math.mjs                 writes the file
//   node scripts/build-student-math.mjs --fingerprint   prints the fingerprint only
//
// The fingerprint is a hash of every source file the pack holds, so two
// copies with the same one work grades out the same way.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = 'supabase/functions/_shared/student-math.gen.js';

/** The packed file's text and its fingerprint. */
export async function packStudentMath() {
  let sources = [];
  const out = await build({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    plugins: [
      {
        name: 'student-math',
        buildEnd() {
          sources = [...this.getModuleIds()].filter(id => id.startsWith(ROOT + '/')).sort();
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      target: 'es2023',
      lib: { entry: resolve(ROOT, 'scripts/student-math/entry.mjs'), formats: ['es'], fileName: 'student-math' },
    },
  });
  const code = [out].flat()[0].output[0].code;
  const hash = createHash('sha256');
  for (const id of sources) hash.update(relative(ROOT, id) + '\0' + readFileSync(id, 'utf8') + '\0');
  const fingerprint = hash.digest('hex').slice(0, 16);
  const text =
    '// Built by scripts/build-student-math.mjs. Never edited, never committed.\n' +
    '// deno-lint-ignore-file\n' +
    code +
    `\nexport const FINGERPRINT = '${fingerprint}';\n`;
  return { text, fingerprint, sources: sources.map(id => relative(ROOT, id)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { text, fingerprint, sources } = await packStudentMath();
  if (process.argv.includes('--fingerprint')) {
    console.log(fingerprint);
  } else {
    writeFileSync(resolve(ROOT, OUT), text);
    console.log(`wrote ${OUT}, ${Math.round(text.length / 1024)} KB, math ${fingerprint}, from ${sources.join(', ')}`);
  }
}
