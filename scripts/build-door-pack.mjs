// The door (data-api/) and the data layer behind it, packed into one file for the Mac and iPad app, whose engine is not a
// browser, as scripts/build-teacher-pack.mjs packs the iPhone app's.
//
//   node scripts/build-door-pack.mjs [--out DIR]   writes door-pack.js, print-page.html, report-page.html, report-page.js,
//                                                  preview-page.html, preview-page.js, word-page.js, sound-page.html, sound-page.js,
//                                                  report-canvas.html, report-canvas.js, curriculum.json and the sample class's work into DIR
//   node scripts/build-door-pack.mjs --browser     prints the door alone, for a browser test
import { copyFileSync, cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pack } from './build-teacher-pack.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const DOOR = 'scripts/teacher-pack/door.mjs';
const PREVIEW = 'scripts/teacher-pack/preview-page.mjs';
const CANVAS = 'scripts/teacher-pack/report-canvas.mjs';
const SUPABASE = 'vendor/supabase.min.js';
const WORD_READERS = ['vendor/mammoth/mammoth.browser.min.js', 'vendor/fflate/fflate.min.js'];
const PAGE_STYLES = 'app/base.css';
const BANK = 'curriculum_by_course.json';
const CROSSWALK = 'curriculum_crosswalk.json';
/** The web's typeface and its licence, and what the app calls each (TeacherDesk's Look/Typeface.swift). */
const TYPEFACE = [
  ['assets/fonts/InterVariable-4.1.woff2', 'InterVariable-4.1.woff2'],
  ['assets/fonts/InterVariable-Italic-4.1.woff2', 'InterVariable-Italic-4.1.woff2'],
  ['assets/fonts/OFL.txt', 'Inter-OFL.txt'],
];

/** For the app's engine: the web's supabase-js, for its listener (live.mjs), what stands in for a browser, what the app
 * gives it, the sample class, then the door and the page rules. `measuring` is what its page of report sheets runs,
 * `reading` what its page that reads a Word file runs, `playing` the one that plays a recording, and `sources` every file the app's copy is made from. */
export async function packDoorForMac() {
  const packed = await pack([
    'scripts/teacher-pack/window.mjs',
    'scripts/teacher-pack/files.mjs',
    'scripts/teacher-pack/host.mjs',
    'scripts/teacher-pack/live.mjs',
    'scripts/teacher-pack/mac.mjs',
    DOOR,
    'scripts/teacher-pack/rules.mjs',
    'shared/seed-data.js',
  ]);
  const page = await pack(['scripts/teacher-pack/report-page.mjs']);
  const preview = await pack([PREVIEW]);
  const word = await pack(['scripts/teacher-pack/word-page.mjs']);
  const sound = await pack(['scripts/teacher-pack/sound-page.mjs']);
  const readers = WORD_READERS.map(file => readFileSync(resolve(ROOT, file), 'utf8'));
  const canvas = await pack([CANVAS]);
  // A classic script, which sets the global `supabase` as it does on the page.
  return {
    ...packed,
    text: readFileSync(resolve(ROOT, SUPABASE), 'utf8') + '\n' + packed.text,
    measuring: page.text,
    preview,
    reading: [...readers, word.text].join('\n;\n'),
    playing: sound.text,
    canvas,
    sources: [
      ...new Set([
        ...packed.sources,
        ...page.sources,
        ...preview.sources,
        ...word.sources,
        ...sound.sources,
        ...WORD_READERS,
        ...canvas.sources,
        SUPABASE,
        PAGE_STYLES,
        BANK,
        CROSSWALK,
        ...PREVIEW_STYLES,
        ...TYPEFACE.map(([file]) => file),
      ]),
    ],
  };
}

/** The page Print Grades' sheets are put on (features/grades-print/web/printBox.ts), with the web's own styles inside it.
 * It loads nothing. On screen it shows one sheet, made small; on paper, all of them. */
const printPage = css => `<!doctype html>
<html lang="en-CA">
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'" />
  <title>Print Grades</title>
  <style>
${readFileSync(resolve(ROOT, PAGE_STYLES), 'utf8')}
${css}
@media screen {
  :root { overflow: hidden; }
  body { width: 8.5in; padding: var(--margin); transform: scale(var(--scale)); transform-origin: 0 0; }
  body > :not([data-shown]) { display: none; }
}
/* As wide as the paper inside SheetPaper.swift's margins. WebKit scales the page until this fits: to exact inches. */
@media print {
  body { width: calc(8.5in - 42pt); padding: 0 0.6pt; }
}
  </style>
  <body></body>
</html>
`;

