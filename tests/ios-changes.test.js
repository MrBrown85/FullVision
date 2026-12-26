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
import { pack, packTeacherPack } from '../scripts/build-teacher-pack.mjs';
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
    ['features/grades-print/web/SheetPage.tsx', false, true, true],
    ['features/grades-print/web/SheetPage.module.css', false, true, true],
    ['features/grades-print/web/printBox.ts', false, true, true],
    ['features/print-reports/web/readSides.ts', false, true, true],
    ['scripts/teacher-pack/report-page.mjs', false, true, true],
    ['features/print-reports/tests/madePaper.ts', false, true, true],
    ['features/print-reports/tests/sides.json', false, true, true],
    ['app/base.css', false, true, true],
    ['features/gradebook/mac/rules.ts', false, true, true],
    ['ui/labels.ts', false, true, true],
    ['scripts/door-swift.mjs', false, true, true],
    ['vendor/exceljs.min.js', false, true, true],
    ['s/bulletins-tabs.ts', false, true, true],
    ['shared/calc.ts', false, true, true],
    ['tests/fixtures/golden-grades.json', false, true, true],
    ['docs/api/student-app.json', true, true, true],
    ['ios/TeacherMac/Info.plist', true, true, true],
    ['ios/TeacherApp.xcodeproj/project.pbxproj', true, true, true],
    ['ios/FullVisionKit/Sources/FullVisionKeychain/Keychain.swift', true, true, true],
    ['ios/FullVisionKit/Sources/FullVisionKit/Bulletins/Tapback.swift', true, true, false],
    ['ios/TeacherApp/Observe/ObserveView.swift', true, true, false],
    ['s/entry.js', false, false, false],
    ['docs/testing.md', false, false, false],
  ])('%s: students %s, teachers %s, Mac %s', (file, students, teacher, mac) => {
    expect(reached(['README.md', file], held)).toEqual({ students, teacher, mac });
  });

  it.each([
    ['scripts/build-teacher-pack.mjs', packTeacherPack],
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
