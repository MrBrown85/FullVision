// The teacher's data layer and grade math, packed into one file for the iPhone teacher app
// (docs/plans/swift-teacher-app-plan.md, Stage 1; docs/decisions/2026-12-19-teacher-app-web-data-layer.md).
//
// The app runs this file in Apple's JavaScript engine, so grades are worked out, read, saved and queued exactly as on the
// web. It holds the door (data-api/) and the page rules (features/*/model) with all they ask for, and Demo Mode's class.
// Screens are not in it. scripts/teacher-pack/window.mjs stands in for what a browser has and the phone's engine doesn't,
// host.mjs is what the app gives it (the network, the session, the connection, the curriculum bank), and start.mjs is what
// the app asks of it beside the door.
//
// Built, never committed, like scripts/build-student-math.mjs's: pull requests that touch calc.ts would all collide on
// it. ios/test.sh builds it before the app.
//
//   node scripts/build-teacher-pack.mjs [--out DIR]     writes teacher-pack.js and the curriculum bank
//                                                       (curriculum.json, from curriculum_by_course.json) into DIR
//   node scripts/build-teacher-pack.mjs --fingerprint   prints the fingerprint only
//
// The fingerprint is a hash of every source file the pack holds: two copies with the same one work grades out the
// same way.
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, cpSync, readdirSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { layerInApp, newDoor } from './new-door.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The app's build (ios/TeacherApp.xcodeproj, Pack the Web's Data Layer) writes it into the app with --out.
export const OUT = 'ios/build/teacher-pack';
const BANK = 'curriculum_by_course.json';
const ENTRY = '\0teacher-pack-entry';

/** The packed file's text, its fingerprint, and every file the app's copy is made from but the sample class's (assets/sample-*). */
export async function packTeacherPack() {
  const packed = await pack([
    'scripts/teacher-pack/window.mjs',
    'scripts/teacher-pack/files.mjs',
    'scripts/teacher-pack/waiting.mjs',
    'scripts/teacher-pack/host.mjs',
    // The door and the page rules, which the web, the Mac and the iPad ask too (docs/data-api.md), and all they ask for.
    'scripts/teacher-pack/door.mjs',
    'scripts/teacher-pack/rules.mjs',
    'scripts/teacher-pack/new-assessment.mjs',
    'scripts/teacher-pack/start.mjs',
    'shared/seed-data.js',
  ]);
  const mark = `\nglobalThis.FullVisionTeacher.fingerprint = '${packed.fingerprint}';\n`;
  return { ...packed, text: packed.text + mark, sources: [...packed.sources, BANK] };
}

/** The pack as the app has it, on the new data layer. The Mac app's is on today's (build-door-pack.mjs), and so is
 * `packTeacherPack`, for the tests that hold one layer to the other. */
export async function packForPhone() {
  const asked = process.env.FV_LAYER;
  process.env.FV_LAYER = 'new';
  try {
    return await packTeacherPack();
  } finally {
    if (asked === undefined) delete process.env.FV_LAYER;
    else process.env.FV_LAYER = asked;
  }
}

/** `files`, run in that order, as one file's text, with the styles they use, the fingerprint and the source files behind it. */
export async function pack(files) {
  let sources = [];
  const out = await build({
    root: ROOT,
    configFile: false,
    logLevel: 'error',
    publicDir: false,
    plugins: [
      newDoor,
      layerInApp,
      {
        name: 'teacher-pack',
        resolveId: id => (id === ENTRY ? ENTRY : null),
        load: id => (id === ENTRY ? files.map(f => `import ${JSON.stringify(resolve(ROOT, f))};`).join('\n') : null),
        buildEnd() {
          // A style sheet taken as text is asked for as `reports.css?inline`.
          const files = [...this.getModuleIds()].map(id => id.replace(/\?.*$/, ''));
          sources = [...new Set(files)].filter(id => id.startsWith(ROOT + '/')).sort();
        },
      },
    ],
    build: {
      write: false,
      minify: false,
      target: 'es2023',
      // Styles come out beside the script, for the app to use where it draws a page.
      cssCodeSplit: false,
      // One file: the phone's engine loads no modules.
      rollupOptions: { input: ENTRY, output: { format: 'iife', codeSplitting: false } },
    },
  });
  const [{ code }, ...others] = [out].flat()[0].output;
  const css = others.map(({ fileName, source }) => (fileName.endsWith('.css') ? source : '')).join('');
  const hash = createHash('sha256');
  for (const id of sources) hash.update(relative(ROOT, id) + '\0' + readFileSync(id, 'utf8') + '\0');
  const fingerprint = hash.digest('hex').slice(0, 16);
  const text = '// Built by scripts/build-teacher-pack.mjs. Never edited, never committed.\n' + code;
  return { text, css, fingerprint, sources: sources.map(id => relative(ROOT, id)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { text, fingerprint, sources } = await packForPhone();
  if (process.argv.includes('--fingerprint')) {
    console.log(fingerprint);
  } else {
    const at = process.argv.indexOf('--out');
    const dir = resolve(at > 0 ? process.argv[at + 1] : resolve(ROOT, OUT));
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, 'teacher-pack.js'), text);
    copyFileSync(resolve(ROOT, BANK), resolve(dir, 'curriculum.json'));
    // The sample class's pictures, recordings and files, which the web page reads from the site.
    for (const name of readdirSync(resolve(ROOT, 'assets')).filter(n => n.startsWith('sample-'))) {
      cpSync(resolve(ROOT, 'assets', name), resolve(dir, 'assets', name), { recursive: true });
    }
    console.log(
      `wrote ${dir}/teacher-pack.js, ${Math.round(text.length / 1024)} KB, ${fingerprint}, ${sources.length} files`,
    );
  }
}