/** The page report sheets are measured on and printed from (features/print-reports/web/paper.ts). It loads and runs nothing
 * of its own: the app runs report-page.js in it, apart from the page. */
export const reportPage = css => `<!doctype html>
<html lang="en-CA">
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'" />
  <title>Reports</title>
  <style>
${readFileSync(resolve(ROOT, 'app/base.css'), 'utf8')}
${css}
/* A rubric's sheet asks for the app's own letters. */
:root { --font-base: -apple-system, system-ui, sans-serif; }
  </style>
  <body></body>
</html>
`;

/** What the desktop app's page has for the preview beside the preview's own styles (teacher/app.html). */
const PREVIEW_STYLES = ['shared/tokens.css', PAGE_STYLES];

/** The page View as Student is drawn on (ios/TeacherDesk/…/Student/StudentPreview.swift). It loads nothing: the app runs
 * preview-page.js in it, and answers what that asks for. A handout that is a web page runs sealed in its own frame. */
const previewPage = css => `<!doctype html>
<html lang="en-CA">
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; frame-src blob: data:" />
  <title>Preview</title>
  <style>
${PREVIEW_STYLES.map(file => readFileSync(resolve(ROOT, file), 'utf8')).join('\n')}
${css}
:root { --font-base: -apple-system, system-ui, sans-serif; }
/* The app's own sheet is what is round it. */
.ps-overlay { background: var(--surface); }
  </style>
  <body></body>
</html>
`;

/** The page a recording plays on, which shows nothing. It loads only the sound the app hands it. */
const SOUND_PAGE = `<!doctype html>
<html lang="en-CA">
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; media-src blob:" />
  <title>Recording</title>
  <body></body>
</html>
`;

/** The page Print Reports' pages are on (ios/TeacherDesk/…/PrintReports/ReportCanvas.swift). It loads nothing: the app
 * runs report-canvas.js in it. */
const canvasPage = css => `<!doctype html>
<html lang="en-CA">
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:" />
  <title>Print Reports</title>
  <style>
${PREVIEW_STYLES.map(file => readFileSync(resolve(ROOT, file), 'utf8')).join('\n')}
${css}
:root { --font-base: -apple-system, system-ui, sans-serif; }
html, body, main { display: flex; flex: 1; width: 100%; height: 100%; margin: 0; overflow: hidden; background: transparent; }
  </style>
  <body></body>
</html>
`;

if (process.argv[1] !== fileURLToPath(import.meta.url)) {
  // Imported for packDoorForMac or reportPage.
} else if (process.argv.includes('--browser')) {
  // The browser has the rest.
  process.stdout.write((await pack([DOOR])).text);
} else {
  const at = process.argv.indexOf('--out');
  const dir = resolve(at > 0 ? process.argv[at + 1] : resolve(ROOT, 'ios/build/door-pack'));
  const { text, css, measuring, preview, reading, playing, canvas } = await packDoorForMac();
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, 'door-pack.js'), text);
  writeFileSync(resolve(dir, 'print-page.html'), printPage(css));
  writeFileSync(resolve(dir, 'report-page.html'), reportPage(css));
  writeFileSync(resolve(dir, 'report-page.js'), measuring);
  writeFileSync(resolve(dir, 'preview-page.html'), previewPage(preview.css));
  writeFileSync(resolve(dir, 'preview-page.js'), preview.text);
  writeFileSync(resolve(dir, 'word-page.js'), reading);
  writeFileSync(resolve(dir, 'sound-page.js'), playing);
  writeFileSync(resolve(dir, 'sound-page.html'), SOUND_PAGE);
  writeFileSync(resolve(dir, 'report-canvas.html'), canvasPage(canvas.css));
  writeFileSync(resolve(dir, 'report-canvas.js'), canvas.text);
  copyFileSync(resolve(ROOT, BANK), resolve(dir, 'curriculum.json'));
  copyFileSync(resolve(ROOT, CROSSWALK), resolve(dir, CROSSWALK));
  for (const [file, name] of TYPEFACE) copyFileSync(resolve(ROOT, file), resolve(dir, name));
  // Demo Mode's work, which the Grader shows.
  for (const name of readdirSync(resolve(ROOT, 'assets')).filter(each => each.startsWith('sample-')))
    cpSync(resolve(ROOT, 'assets', name), resolve(dir, 'assets', name), { recursive: true });
  console.log(`wrote ${dir}/door-pack.js, ${Math.round(text.length / 1024)} KB`);
}
