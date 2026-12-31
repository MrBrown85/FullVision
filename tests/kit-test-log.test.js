/** What TeacherKit's check makes of its tests' log (tested, in ios/test-kit.sh). A crash can cut a "✔" in half, and Apple's grep
    passes over a line with half a character in it: the crash that earns a second go didn't get one (Dec 23 2026).
    Only a Mac's grep does that, so only on a Mac does this see the fault. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const home = mkdtempSync(path.join(tmpdir(), 'fv-kit-log-'));
afterAll(() => rmSync(home, { recursive: true, force: true }));

const tested = readFileSync('ios/test-kit.sh', 'utf8').match(/^tested\(\) \{\n[^]*?^\}$/m)[0];
const PASSED = '✔ Test run with 3 tests in 1 suite passed after 1.000 seconds.\n';
const CRASHED = "error: Process 'x' exited with unexpected signal code 5\n";
const HALF = Buffer.from('✔').subarray(0, 1);

/** Runs it with a stand-in for `xcrun swift test`, which writes each of `runs` in turn and exits as it says. */
function check(...runs) {
  const at = mkdtempSync(path.join(home, 'run-'));
  mkdirSync(path.join(at, 'ios/build'), { recursive: true });
  runs.forEach(({ log }, i) =>
    writeFileSync(path.join(at, `log-${i + 1}`), Buffer.concat(log.map(l => Buffer.from(l)))),
  );
  const exits = runs.map(({ exit }, i) => `${i + 1}) return ${exit} ;;`).join(' ');
  const script = `set -euo pipefail
    xcrun() { echo run >> runs; local n; n=$(($(wc -l < runs))); cat "log-$n"; case $n in ${exits} esac; }
    ${tested}
    tested TeacherKit`;
  const env = { PATH: process.env.PATH, LANG: 'en_CA.UTF-8' };
  const { status, stdout } = spawnSync('bash', ['-c', script], { cwd: at, env, encoding: 'utf8' });
  return { status, runs: readFileSync(path.join(at, 'runs'), 'utf8').split('\n').length - 1, said: stdout };
}

describe('TeacherKit’s check, reading its tests’ log', () => {
  it('runs the tests once more after the crash, though it cut a character in half', () => {
    const { status, runs, said } = check({ log: [HALF, CRASHED], exit: 1 }, { log: [PASSED], exit: 0 });
    expect(said).toContain('Running them once more');
    expect({ status, runs }).toEqual({ status: 0, runs: 2 });
  });

  it('sees that all the tests ran, though half a character stands before it says so', () => {
    const { status, runs, said } = check({ log: [HALF, PASSED], exit: 0 });
    expect(said).not.toContain('stopped before the end');
    expect({ status, runs }).toEqual({ status: 0, runs: 1 });
  });

  it('gives a Swift fatal error no second go, though it is the same signal', () => {
    const ended = 'Tests/DoorTests.swift:16: Fatal error: Unexpectedly found nil\n';
    const { status, runs, said } = check({ log: [ended, CRASHED], exit: 1 }, { log: [PASSED], exit: 0 });
    expect(said).toContain(ended.trim());
    expect({ status, runs }).toEqual({ status: 1, runs: 1 });
  });

  it('gives a failed test no second go', () => {
    const failed = '✘ Test run with 3 tests in 1 suite failed after 1.000 seconds with 1 issue.\n';
    expect(check({ log: [HALF, failed], exit: 1 }, { log: [PASSED], exit: 0 })).toMatchObject({ status: 1, runs: 1 });
  });
});
