/**
 * The phone's tab bar is glass, as on the student page
 * (docs/decisions/2026-12-06-teacher-tab-bar-glass.md, which replaces speed
 * P8's solid bars): the page shows through, blurred. Under Reduce
 * Transparency it is solid --surface with no blur. The top bar is solid
 * (docs/decisions/2026-12-06-phone-top-bar-solid.md), and no other part of
 * the phone app blurs what is under it. In dark mode the tab bar's edge is a
 * faint white, not the light mode's bright rim.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(resolve(root, 'teacher-mobile/styles.css'), 'utf-8');
const gradeCss = readFileSync(resolve(root, 'teacher-mobile/grade.css'), 'utf-8');

// The declarations of the first rule whose selector list is exactly `selector`, at or after `from`.
function rule(selector, from = 0) {
  const re = new RegExp('(^|\\n)\\s*' + selector.replace(/[.#]/g, '\\$&') + '\\s*\\{', 'g');
  re.lastIndex = from;
  const m = re.exec(css);
  expect(m, selector + ' is in teacher-mobile/styles.css').not.toBeNull();
  const open = css.indexOf('{', /** @type {RegExpExecArray} */ (m).index + 1);
  return css.slice(open + 1, css.indexOf('}', open));
}
// The rules inside each `@media <query> {` block, as one string.
function mediaBlocks(query) {
  const out = [];
  let at = css.indexOf('@media ' + query + ' {');
  while (at >= 0) {
    let depth = 0;
    let i = css.indexOf('{', at);
    const start = i;
    for (; i < css.length; i++) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}' && --depth === 0) break;
    }
    out.push(css.slice(start + 1, i));
    at = css.indexOf('@media ' + query + ' {', i);
  }
  return out.join('\n');
}

describe('phone bars: glass, solid under Reduce Transparency', () => {
  for (const selector of ['#m-tab-bar']) {
    it(selector + ' lets the page show through, blurred', () => {
      const body = rule(selector);
      expect(body).toMatch(/background:\s*color-mix\(in srgb, var\(--surface\) \d+%, transparent\);/);
      expect(body).toMatch(/-webkit-backdrop-filter:\s*blur\(/);
      expect(body).toMatch(/\bbackdrop-filter:\s*blur\(/);
    });

    it(selector + ' is solid --surface with no blur under Reduce Transparency', () => {
      const block = mediaBlocks('(prefers-reduced-transparency: reduce)');
      const at = block.search(new RegExp(selector.replace(/[.#]/g, '\\$&') + '\\s*\\{'));
      expect(at, selector + ' has a Reduce Transparency rule').toBeGreaterThanOrEqual(0);
      const body = block.slice(block.indexOf('{', at) + 1, block.indexOf('}', at));
      expect(body).toMatch(/background:\s*var\(--surface\);/);
      expect(body).toMatch(/\bbackdrop-filter:\s*none;/);
    });
  }

  it('the top bar is solid --surface: nothing under it shows through', () => {
    const body = rule('.m-nav-bar');
    expect(body).toMatch(/background:\s*var\(--surface\);/);
    expect(body).not.toMatch(/backdrop-filter/);
  });

  it('only the tab bar blurs; the grading screen does not', () => {
    const blurs = [...css.matchAll(/(?<!-webkit-)backdrop-filter:\s*blur\(/g)];
    expect(blurs).toHaveLength(1);
    expect(gradeCss).not.toMatch(/backdrop-filter/);
  });

  it('in dark mode the tab bar edge is a faint white', () => {
    const dark = mediaBlocks('(prefers-color-scheme: dark)');
    const at = dark.search(/(^|\n)\s*#m-tab-bar\s*\{/);
    expect(at).toBeGreaterThanOrEqual(0);
    const body = dark.slice(dark.indexOf('{', at) + 1, dark.indexOf('}', at));
    const alpha = Number((body.match(/border-color:\s*rgba\(255, 255, 255, ([\d.]+)\)/) || [])[1]);
    expect(alpha).toBeGreaterThan(0);
    expect(alpha).toBeLessThanOrEqual(0.2);
  });
});
