/**
 * New screen code builds its HTML with html`…` (shared/html.js, docs/screens.md): scripts/html-template-guard.mjs.
 * The files that built HTML by hand when the rule began are listed in tests/html-template-baseline.json, which
 * only shrinks.
 */
import { describe, expect, it } from 'vitest';
import { appFiles, check, handBuilt, readBaseline } from '../scripts/html-template-guard.mjs';

describe('what counts as HTML built by hand', () => {
  it('esc() by any of its names, and innerHTML, outerHTML or insertAdjacentHTML given anything but fixed text', () => {
    const src = [
      "el.innerHTML = '<p>' + esc(name) + '</p>';", // 1: both
      'el.outerHTML = view;', // 2
      "el.insertAdjacentHTML('beforeend', row(s));", // 3
      'var t = MC.esc(x);', // 4
      'var u = _esc(x);', // 5
    ].join('\n');
    expect(handBuilt(src)).toEqual([
      '1: esc()',
      '1: innerHTML =',
      '2: outerHTML =',
      '3: insertAdjacentHTML',
      '4: esc()',
      '5: _esc()',
    ]);
  });

  it('html`…` with setHtml, and fixed text in innerHTML, follow the rule', () => {
    const src = [
      "import { html, setHtml } from '../shared/html.js';",
      'export function draw(el, s) {',
      '  el.innerHTML = "";',
      '  el.innerHTML = `<p class="empty"></p>`;',
      "  el.insertAdjacentHTML('beforeend', '<hr>');",
      '  setHtml(el, html`<p>${s.name}</p>`);',
      '}',
    ].join('\n');
    expect(handBuilt(src)).toEqual([]);
  });
});

describe('the app', () => {
  const listed = readBaseline();

  it('every file that builds HTML by hand is one listed when the rule began; the list only shrinks', () => {
    const { fresh, stale } = check();
    // A file here builds a screen's HTML by hand: use html`…` and setHtml(el, view) (docs/screens.md).
    expect(fresh).toEqual([]);
    // A file here no longer builds HTML by hand, or is gone: run node scripts/html-template-guard.mjs --update.
    expect(stale).toEqual([]);
  });

  it('the list is sorted, has no repeats and names only app files', () => {
    expect([...listed].sort()).toEqual(listed);
    expect(new Set(listed).size).toBe(listed.length);
    const app = new Set(appFiles());
    expect(listed.filter(f => !app.has(f))).toEqual([]);
  });

  it('the pilot, the Groups Asking dialog, has moved over', () => {
    expect(listed).not.toContain('teacher/team-asking.js');
  });
});
