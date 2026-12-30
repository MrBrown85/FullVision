/** Tests of the old computer app (teacher/), from tests/time-zone.test.js. They go with it. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('..', import.meta.url).pathname;

function files(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'fixtures' ? [] : files(p);
    return /\.(js|mjs)$/.test(name) ? [p] : [];
  });
}

describe('tests run in BC time', () => {
  /* The app too (Nov 24 2026: the class backup was named, and a student added after 5 p.m. was enrolled,
     with tomorrow's date). A fallback after courseToday or getTodayStr, for a page without them, is allowed. */
  it('the app takes no "today" from the UTC date', () => {
    const utcToday = /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/;
    const found = ['teacher']
      .flatMap(d => files(join(ROOT, d)))
      .flatMap(p =>
        readFileSync(p, 'utf8')
          .split('\n')
          .map((line, i, lines) => ({
            line,
            near: lines.slice(Math.max(0, i - 2), i + 1).join('\n'),
            at: relative(ROOT, p) + ':' + (i + 1),
          }))
          // The names may sit on a line above when a long line is wrapped.
          .filter(
            ({ line, near }) =>
              utcToday.test(line) && !/^\s*(\*|\/\/)/.test(line) && !/courseToday|getTodayStr/.test(near),
          )
          .map(({ at }) => at),
      );
    expect(found, "use courseToday(cid), the class's day in BC time").toEqual([]);
  });
});
