/**
 * Which changes run the Swift apps' checks (scripts/ios-changes.mjs, .github/workflows/ios.yml). iphone-app is green when
 * a job was not needed, so a file that goes into an app and is not seen here is a change nobody tests (Dec 23 2026).
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { packDoorForMac } from '../scripts/build-door-pack.mjs';
import { pack, packForPhone } from '../scripts/build-teacher-pack.mjs';
import { packedFrom, reached } from '../scripts/ios-changes.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

/* Runs a pack's build as the app's does, and lists each of the repo's files our own scripts opened, beside those the
   build imports: Vite and Node open files too. */
const WATCH = `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module';
  const seen = new Set();
  for (const name of ['readFileSync', 'copyFileSync', 'cpSync']) {
    const real = fs[name];
    fs[name] = (file, ...rest) => {
      if (new Error().stack.split('\\n')[2].includes('/scripts/')) seen.add(String(file));
      return real(file, ...rest);
    };
  }
  syncBuiltinESMExports();
  const write = fs.writeFileSync;
  process.on('exit', () => write(process.env.FV_SEEN, [...seen].join('\\n')));`;
function opened(script) {
  const folder = mkdtempSync(path.join(tmpdir(), 'fv-opened-'));
  try {
    const seen = path.join(folder, 'seen.txt');
    const watch = 'data:text/javascript,' + encodeURIComponent(WATCH);
    execFileSync(process.execPath, ['--import', watch, script, '--out', path.join(folder, 'out')], {
      cwd: ROOT,
      env: { ...process.env, FV_SEEN: seen },
    });
    return readFileSync(seen, 'utf8')
      .split('\n')
      .map(file => path.relative(ROOT, file))
      .filter(file => !/^(\.\.|node_modules)/.test(file));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

describe('a change runs the checks of the apps it reaches', () => {
  let held;
  beforeAll(async () => (held = await packedFrom()), 60000);

  it.each([
    ['features/grades-print/web/SheetPage.tsx', false, true],
    ['features/grades-print/web/SheetPage.module.css', false, true],
    ['features/grades-print/web/printBox.ts', false, true],
    ['features/gradebook/mac/rules.ts', false, true],
    ['ui/labels.ts', false, true],
    ['scripts/door-swift.mjs', false, true],
    ['s/quiz-picture.ts', false, true],
    ['s/bulletins-tabs.ts', false, false],
    ['layer/grades/scale.ts', false, true],
    ['shared/calc.ts', false, false], // the pack has none of it (tests/one-grade-place.test.js)
    ['tests/fixtures/golden-grades.json', false, false], // held on the web (tests/golden-grades.test.js)
    ['docs/api/student-app.json', true, true],
    ['ios/TeacherMac/Info.plist', true, true],
    ['ios/TeacherApp.xcodeproj/project.pbxproj', true, true],
    ['ios/FullVisionKit/Sources/FullVisionKeychain/Keychain.swift', true, true],
    ['ios/FullVisionKit/Sources/FullVisionKit/Bulletins/Tapback.swift', true, true],
    ['ios/TeacherApp/Observe/ObserveView.swift', true, true],
    // What the iPhone app's pack and its tests' server are made of (ios/test-mac.sh).
    ['scripts/new-door.mjs', false, true],
    ['door/marks.ts', false, true],
    ['door/sampleClass.json', false, true],
    ['layer/demo/server.ts', false, true],
    ['layer/app/browser-store.ts', false, true],
    // The Mac app's alone, which nothing builds or tests (docs/decisions/2026-12-29-mac-app-on-ice.md).
    ['features/print-reports/web/readSides.ts', false, false],
    ['scripts/teacher-pack/report-page.mjs', false, false],
    ['features/print-reports/tests/madePaper.ts', false, false],
    ['features/print-reports/tests/sides.json', false, false],
    ['app/base.css', false, false],
    ['vendor/exceljs.min.js', false, false],
    ['s/entry.js', false, false],
    ['docs/testing.md', false, false],
  ])('%s: students %s, teachers %s', (file, students, teacher) => {
    expect(reached(['README.md', file], held)).toEqual({ students, teacher });
  });

  it.each([
    ['scripts/build-teacher-pack.mjs', packForPhone],
    ['scripts/build-door-pack.mjs', packDoorForMac],
  ])('%s names every file it opens', async (script, build) => {
    const { sources } = await build();
    const files = opened(script);
    expect(files).toContain('curriculum_by_course.json');
    expect(files.filter(file => !sources.includes(file) && !file.startsWith('assets/sample-'))).toEqual([]);
  });

  it('counts a file one of its files imports', async () => {
    const { sources } = await pack(['s/bulletins-view.ts']);
    expect(sources).toContain('s/bulletins-tabs.ts');
  });
});
