import { describe, it, expect } from 'vitest';
// @ts-ignore: a plain script, no types
import { failures, table, redact } from '../scripts/live-report.mjs';

// The two live workflows tell GitHub what failed through this script; it reads Playwright's JSON report.
const report = {
  suites: [
    {
      title: 'site.spec.js',
      specs: [{ title: '1 policy', file: 'site.spec.js', line: 4, tests: [{ status: 'expected', results: [] }] }],
      suites: [
        {
          title: 'one visit',
          specs: [
            {
              title: '3 a mark saves',
              file: 'site.spec.js',
              line: 9,
              tests: [
                {
                  status: 'unexpected',
                  results: [{ error: { message: '\u001b[31mthe | score\u001b[39m\nsecond line' } }],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

describe('live-report', () => {
  it('lists only the failing tests, with the first error line', () => {
    expect(failures(report)).toEqual([
      { where: 'site.spec.js:9', title: 'one visit › 3 a mark saves', error: 'the \\| score' },
    ]);
  });

  it('says so when the run failed outside the tests', () => {
    expect(table([])).toContain('failed outside the tests');
    expect(table(failures(report))).toContain('| `site.spec.js:9` |');
  });

  it('hides the secrets of the run, and only values of 6 or more characters', () => {
    const env = { SUPABASE_KEY: 'sb_publishable_abc123', TEST_USER_EMAIL: 'fv@example.com', TEST_USER_PASSWORD: 'abc' };
    expect(redact('key sb_publishable_abc123 and fv@example.com twice: fv@example.com, abc', env)).toBe(
      'key *** and *** twice: ***, abc',
    );
  });
});
