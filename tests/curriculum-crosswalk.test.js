/** curriculum_crosswalk.json, which Re-link reads to pair an older class with what the Ministry has now. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const CROSSWALK = JSON.parse(readFileSync(new URL('../curriculum_crosswalk.json', import.meta.url), 'utf-8'));

describe('the crosswalk file', () => {
  it('gives each new competency to one old competency per course', () => {
    var twice = [];
    Object.keys(CROSSWALK.pairs).forEach(k => {
      var seen = {};
      CROSSWALK.pairs[k].forEach(r =>
        r.to.forEach(id => {
          if (seen[id]) twice.push(k + ' ' + id);
          seen[id] = true;
        }),
      );
    });
    expect(twice).toEqual([]);
  });
});
