/**
 * Write Your Work, W2: the writing model (shared/writing-model.js, writing-rule.js, writing-html.js,
 * writing-paste-lines.js, writing-paste.js).
 *
 * The fixtures in tests/fixtures/writing-rule.json are the database's rule (public._writing_plain,
 * public._writing_comment_list) written down: every one was checked against PostgreSQL 17 with the
 * migration applied (55 of 55, Nov 30 2026), and the browser must give the same answers. Pastes are
 * HTML in the shapes Google Docs, Word and a web page put on the clipboard, parsed with linkedom.
 */
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { DOMParser } from 'linkedom';

for (const f of ['writing-model', 'writing-rule', 'writing-html', 'writing-paste-lines', 'writing-paste']) {
  runInThisContext(appSource(new URL(`../shared/${f}.js`, import.meta.url)), {
    filename: `shared/${f}.js`,
  });
}
const M = window.WritingModel;
const Rule = window.WritingRule;
const Html = window.WritingHtml;
const Paste = window.WritingPaste;
const FIX = JSON.parse(readFileSync(new URL('./fixtures/writing-rule.json', import.meta.url), 'utf-8'));
const parser = new DOMParser();

const para = (...runs) => ({ t: 'p', c: runs.map(r => (typeof r === 'string' ? { x: r } : r)) });
const doc = (...blocks) => ({ v: 1, blocks });
const paste = html => Paste.fromHTML(html, parser);
/* What the editor's own markup reads back as (no trimming: the editor keeps its empty lines). */
const reread = d =>
  Paste.fromDOM(parser.parseFromString(`<html><body>${Html.toHTML(d)}</body></html>`, 'text/html').body);

describe('the rule, as the database answers it', () => {
  it.each(FIX.good.map(g => [g.name, g]))('%s is accepted, with the same plain text', (_n, g) => {
    expect(Rule.validate(g.doc)).toBeNull();
    expect(M.plainText(g.doc)).toBe(g.plain);
    if (g.chars !== undefined) expect(M.charCount(g.doc)).toBe(g.chars);
  });

  it.each(FIX.bad.map(b => [b.name, b.doc]))('%s is refused', (_n, d) => {
    expect(Rule.validate(d)).toEqual(expect.any(String));
  });

  it('the size limits: 5,001 blocks, 101 rows, 21 cells and 1,001 items are refused', () => {
    expect(Rule.validate({ v: 1, blocks: Array(5001).fill(para()) })).toMatch(/5000/);
    expect(Rule.validate(doc({ t: 'table', rows: Array(101).fill([{ c: [] }]) }))).toMatch(/100 rows/);
    expect(Rule.validate(doc({ t: 'table', rows: [Array(21).fill({ c: [] })] }))).toMatch(/20 cells/);
    expect(Rule.validate(doc({ t: 'ul', items: Array(1001).fill({ c: [] }) }))).toMatch(/1000 items/);
  });

  it('the largest writing, 5,000 blocks of 11 characters, is accepted at 59,999 characters', () => {
    const big = { v: 1, blocks: Array.from({ length: 5000 }, () => para({ x: 'w'.repeat(11), b: true })) };
    expect(Rule.validate(big)).toBeNull();
    expect(M.charCount(big)).toBe(59999);
  });

  it.each(FIX.comments.good.map(g => [g.name, g]))('comments: %s', (_n, g) => {
    expect(Rule.checkComments(g.list, FIX.comments.chars)).toEqual({ list: g.stored });
  });

  it.each(Object.entries(FIX.comments.bad))('comments: %s is refused', (_n, list) => {
    expect(Rule.checkComments(list, FIX.comments.chars).error).toEqual(expect.any(String));
  });

  it('comments: 301 are refused', () => {
    const list = Array.from({ length: 301 }, (_, i) => ({ id: String(i), start: 0, end: 1, text: 'x' }));
    expect(Rule.checkComments(list, 20).error).toMatch(/300/);
  });
});

