/** Tests of the old computer app (teacher/), from tests/lint-ratchet.test.js. They go with it. */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pageGlobals } from '../scripts/lint-globals.mjs';

const ROOT = join(new URL('.', import.meta.url).pathname, '..');
const SCRIPT = join(ROOT, 'scripts/lint-ratchet.mjs');

function ratchet(args, input) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ROOT, input, encoding: 'utf8' });
}

function withLine(file, line) {
  return readFileSync(join(ROOT, file), 'utf8') + '\n' + line + '\n';
}

describe('lint ratchet, with the desktop page', () => {
  it('fails when a covered file uses a name only the desktop page defines', () => {
    // Router is teacher/router.ts, which the phone does not load.
    const r = ratchet(
      ['--stdin-filename', 'shared/data-assessments.ts'],
      withLine('shared/data-assessments.ts', 'Router.getCurrentPage();'),
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("'Router' is not on every page that loads this file");
    expect(r.stdout).toContain('the phone does not load it');
  }, 60000);

  it('reads the scripts the desktop loads on demand from the code', () => {
    const { desktop } = pageGlobals(ROOT).pages;
    expect(desktop.runtime).toEqual(
      expect.arrayContaining(['shared/seed-data.js', 'curriculum_data.js', 'shared/report-sheets.ts']),
    );
    for (const f of desktop.runtime) expect(desktop.scripts).not.toContain(f);
    expect(desktop.tagGlobals).not.toHaveProperty('DEFAULT_COURSES');
  });
});
