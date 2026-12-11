/**
 * scripts/audit-innerhtml.mjs and shared/html.js's html`…` (docs/screens.md): HTML built with html`…` is safe without
 * a baseline entry, and raw(), its one way round the escaping, is checked like any innerHTML.
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { auditTexts } from '../scripts/audit-innerhtml.mjs';

const FILE = path.resolve('teacher/fixture-screen.js');

function sites(src) {
  return auditTexts(new Map([[FILE, src]])).allSites.map(s => ({ sink: s.sink, kind: s.classification }));
}

describe('the innerHTML audit and html`…`', () => {
  it('passes html`…` put in a page, directly or from a helper that returns it', () => {
    const src = `
      function rowView(s) { return html\`<li>\${s.name}</li>\`; }
      function listView(list) { return html\`<ul>\${list.map(rowView)}</ul>\`; }
      function draw(el, list) {
        el.innerHTML = html\`<p>\${list[0].name}</p>\`;
        el.innerHTML = listView(list);
        el.insertAdjacentHTML('beforeend', rowView(list[1]));
      }`;
    expect(sites(src)).toEqual([
      { sink: 'innerHTML', kind: 'HTML_TEMPLATE' },
      { sink: 'innerHTML', kind: 'HTML_TEMPLATE' },
      { sink: 'insertAdjacentHTML', kind: 'HTML_TEMPLATE' },
    ]);
  });

  it('checks what goes into raw(): fixed markup and escaped text pass, a name does not', () => {
    const src = `
      var ICON = raw('<svg aria-hidden="true"></svg>');
      function view(s) {
        return html\`<b>\${raw('<i>' + esc(s.name) + '</i>')}\${raw(s.name)}\${ICON}</b>\`;
      }`;
    expect(sites(src)).toEqual([
      { sink: 'raw', kind: 'LITERAL' },
      { sink: 'raw', kind: 'ESC_WRAPPED' },
      { sink: 'raw', kind: 'UNKNOWN' },
    ]);
  });

  it('a template with another tag is not html`…`', () => {
    expect(sites('function f(el, s) { el.innerHTML = css`${s}`; }')).toEqual([{ sink: 'innerHTML', kind: 'UNKNOWN' }]);
  });
});
