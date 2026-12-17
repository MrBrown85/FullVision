/**
 * The spacing scale (docs/design.md, "Spacing comes from one scale"): in a
 * stylesheet moved onto it, every padding, margin and gap is 0, a hairline of
 * 1-2 px, or a multiple of 4 px (the --space-N steps). A stylesheet joins
 * ON_SCALE when its screen is moved, one per pull request, so a later edit
 * cannot drift it back to 6, 10 or 14 px.
 */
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
  'teacher-mobile/group-rows.css',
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
  it('defines --space-1 to --space-12 as 4 px steps', () => {
    const tokens = readFileSync('shared/tokens.css', 'utf-8');
    for (const n of [1, 2, 3, 4, 5, 6, 8, 10, 12]) expect(tokens).toContain(`--space-${n}: ${n * 4}px;`);
  });

  for (const file of ON_SCALE)
    it(`${file} has no padding, margin or gap off the scale`, () => {
      expect(offScale(file)).toEqual([]);
    });
});
