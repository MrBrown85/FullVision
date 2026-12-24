/** How scripts/proof.mjs reads a run and judges the tests a fix is for. On Dec 23 2026 two tests of five failed on the
    broken code, and the script called that a proof. */
import { describe, expect, it } from 'vitest';
import { judge, readBuilds, readReport } from '../scripts/proof.mjs';

const test = (name, how = 'passed') => ({ name, how });

describe('the tests a fix is for', () => {
  const green = [test('grades > a Draft never counts'), test('grades > nor a blank'), test('old one')];

  it('are proved when each failed without it and passes with it', () => {
    const red = [
      test('grades > a Draft never counts', 'failed'),
      test('grades > nor a blank', 'failed'),
      test('old one'),
    ];
    expect(judge(['a Draft never counts', 'grades nor a blank'], red, green).code).toBe(0);
  });

  it('are not when one of them passed on the broken code', () => {
    const red = [test('grades > a Draft never counts', 'failed'), test('grades > nor a blank'), test('old one')];
    const { code, lines } = judge(['a Draft never counts', 'nor a blank'], red, green);
    expect(code).toBe(1);
    expect(lines[1]).toContain('PASSED without the fix: grades > nor a blank');
    expect(judge(['grades'], red, green).code).toBe(1); // one name for two tests: both must fail
  });

  it('are not when one still fails with the fix', () => {
    const both = [test('a', 'failed')];
    expect(judge(['a'], both, both).code).toBe(1);
  });

  it('are not answered when a name matches nothing that ran', () => {
    const red = [test('grades > a Draft never counts', 'failed'), test('skipped one', 'skipped')];
    expect(judge(['a Draft', 'misspelt'], red, green).code).toBe(2);
    expect(judge(['skipped one'], red, [...green, test('skipped one')]).code).toBe(2);
    expect(judge(['a Draft'], red, []).code).toBe(2);
    expect(judge(['a Draft'], [], green).code).toBe(2); // the file did not load without the fix
  });
});

describe('a run’s report', () => {
  const HOME = '/home/runner/work/r/r/';

  it('of Vitest gives each test its name, and the line of its own file it failed at', () => {
    const report = {
      testResults: [
        {
          name: HOME + 'tests/a.test.js',
          message: '',
          assertionResults: [
            { ancestorTitles: ['grades'], title: 'adds', status: 'passed', failureMessages: [] },
            { ancestorTitles: [], title: 'later', status: 'pending', failureMessages: [] },
            {
              ancestorTitles: ['grades'],
              title: 'rounds',
              status: 'failed',
              failureMessages: [
                `Error: 1 is not 2\n    at check (${HOME}tests/helper.js:5:1)\n    at ${HOME}tests/a.test.js:62:27`,
              ],
            },
          ],
        },
        { name: HOME + 'tests/b.test.js', message: 'Cannot find module', assertionResults: [] },
      ],
    };
    expect(readReport(report)).toEqual({
      tests: [
        { name: 'grades > adds', how: 'passed', at: undefined, why: '' },
        { name: 'later', how: 'skipped', at: undefined, why: '' },
        { name: 'grades > rounds', how: 'failed', at: 'tests/a.test.js:62', why: 'Error: 1 is not 2' },
      ],
      broken: ['tests/b.test.js: Cannot find module'],
    });
  });

  it('of Playwright does the same, through its groups', () => {
    const spec = (title, status, error) => ({ title, tests: [{ status, results: [{ error }] }] });
    const location = { file: HOME + 'e2e/a.spec.js', line: 45 };
    const report = {
      errors: [],
      suites: [
        {
          title: 'a.spec.js',
          file: 'a.spec.js',
          specs: [spec('opens', 'expected')],
          suites: [
            {
              title: 'offline',
              file: 'a.spec.js',
              specs: [spec('says so', 'unexpected', { message: '\u001b[31mError: no\u001b[39m\nmore', location })],
            },
          ],
        },
      ],
    };
    expect(readReport(report).tests).toEqual([
      { name: 'opens', how: 'passed', at: undefined, why: '' },
      { name: 'offline > says so', how: 'failed', at: 'e2e/a.spec.js:45', why: 'Error: no' },
    ]);
  });
});

describe('a Swift build’s answer', () => {
  const builds = { app: 'mac', code: '0', errors: '' };
  const broken = {
    app: 'teachers',
    code: '1',
    errors: "/Users/runner/work/r/r/ios/TeacherApp/Work.swift:4:7: error: cannot find 'x' in scope\n",
  };

  it('is 0 when every app asked for builds', () => {
    expect(readBuilds(['mac'], [builds], [])).toEqual({ code: 0, lines: ['mac builds with its tests'] });
  });

  it('is 1 with the error and its line when one does not, whatever the others did', () => {
    const { code, lines } = readBuilds(
      ['mac', 'teachers', 'students'],
      [builds, broken],
      ['students stopped at: npm ci'],
    );
    expect(code).toBe(1);
    expect(lines).toContain("  ios/TeacherApp/Work.swift:4:7: error: cannot find 'x' in scope");
  });

  it('is 2 when an app gave no answer', () => {
    expect(readBuilds(['mac', 'teachers'], [builds], ['teachers stopped at: Fetch the packages']).code).toBe(2);
    expect(readBuilds(['mac'], [], []).code).toBe(2);
  });
});
