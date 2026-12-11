// @ts-check
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
// @ts-ignore: a plain .mjs script
import { deal, timesFromLog } from '../scripts/e2e-shard.mjs';

const times = JSON.parse(readFileSync('scripts/e2e-shard-times.json', 'utf8'));
const locations = [...Object.keys(times), 'e2e/new-spec.spec.js:10', 'e2e/new-spec.spec.js:20'];

describe('the browser test shards', () => {
  it('run every location exactly once, for any count', () => {
    for (const count of [1, 6, 12, 13, 32]) {
      const all = deal(locations, count, times).flat();
      expect(all.length).toBe(locations.length);
      expect(new Set(all).size).toBe(locations.length);
    }
  });

  it('keep the slowest shard close to the average', () => {
    const shards = deal(Object.keys(times), 32, times);
    const loads = shards.map(/** @param {string[]} s */ s => s.reduce((a, l) => a + times[l], 0));
    const avg = loads.reduce((a, b) => a + b, 0) / loads.length;
    expect(Math.max(...loads)).toBeLessThan(avg * 1.15);
  });

  it('is the same every time', () => {
    expect(deal(locations, 32, times)).toEqual(deal([...locations], 32, times));
  });

  it('reads times from a CI log', () => {
    const log = [
      'e2e (1)\tRun Playwright\t2026Z   ✓    1 [chromium] › e2e/a.spec.js:4:3 › x › one (1.5s)',
      'e2e (1)\tRun Playwright\t2026Z   ✓    2 [chromium] › e2e/a.spec.js:4:3 › x › two (500ms)',
    ].join('\n');
    expect(timesFromLog(log)).toEqual({ 'e2e/a.spec.js:4': 2 });
  });
});