describe('normalize makes any document fit the rule', () => {
  it.each(FIX.good.map(g => [g.name, g.doc]))('%s: still accepted, same plain text', (_n, d) => {
    const n = Rule.normalize(d);
    expect(Rule.validate(n)).toBeNull();
    expect(M.plainText(n)).toBe(M.plainText(d));
  });

  it.each(FIX.bad.filter(b => b.doc && typeof b.doc === 'object').map(b => [b.name, b.doc]))(
    '%s: becomes a document the rule accepts',
    (_n, d) => {
      expect(Rule.validate(Rule.normalize(d))).toBeNull();
    },
  );

  it('joins runs with the same marks, drops empty ones, keeps a bad link as text', () => {
    const n = Rule.normalize(doc(para('a', { x: '' }, 'b', { x: 'c', b: true }, { x: 'd', a: 'javascript:alert(1)' })));
    expect(n.blocks[0].c).toEqual([{ x: 'ab' }, { x: 'c', b: true }, { x: 'd' }]);
  });

  it('turns tabs and line breaks into spaces and takes out control characters and lone surrogates', () => {
    const n = Rule.normalize(doc(para('a\tb\nc\u0007d\u0085e\ud800f')));
    expect(n.blocks[0].c[0].x).toBe('a b cde' + String.fromCharCode(0xfffd) + 'f');
  });

  it('keeps list levels to one step deeper than the item before, 0 to 3', () => {
    const n = Rule.normalize(
      doc({
        t: 'ul',
        items: [
          { c: [], lvl: 2 },
          { c: [], lvl: 3 },
          { c: [], lvl: 9 },
        ],
      }),
    );
    expect(n.blocks[0].items.map(i => i.lvl || 0)).toEqual([0, 1, 2]);
  });

  it('makes rows as long as the longest, joins cells past 20 into the 20th, splits tables past 100 rows', () => {
    const wide = Array.from({ length: 22 }, (_, i) => ({ c: [{ x: String(i) }] }));
    const n = Rule.normalize(doc({ t: 'table', rows: [wide, [{ c: [] }]] }));
    expect(n.blocks[0].rows.map(r => r.length)).toEqual([20, 20]);
    expect(n.blocks[0].rows[0][19].c[0].x).toBe('19 20 21');
    const long = Rule.normalize(doc({ t: 'table', rows: Array(150).fill([{ c: [] }]) }));
    expect(long.blocks.map(b => b.rows.length)).toEqual([100, 50]);
  });

  it('splits a list past 1,000 items, and joins a line past 2,000 runs', () => {
    const items = Rule.normalize(doc({ t: 'ol', items: Array(1500).fill({ c: [{ x: 'i' }] }) }));
    expect(items.blocks.map(b => b.items.length)).toEqual([1000, 500]);
    const runs = Array.from({ length: 2500 }, (_, i) => ({ x: 'r', b: i % 2 === 0 || undefined }));
    const line = Rule.normalize(doc({ t: 'p', c: runs })).blocks[0].c;
    expect(line.length).toBe(2000);
    expect(Rule.validate(doc({ t: 'p', c: line }))).toBeNull();
    expect(M.plainText(doc({ t: 'p', c: line }))).toBe('r'.repeat(2500));
  });
});

describe('characters count as the database counts them', () => {
  it('an emoji is one character; offsets convert both ways', () => {
    const s = 'a\u{1F600}b\u{1F44D}c';
    expect(M.cpLength(s)).toBe(5);
    expect(M.toCodePoints(s, 3)).toBe(2);
    expect(M.toUtf16(s, 2)).toBe(3);
    for (let cp = 0; cp <= 5; cp++) expect(M.toCodePoints(s, M.toUtf16(s, cp))).toBe(cp);
  });

  it("spans place each run in the plain text, counting a line's break and a cell's tab", () => {
    const d = doc(para('ab', { x: '\u{1F600}', b: true }), {
      t: 'table',
      rows: [[{ c: [{ x: 'x' }] }, { c: [{ x: 'yz' }] }]],
    });
    expect(M.plainText(d)).toBe('ab\u{1F600}\nx\tyz');
    expect(M.spans(d).map(s => [s.line, s.cell, s.start, s.end])).toEqual([
      [0, 0, 0, 2],
      [0, 0, 2, 3],
      [1, 0, 4, 5],
      [1, 1, 6, 8],
    ]);
  });
});

describe('toHTML draws only the allowed markup', () => {
  it('escapes every word and address; a link is a span, never a link', () => {
    const html = Html.toHTML(
      doc(para({ x: '<script>alert("x")</script>' }, { x: 'see', a: 'https://a.ca/?q="><img>' })),
    );
    expect(html).not.toMatch(/<script|<img|<a /);
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<span class="wm-link" data-wm-link="https://a.ca/?q=&quot;&gt;&lt;img&gt;">see</span>');
  });

  it('nests lists by level and keeps an empty line', () => {
    const html = Html.toHTML(
      doc({ t: 'ol', items: [{ c: [{ x: 'a' }] }, { c: [{ x: 'b' }], lvl: 1 }, { c: [{ x: 'c' }] }] }, para()),
    );
    expect(html).toBe('<ol><li>a<ol><li>b</li></ol></li><li>c</li></ol><p><br></p>');
  });

  it.each(FIX.good.map(g => [g.name, g.doc]))('%s reads back from its markup unchanged', (_n, d) => {
    expect(reread(d)).toEqual(Rule.normalize(d));
  });
});

