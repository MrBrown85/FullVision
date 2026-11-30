/**
 * No bounce for anything (Colin, Nov 30 2026: "no bounce for anything. It should feel like a real pro enterprise
 * app. Solid and tested."; docs/design.md, Motion). Every easing curve in the app's stylesheets, scripts and pages
 * keeps its y values within 0 to 1, no linear() easing passes 1, and no keyframes overshoot: an in-between step
 * never scales past both its ends. A loop that never settles (the splash page's background drift) is motion of
 * its own, not an arrival, and is left out. The loading screen's logo no longer hops (Nov 30).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOTS = ['teacher', 'teacher-mobile', 's', 'shared'];
const PAGES = ['index.html', 'login.html'];

function files() {
  const out = [...PAGES];
  const walk = dir => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(css|js|html)$/.test(name)) out.push(p);
    }
  };
  ROOTS.forEach(walk);
  return out;
}

const read = f => readFileSync(f, 'utf-8');

// The scale a step of keyframes sets, or null.
function scaleOf(body) {
  const m = body.match(/scale\s*:\s*([\d.]+)|scale\(\s*([\d.]+)/);
  return m ? Number(m[1] || m[2]) : null;
}

describe('no bounce', () => {
  it('every cubic-bezier keeps its y values between 0 and 1', () => {
    const bad = [];
    for (const f of files()) {
      for (const m of read(f).matchAll(/cubic-bezier\(\s*([^)]+)\)/g)) {
        const v = m[1].split(',').map(Number);
        if (v.length === 4 && (v[1] < 0 || v[1] > 1 || v[3] < 0 || v[3] > 1)) bad.push(f + ': ' + m[0]);
      }
    }
    expect(bad).toEqual([]);
  });

  it('no linear() easing passes 1', () => {
    const bad = [];
    for (const f of files()) {
      for (const m of read(f).matchAll(/\blinear\(([^)]*)\)/g)) {
        const points = m[1].split(',').map(p => Number(p.trim().split(/\s+/)[0]));
        if (points.some(p => p > 1 || p < 0)) bad.push(f + ': ' + m[0]);
      }
    }
    expect(bad).toEqual([]);
  });

  it('no keyframes overshoot their ends', () => {
    const bad = [];
    for (const f of files()) {
      const text = read(f);
      const loops = new Set([...text.matchAll(/animation:\s*([\w-]+)[^;]*\binfinite\b/g)].map(m => m[1]));
      for (const k of text.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)) {
        if (loops.has(k[1])) continue;
        const steps = [...k[2].matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(s => ({ at: s[1].trim(), body: s[2] }));
        const end = s => /^(from|to|0%|100%)$/.test(s.at);
        const ends = steps.filter(end).map(s => scaleOf(s.body) ?? 1);
        const hi = Math.max(1, ...ends);
        const lo = Math.min(1, ...ends);
        steps
          .filter(s => !end(s))
          .forEach(s => {
            const v = scaleOf(s.body);
            if (v != null && (v > hi + 1e-6 || v < lo - 1e-6)) bad.push(f + ': @keyframes ' + k[1] + ' ' + s.at);
          });
      }
    }
    expect(bad).toEqual([]);
  });

  it("the loading screen's loop doesn't hop or grow past full size", () => {
    const css = read('shared/loading-screen.css');
    expect(css).not.toMatch(/translateY\(\s*-/);
    const scales = [...css.matchAll(/scale[XY]?\(\s*([\d.]+)/g)].map(m => Number(m[1]));
    expect(scales.length).toBeGreaterThan(0);
    expect(Math.max(...scales)).toBeLessThanOrEqual(1);
  });
});
