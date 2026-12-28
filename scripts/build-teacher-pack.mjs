// The teacher's data layer and grade math, packed into one file for the iPhone teacher app
// (docs/plans/swift-teacher-app-plan.md, Stage 1; docs/decisions/2026-12-19-teacher-app-web-data-layer.md).
//
// The app runs this file in Apple's JavaScript engine, so shared/calc.ts stays the only place a grade is worked out
// and the phone reads, saves and queues exactly as the web page does. calc.ts asks the data layer for everything it reads
// (getAssessments, getScores and the rest), so the pack holds the phone page's own files from the first up to the
// grade math and the rubric scale, in teacher-mobile/entry.js's order, with Demo Mode's seed. Screens are not in it.
// scripts/teacher-pack/window.mjs stands in for what a browser has and the phone's engine doesn't, host.mjs is what
// the app gives it (the network, the session, the connection, the curriculum bank), and start.mjs starts it as the
// phone page starts.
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

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The app's build (ios/TeacherApp.xcodeproj, Pack the Web's Data Layer) writes it into the app with --out.
export const OUT = 'ios/build/teacher-pack';
const BANK = 'curriculum_by_course.json';
const ORDER = 'teacher-mobile/entry.js';
const LAST = '../shared/rubric-scale.ts';
const ENTRY = '\0teacher-pack-entry';

/** The phone page's own imports, in order, up to the rubric scale, as paths from the repo's root. */
export function packedFiles(root = ROOT) {
  const text = readFileSync(resolve(root, ORDER), 'utf8');
  const all = [...text.matchAll(/^import '([^']+)';$/gm)].map(m => m[1]);
  const end = all.indexOf(LAST);
  if (end < 0) throw new Error('teacher-mobile/entry.js no longer imports ' + LAST + ': say where the pack ends.');
  // The phone page's own files (./) are its screens; the shared and desktop files before them are the data layer.
  return all
    .slice(0, end + 1)
    .filter(p => p.startsWith('../'))
    .map(p => p.slice(3));
}

/** The packed file's text, its fingerprint, and every file the app's copy is made from but the sample class's (assets/sample-*). */
export async function packTeacherPack() {
  const packed = await pack([
    'scripts/teacher-pack/window.mjs',
    'scripts/teacher-pack/files.mjs',
    'scripts/teacher-pack/host.mjs',
    ...packedFiles(),
    // The phone page's own words for work, scores and observations, called by the Students tab (Stage 3).
    'teacher-mobile/grade-audio-model.ts',
    'teacher-mobile/grade-audio-player.ts',
    'teacher-mobile/grade-audio-moments.ts',
    'teacher-mobile/grade-photos.ts',
    'teacher-mobile/student-detail.ts',
    'shared/obs-card.ts',
    'shared/obs-follow-ups.ts',
    // What a student told their teacher in a questionnaire, for the Students profile (Stage 3).
    'shared/questionnaire-templates.ts',
    'shared/questionnaires.ts',
    'shared/student-voice.ts',
    // The words for work a student sent, on a Students card (Stage 3).
    'shared/writing-work.ts',
    'shared/kept-file.ts',
    // A competency's Now and Next Step wording on the Profile (Stage 3); the bank's two files come with it.
    'shared/rubric-draft.ts',
    'shared/competency-wording.ts',
    'scripts/teacher-pack/students.mjs',
    'ios/TeacherApp/Grade/Pack/grade.mjs',
    // Observe and Sweep's lists and order (Stage 4): the screens are Swift, these only work things out.
    'shared/obs-capture.ts',
    'teacher-mobile/sweep.ts',
    'teacher-mobile/bulletins-model.ts',
    'teacher-mobile/bulletins-pin-done.ts',
    's/bulletins-view.ts',
    // Add Work (Stage 6): how a scan is split, named and staged.
    'shared/name-match.ts',
    'shared/add-work-files.ts',
    'shared/data-scan-labels.ts',
    'shared/scan-label-look.js',
    'shared/scan-label-read.ts',
    'teacher/add-work-stage.ts',
    'teacher/add-work-split-model.ts',
    'teacher/add-work-split-stickers.ts',
    'teacher/add-work-class.ts',
    'teacher-mobile/split-scan-model.ts',
    'scripts/teacher-pack/add-work.mjs',
    'shared/seed-data.js',
    // The door and the page rules, which the Mac and iPad ask too (docs/data-api.md): the phone's screens are crossing to
    // them, and what is above and only the phone's goes as they do.
    'scripts/teacher-pack/door.mjs',
    'scripts/teacher-pack/rules.mjs',
    'scripts/teacher-pack/new-assessment.mjs',
    'scripts/teacher-pack/start.mjs',
  ]);
  const mark = `\nglobalThis.FullVisionTeacher.fingerprint = '${packed.fingerprint}';\n`;
  return { ...packed, text: packed.text + mark, sources: [...packed.sources, ORDER, BANK] };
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
  const { text, fingerprint, sources } = await packTeacherPack();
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