describe('a paste keeps only what decision 2 allows', () => {
  it('Google Docs: the outer normal-weight <b> is not bold; spans carry the marks; aria-level is the level', () => {
    const got = paste(
      '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1a2b"><h1 dir="ltr"><span style="font-size:20pt;font-family:Arial;color:#000000">Cell Microscope Lab</span></h1>' +
        '<p dir="ltr"><span style="font-weight:700;color:#000000">Purpose:</span><span style="font-weight:400"> compare a plant cell and an animal cell.</span></p>' +
        '<ul><li dir="ltr" aria-level="1"><p dir="ltr"><span>The onion cells look like bricks.</span></p></li><li aria-level="2"><p><span style="font-style:italic">Each has a nucleus.</span></p></li></ul>' +
        '<br><div dir="ltr"><table><tbody><tr><td><p><span>Onion skin</span></p></td><td><p><span style="text-decoration:underline;">400x</span></p></td></tr></tbody></table></div></b>',
    );
    expect(got).toEqual(
      doc(
        { t: 'h1', c: [{ x: 'Cell Microscope Lab' }] },
        para({ x: 'Purpose:', b: true }, ' compare a plant cell and an animal cell.'),
        {
          t: 'ul',
          items: [
            { c: [{ x: 'The onion cells look like bricks.' }] },
            { c: [{ x: 'Each has a nucleus.', i: true }], lvl: 1 },
          ],
        },
        para(),
        { t: 'table', rows: [[{ c: [{ x: 'Onion skin' }] }, { c: [{ x: '400x', u: true }] }]] },
      ),
    );
  });

  it('Word: MsoTitle is a heading; mso-list paragraphs are lists (bullet or number from the marker); colours and sizes go', () => {
    const got = paste(
      '<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><style>p.MsoNormal{margin:0}</style></head><body lang="EN-CA"><!--StartFragment-->' +
        '<p class="MsoTitle">Cell Lab<o:p></o:p></p><p class="MsoNormal"><b>Purpose:</b> compare cells.<o:p></o:p></p>' +
        '<p class="MsoListParagraphCxSpFirst" style="text-indent:-.25in;mso-list:l0 level1 lfo1"><span style="font-family:Symbol"><span style="mso-list:Ignore">·<span style="font:7.0pt \'Times New Roman\'">&nbsp;&nbsp;</span></span></span>Onion cells<o:p></o:p></p>' +
        '<p class="MsoListParagraphCxSpLast" style="mso-list:l0 level2 lfo1"><span style="mso-list:Ignore">o<span>&nbsp;</span></span>bricks<o:p></o:p></p>' +
        '<p class="MsoListParagraph" style="mso-list:l1 level1 lfo2"><span style="mso-list:Ignore">1.<span>&nbsp;</span></span>first</p>' +
        '<table class="MsoTableGrid" border="1"><tr><td><p class="MsoNormal">Onion<o:p></o:p></p></td><td><p class="MsoNormal"><i>400x</i></p></td></tr></table>' +
        '<p class="MsoNormal"><span style="color:red;font-size:20pt">Red and big</span> <u>under</u></p><!--EndFragment--></body></html>',
    );
    expect(got).toEqual(
      doc(
        { t: 'h1', c: [{ x: 'Cell Lab' }] },
        para({ x: 'Purpose:', b: true }, ' compare cells.'),
        { t: 'ul', items: [{ c: [{ x: 'Onion cells' }] }, { c: [{ x: 'bricks' }], lvl: 1 }] },
        { t: 'ol', items: [{ c: [{ x: 'first' }] }] },
        { t: 'table', rows: [[{ c: [{ x: 'Onion' }] }, { c: [{ x: '400x', i: true }] }]] },
        para('Red and big ', { x: 'under', u: true }),
      ),
    );
  });

  it('a web page: scripts, pictures and styles go; a link keeps its address as text; small headings are the smaller heading', () => {
    const got = paste(
      '<div><h2 style="color:blue">News</h2><p>Read <a href="https://www.cbc.ca/news/x">this story</a> and <a href="javascript:alert(1)">that</a>.' +
        '<img src="x" onerror="alert(1)"><script>alert(1)</script></p><style>p{color:red}</style><h4>Small</h4><blockquote>A quote</blockquote>' +
        '<p style="display:none">hidden</p><svg><text>drawn</text></svg></div>',
    );
    expect(got).toEqual(
      doc(
        { t: 'h2', c: [{ x: 'News' }] },
        para('Read ', { x: 'this story', a: 'https://www.cbc.ca/news/x' }, ' and that.'),
        { t: 'h2', c: [{ x: 'Small' }] },
        para('A quote'),
      ),
    );
    expect(Rule.validate(got)).toBeNull();
  });

  it('spaces fold as a browser folds them; <br> makes a new line; a cell is one line', () => {
    const got = paste('<p>  one\n   two  <br>three<br></p><table><tr><td><p>a</p><p>b<br>c</p></td></tr></table>');
    expect(got).toEqual(doc(para('one two'), para('three'), { t: 'table', rows: [[{ c: [{ x: 'a b c' }] }]] }));
  });

  it('<pre> keeps its lines', () => {
    expect(paste('<pre>line one\n  line two</pre>')).toEqual(doc(para('line one'), para('  line two')));
  });

  it('a plain-text paste is one paragraph a line, tabs as spaces', () => {
    expect(Paste.fromText('one\r\ntwo\tthree\n\nfour')).toEqual(
      doc(para('one'), para('two three'), para(), para('four')),
    );
  });

  it('empty lines at the ends of a paste are dropped', () => {
    expect(paste('<p><br></p><p>word</p><p><br></p>')).toEqual(doc(para('word')));
  });
});
