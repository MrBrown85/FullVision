/** Tests of the old computer app (teacher/), from tests/spacing-scale.test.js. They go with it. */
import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';

const ON_SCALE = [
  'teacher/gradebook.css',
  'teacher/assignments.css',
  'teacher/assign-list-work.css',
  'teacher/grader.css',
  'teacher/grader-audio.css',
  'teacher/grader-audio-group.css',
  'teacher/assign-calendar.css',
  'teacher/assign-calendar-edit.css',
  'teacher/assign-calendar-menus.css',
  'teacher/assign-group-lines.css',
  'teacher/assign-views.css',
  'teacher/recently-deleted.css',
];

// Positioning geometry, not spacing: the column resize handle's line is
// drawn from its centre.
const GEOMETRY = ['.gb-header-resize-handle::after'];

const SPACING = /^\s*(?:padding|margin|gap|row-gap|column-gap)(?:-[a-z-]+)?\s*:\s*([^;{}]+);/;

function offScale(file) {
  const css = readFileSync(file, 'utf-8').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  const bad = [];
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rule[1].trim().split(/\s+/).join(' ');
    if (GEOMETRY.includes(selector)) continue;
    const line = css.slice(0, rule.index).split('\n').length;
    for (const decl of rule[2].split('\n')) {
      const m = decl.match(SPACING);
      if (!m) continue;
      for (const [, v] of m[1].matchAll(/(-?\d+(?:\.\d+)?)px/g)) {
        const px = Math.abs(Number(v));
        if (px > 2 && px % 4 !== 0) bad.push(`${file}:${line} ${selector} ${decl.trim()}`);
      }
    }
  }
  return bad;
}

describe('the spacing scale', () => {
  for (const file of ON_SCALE)
    it(`${file} has no padding, margin or gap off the scale`, () => {
      expect(offScale(file)).toEqual([]);
    });
});
