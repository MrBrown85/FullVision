// @ts-check
/* writing-html.ts — a student's writing drawn as HTML (Write Your Work, W2).
 *
 * toHTML(doc) is the only way a document becomes markup: every text and
 * address is escaped, and only the allowed elements come out (p, h1, h2,
 * ul, ol, li, table, tr, td, strong, em, u, and a span for a link). A link
 * shows as text, never as something to follow (Colin's decision 2): its
 * address rides on data-wm-link so the editor can keep it. Lists nest by
 * level, so the browser numbers and indents them as a word processor does.
 * writing-paste.ts reads this markup back into the same document.
 */
export const WritingHtml = (function () {
  'use strict';

  const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const TAGS: Record<string, string> = { b: 'strong', i: 'em', u: 'u' };

  function esc(s: string) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ESC[c];
    });
  }

  /** One run: its text inside its marks, the link outermost.*/
  function run(r: import('../types/strict/L0-04').WritingRun) {
    let html = esc(r.x);
    (['u', 'i', 'b'] as const).forEach(function (k) {
      if (r[k]) html = '<' + TAGS[k] + '>' + html + '</' + TAGS[k] + '>';
    });
    // Highlight, superscript, subscript (writing-marks-rule.ts; nothing with the flag writingMarks off).
    if (window.WritingMarkRule) html = window.WritingMarkRule.wrap(r, html);
    if (r.a) html = '<span class="wm-link" data-wm-link="' + esc(r.a) + '">' + html + '</span>';
    return html;
  }

  /** A line's runs; an empty line keeps its height with a <br>.*/
  function line(runs: import('../types/strict/L0-04').WritingRun[] | undefined) {
    return runs && runs.length ? runs.map(run).join('') : '<br>';
  }

  /**
   * A list whose items carry levels, as nested lists.
   **/
  function list(tag: string, items: import('../types/strict/L0-04').WritingItem[]) {
    let html = '<' + tag + '>';
    let depth = 0;
    items.forEach(function (it, n) {
      const lvl = it.lvl || 0;
      if (n > 0 && lvl > depth) {
        // A deeper item opens a list inside the item before (left open for it).
        for (; depth < lvl; depth++) html += '<' + tag + '>';
      } else {
        if (n > 0) html += '</li>';
        for (; depth > lvl; depth--) html += '</' + tag + '></li>';
      }
      html += '<li>' + line(it.c);
    });
    if (items.length) html += '</li>';
    for (; depth > 0; depth--) html += '</' + tag + '></li>';
    return html + '</' + tag + '>';
  }

  function table(rows: { c: import('../types/strict/L0-04').WritingRun[] }[][]) {
    const body = rows
      .map(function (row) {
        return (
          '<tr>' +
          row
            .map(function (cell) {
              return '<td>' + line(cell.c) + '</td>';
            })
            .join('') +
          '</tr>'
        );
      })
      .join('');
    return '<table><tbody>' + body + '</tbody></table>';
  }

  /** The document as markup, every word escaped.*/
  function toHTML(doc: import('../types/strict/L0-04').WritingDoc | null | undefined) {
    return ((doc && doc.blocks) || [])
      .map(function (b: import('../types/strict/L0-04').WritingBlock) {
        if (b.t === 'ul' || b.t === 'ol') return list(b.t, b.items || []);
        if (b.t === 'table') return table(b.rows || []);
        const tag = b.t === 'h1' || b.t === 'h2' ? b.t : 'p';
        return '<' + tag + '>' + line(b.c) + '</' + tag + '>';
      })
      .join('');
  }

  return { toHTML: toHTML, esc: esc };
})();

window.WritingHtml = WritingHtml; // bridge until the classic files that read it import it
