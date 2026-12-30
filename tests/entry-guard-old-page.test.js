/** Tests of the old computer app (teacher/), from tests/entry-guard.test.js. They go with it. */
import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

/* The guard's key listener is on window in the capture phase, added when the screen shows: one an app file had
   added there first would run before it. Two add one, each only while a view of theirs is open (a drag of report
   words, the page view), which cannot be before the app has opened; none adds one as it loads. */
it('no app file adds a key listener on window in the capture phase but the two that do it from an open view', () => {
  const own = /window\.addEventListener\(\s*['"]key(?:down|up|press)['"][^)]*,\s*(?:true|\{[^}]*capture:\s*true)/g;
  const files = ['teacher'].flatMap(dir =>
    readdirSync(new URL('../' + dir + '/', import.meta.url))
      .filter(f => /\.(js|ts)$/.test(f) && !f.endsWith('.d.ts'))
      .map(f => dir + '/' + f),
  );
  const found = files.flatMap(f => {
    const text = readFileSync(new URL('../' + f, import.meta.url), 'utf-8');
    return /^shared\/entry-guard\.(js|ts)$/.test(f)
      ? []
      : [...text.matchAll(own)].map(m => {
          const line = text.slice(text.lastIndexOf('\n', m.index) + 1, m.index);
          // Inside a function: the line is indented (a file's top level is not, nor its IIFE's first level).
          return `${f} ${line.length > 2 ? 'inside a function' : 'as it loads'}`;
        });
  });
  expect(files.length).toBeGreaterThan(300);
  expect(found.sort()).toEqual([
    'teacher/add-work-page-view.ts inside a function',
    'teacher/report-one-words.ts inside a function',
  ]);
});
