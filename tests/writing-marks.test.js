/**
 * Writing marks (W1 of docs/plans/audio-submissions-plan.md): highlight, superscript and subscript in the
 * writing's rule (shared/writing-marks-rule.js and its hooks in writing-rule.js, writing-html.js and the paste
 * cleaner), the editor's change to a selection (s/writing-marks-edit.js markRange), Word's highlights and
 * superscripts, and Word equations as one line of text (shared/word-equations.js).
 *
 * Behind the build flag writingMarks: every check is made with it off (the rule is live's, nothing new is kept
 * or drawn) and on.
 */
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DOMParser } from 'linkedom';

for (const f of [
  'shared/writing-model.js',
  'shared/writing-marks-rule.js',
  'shared/writing-rule.js',
  'shared/writing-html.js',
  'shared/writing-paste-lines.js',
  'shared/writing-paste.js',
  's/writing-edit.js',
  's/writing-marks-edit.js',
  'shared/word-equations.js',
  'shared/word-writing.js',
  'vendor/fflate/fflate.min.js',
  'vendor/mammoth/mammoth.browser.min.js',
]) {
  runInThisContext(appSource(new URL(`../${f}`, import.meta.url)), { filename: f });
}
const M = window.WritingModel;
const MR = window.WritingMarkRule;
const Rule = window.WritingRule;
const Html = window.WritingHtml;
const Paste = window.WritingPaste;
const Edit = window.WritingMarkEdit;
const Eq = window.WordEquations;
const parser = new DOMParser();
const opts = { mammoth: window.mammoth, fflate: window.fflate, parser };

let flag = false;
const realFlags = window.BuildFlags;
beforeEach(() => {
  flag = false;
  window.BuildFlags = { on: name => name === 'writingMarks' && flag };
});
afterEach(() => {
  window.BuildFlags = realFlags;
});

const p = (...runs) => ({ v: 1, blocks: [{ t: 'p', c: runs.map(r => (typeof r === 'string' ? { x: r } : r)) }] });
const paste = html => Paste.fromHTML(html, parser);
const reread = d =>
  Paste.fromDOM(parser.parseFromString(`<html><body>${Html.toHTML(d)}</body></html>`, 'text/html').body);

describe('with the flag off, the rule is the live database’s', () => {
  it('refuses h, sup and sub, and normalize drops them', () => {
    expect(Rule.validate(p({ x: 'a', h: 'y' }))).toMatch(/run must be/);
    expect(Rule.validate(p({ x: 'a', sup: true }))).toMatch(/run must be/);
    expect(Rule.validate(p({ x: 'a', sub: true }))).toMatch(/run must be/);
    expect(Rule.normalize(p({ x: 'a', h: 'y', sup: true }, { x: 'b', sub: true }))).toEqual(p('ab'));
  });

  it('a paste keeps none of them, and nothing new is drawn', () => {
    expect(
      paste('<p><mark>m</mark>x<sup>2</sup>H<sub>2</sub><span style="background-color:#ff0">y</span></p>'),
    ).toEqual(p('mx2H2y'));
    expect(Html.toHTML(p({ x: 'a', h: 'y', sup: true }))).toBe('<p>a</p>');
  });
});

describe('with the flag on', () => {
  beforeEach(() => {
    flag = true;
  });

  it('accepts the four colours, superscript and subscript; refuses anything else', () => {
    for (const h of ['y', 'g', 'b', 'p']) expect(Rule.validate(p({ x: 'a', h }))).toBeNull();
    expect(Rule.validate(p({ x: 'a', sup: true, b: true, a: 'https://x.ca' }))).toBeNull();
    expect(Rule.validate(p({ x: 'a', sub: true, h: 'p' }))).toBeNull();
    expect(Rule.validate(p({ x: 'a', h: 'r' }))).toMatch(/highlight/);
    expect(Rule.validate(p({ x: 'a', h: true }))).toMatch(/highlight/);
    expect(Rule.validate(p({ x: 'a', sup: false }))).toMatch(/true/);
    expect(Rule.validate(p({ x: 'a', sup: true, sub: true }))).toMatch(/both/);
    expect(Rule.validate(p({ x: 'a', s: true }))).toMatch(/run must be/);
  });

  it('normalize keeps them, joins runs that match, and keeps superscript over subscript', () => {
    expect(Rule.normalize(p({ x: 'a', h: 'y' }, { x: 'b', h: 'y' }, { x: 'c', h: 'g' }))).toEqual(
      p({ x: 'ab', h: 'y' }, { x: 'c', h: 'g' }),
    );
    expect(Rule.normalize(p({ x: 'x', sup: true, sub: true }, { x: 'q', h: 'z' }))).toEqual(
      p({ x: 'x', sup: true }, 'q'),
    );
  });

  it('draws a highlight as a mark of its colour, the link outermost, and reads it back the same', () => {
    const d = p('Water is H', { x: '2', sub: true }, 'O, ', {
      x: 'key',
      h: 'y',
      b: true,
      sup: true,
      a: 'https://x.ca',
    });
    expect(Html.toHTML(d)).toBe(
      '<p>Water is H<sub>2</sub>O, <span class="wm-link" data-wm-link="https://x.ca">' +
        '<mark class="wm-hl wm-hl-y"><sup><strong>key</strong></sup></mark></span></p>',
    );
    expect(reread(d)).toEqual(d);
    for (const h of ['y', 'g', 'b', 'p']) expect(reread(p({ x: 'w', h }))).toEqual(p({ x: 'w', h }));
  });

  it('a Google Docs paste: highlight colours to the nearest of four, vertical-align, transparent and greys are none', () => {
    const got = paste(
      '<b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr">' +
        '<span style="background-color:#ffff00;">y</span><span style="background-color:#00ff00;">g</span>' +
        '<span style="background-color:#00ffff;">b</span><span style="background-color:#ff00ff;">p</span>' +
        '<span style="background-color:#ff0000;">red</span><span style="background-color:#ff9900;">orange</span>' +
        '<span style="background-color:transparent;">t</span><span style="background-color:#f1f3f4;">grey</span>' +
        '<span style="background-color:rgba(255, 255, 0, 0);">clear</span>' +
        '<span style="vertical-align:super;">2</span><span style="vertical-align:sub;">3</span></p></b>',
    );
    expect(got).toEqual(
      p(
        { x: 'y', h: 'y' },
        { x: 'g', h: 'g' },
        { x: 'b', h: 'b' },
        { x: 'pred', h: 'p' },
        { x: 'orange', h: 'y' },
        'tgreyclear',
        { x: '2', sup: true },
        { x: '3', sub: true },
      ),
    );
  });

  it('a Word paste: mso-highlight by name; a paragraph’s own background is no highlight; a teacher’s comment mark is none', () => {
    expect(
      paste(
        "<p class=MsoNormal style='background:#ffff00'><span style='background:lime;mso-highlight:lime'>a</span>" +
          '<span style=\'background:silver;mso-highlight:lightgray\'>b</span><mark class="wc-mark">c</mark>d<sup>2</sup></p>',
      ),
    ).toEqual(p({ x: 'a', h: 'g' }, { x: 'b', h: 'y' }, 'cd', { x: '2', sup: true }));
  });

  it('nearest and Word’s colour names', () => {
    expect(['#fff176', '#b9f6ca', '#b3e5fc', '#f8bbd0'].map(MR.nearest)).toEqual(['y', 'g', 'b', 'p']);
    expect(['white', '#000', 'rgb(240, 240, 240)', 'transparent', ''].map(MR.nearest)).toEqual(['', '', '', '', '']);
    expect(['yellow', 'darkGreen', 'cyan', 'darkBlue', 'red', 'lightGray', 'none', 'white'].map(MR.wordColour)).toEqual(
      ['y', 'g', 'b', 'b', 'p', 'y', '', ''],
    );
  });
});

describe('the editor’s change to a selection (markRange)', () => {
  beforeEach(() => {
    flag = true;
  });
  const doc = {
    v: 1,
    blocks: [
      { t: 'p', c: [{ x: 'Water is ' }, { x: 'H2O', b: true }] },
      { t: 'table', rows: [[{ c: [{ x: 'a😀b' }] }, { c: [{ x: 'cd' }] }]] },
    ],
  };

  it('splits the runs where the range starts and ends, and joins what matches after', () => {
    expect(Edit.markRange(doc, 10, 11, r => (r.sub = true)).blocks[0].c).toEqual([
      { x: 'Water is ' },
      { x: 'H', b: true },
      { x: '2', b: true, sub: true },
      { x: 'O', b: true },
    ]);
    expect(Edit.markRange(doc, 0, 12, r => (r.h = 'g')).blocks[0].c).toEqual([
      { x: 'Water is ', h: 'g' },
      { x: 'H2O', b: true, h: 'g' },
    ]);
  });

  it('counts code points across lines and cells, as the plain text does', () => {
    // "Water is H2O\na😀b\tcd": the emoji is one; the cell break is one.
    const got = Edit.markRange(doc, 14, 18, r => (r.h = 'p'));
    expect(got.blocks[1].rows[0]).toEqual([
      { c: [{ x: 'a' }, { x: '😀b', h: 'p' }] },
      { c: [{ x: 'c', h: 'p' }, { x: 'd' }] },
    ]);
    expect(Edit.offsetIn(doc, { line: 1, offset: 3 })).toBe(15); // after 😀, two UTF-16 units in
    expect(Edit.offsetIn(doc, { line: 2, offset: 1 })).toBe(18);
  });
});

/* ── Word ─────────────────────────────────────────────────────────── */

const enc = s => new TextEncoder().encode(s);
const WNS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const MNS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
const TYPES =
  '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const RELS =
  '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
const word = body =>
  new File(
    [
      window.fflate.zipSync({
        '[Content_Types].xml': enc(TYPES),
        '_rels/.rels': enc(RELS),
        'word/document.xml': enc(
          `<?xml version="1.0"?><w:document xmlns:w="${WNS}" xmlns:m="${MNS}"><w:body>${body}</w:body></w:document>`,
        ),
      }),
    ],
    'marks.docx',
  );
const run = (t, pr = '') => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const mr = t => `<m:r><m:t>${t}</m:t></m:r>`;
const sup = (base, s) => `<m:sSup><m:e>${mr(base)}</m:e><m:sup>${mr(s)}</m:sup></m:sSup>`;
// x² + 3x − 4 = 0, as Word saves it.
const QUADRATIC = `<m:oMath>${sup('x', '2')}${mr('+3x−4=0')}</m:oMath>`;
const BIG_FRACTION = `<m:oMath><m:f><m:num>${mr('−b±')}<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${sup(
  'b',
  '2',
)}${mr('−4ac')}</m:e></m:rad></m:num><m:den>${mr('2a')}</m:den></m:f></m:oMath>`;
const MATRIX = `<m:oMath><m:d><m:e><m:m><m:mr><m:e>${mr('1')}</m:e><m:e>${mr('0')}</m:e></m:mr></m:m></m:e></m:d></m:oMath>`;

describe('a Word file’s highlights, superscripts and equations', () => {
  const body =
    `<w:p>${run('Key', '<w:highlight w:val="yellow"/>')}${run(' and ')}${run('green', '<w:highlight w:val="darkGreen"/>')}` +
    `${run(' cm')}${run('3', '<w:vertAlign w:val="superscript"/>')}${run(' H')}${run('2', '<w:vertAlign w:val="subscript"/>')}${run('O')}</w:p>` +
    `<w:p>${run('Solve ')}${QUADRATIC}</w:p><w:p><m:oMathPara>${BIG_FRACTION}</m:oMathPara></w:p><w:p>${MATRIX}</w:p>`;

  it('with the flag off: highlighting left out and noticed, superscripts dropped, every equation counted', async () => {
    const got = await window.WordWriting.convert(word(body), opts);
    expect(got).toMatchObject({ ok: true, highlight: true, equations: 3 });
    expect(got.doc.blocks[0]).toEqual({ t: 'p', c: [{ x: 'Key and green cm3 H2O' }] });
    expect(Rule.validate(got.doc)).toBeNull();
  });

  it('with the flag on: highlights to the nearest colour, superscripts kept, the quadratic as text, the rest counted', async () => {
    flag = true;
    const got = await window.WordWriting.convert(word(body), opts);
    expect(got).toMatchObject({ ok: true, highlight: false, equations: 2 });
    expect(got.doc.blocks).toEqual([
      {
        t: 'p',
        c: [
          { x: 'Key', h: 'y' },
          { x: ' and ' },
          { x: 'green', h: 'g' },
          { x: ' cm' },
          { x: '3', sup: true },
          { x: ' H' },
          { x: '2', sub: true },
          { x: 'O' },
        ],
      },
      { t: 'p', c: [{ x: 'Solve x' }, { x: '2', sup: true }, { x: ' + 3x − 4 = 0' }] },
    ]);
    expect(Rule.validate(got.doc)).toBeNull();
  });
});

describe('Word equations as one line (WordEquations)', () => {
  const line = xml => {
    const runs = Eq.one(xml);
    if (runs === null) return null;
    return [...runs.matchAll(/<w:r>(?:<w:rPr><w:vertAlign w:val="(\w+)"\/><\/w:rPr>)?<w:t[^>]*>([^<]*)<\/w:t><\/w:r>/g)]
      .map(m => (m[1] === 'superscript' ? `^${m[2]}` : m[1] === 'subscript' ? `_${m[2]}` : m[2]))
      .join('');
  };

  it('superscripts, subscripts, small fractions, roots, brackets, sums, functions and accents', () => {
    expect(line(QUADRATIC)).toBe('x^2 + 3x − 4 = 0');
    expect(
      line(`<m:oMath>${mr('H')}<m:sSub><m:e>${mr('')}</m:e><m:sub>${mr('2')}</m:sub></m:sSub>${mr('O')}</m:oMath>`),
    ).toBe('H_2O');
    expect(line(`<m:oMath><m:f><m:num>${mr('a+b')}</m:num><m:den>${mr('2')}</m:den></m:f></m:oMath>`)).toBe(
      '(a + b)/2',
    );
    expect(line(`<m:oMath><m:rad><m:deg>${mr('3')}</m:deg><m:e>${mr('8')}</m:e></m:rad></m:oMath>`)).toBe('∛8');
    expect(
      line(
        `<m:oMath><m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${mr('x+1')}</m:e></m:rad></m:oMath>`,
      ),
    ).toBe('√(x + 1)');
    expect(
      line(
        `<m:oMath><m:d><m:dPr><m:begChr m:val="["/><m:endChr m:val="]"/></m:dPr><m:e>${mr('a')}</m:e><m:e>${mr('b')}</m:e></m:d></m:oMath>`,
      ),
    ).toBe('[a|b]');
    expect(
      line(
        `<m:oMath><m:nary><m:naryPr><m:chr m:val="∑"/></m:naryPr><m:sub>${mr('i=1')}</m:sub><m:sup>${mr('n')}</m:sup><m:e>${mr('i')}</m:e></m:nary></m:oMath>`,
      ),
    ).toBe('∑_i=1^ni');
    expect(line(`<m:oMath><m:func><m:fName>${mr('sin')}</m:fName><m:e>${mr('θ')}</m:e></m:func></m:oMath>`)).toBe(
      'sin θ',
    );
    expect(
      line(`<m:oMath><m:acc><m:accPr><m:chr m:val="&#x305;"/></m:accPr><m:e>${mr('x')}</m:e></m:acc></m:oMath>`),
    ).toBe('x̅');
    expect(line(`<m:oMath>${mr('a &lt; b &amp; c')}</m:oMath>`)).toBe('a &lt; b &amp; c');
  });

  it('a sign that starts a term keeps no space after it', () => {
    expect(line(`<m:oMath>${mr('x=−1')}</m:oMath>`)).toBe('x = −1');
    expect(line(`<m:oMath>${mr('−b±(−c)')}</m:oMath>`)).toBe('−b ± (−c)');
  });

  it('a big fraction, a matrix, a superscript in a superscript, stacked lines and an unknown part stay out', () => {
    expect(line(BIG_FRACTION)).toBeNull();
    expect(line(MATRIX)).toBeNull();
    expect(line(`<m:oMath><m:sSup><m:e>${mr('e')}</m:e><m:sup>${sup('x', '2')}</m:sup></m:sSup></m:oMath>`)).toBeNull();
    expect(line(`<m:oMath><m:eqArr><m:e>${mr('a')}</m:e></m:eqArr></m:oMath>`)).toBeNull();
    expect(line(`<m:oMath><m:groupChr><m:e>${mr('a')}</m:e></m:groupChr></m:oMath>`)).toBeNull();
    expect(line('<m:oMath></m:oMath>')).toBeNull();
  });

  it('convert counts each, writes the ones that can be, and unwraps a display equation’s paragraph', () => {
    const got = Eq.convert(`<w:p><m:oMathPara><m:oMathParaPr/>${QUADRATIC}${MATRIX}</m:oMathPara></w:p>`);
    expect([got.done, got.left]).toEqual([1, 1]);
    expect(got.xml).not.toMatch(/oMathPara/);
    expect(got.xml).toContain('<m:oMath><m:d>');
    expect(got.xml).toMatch(/^<w:p><w:r><w:t xml:space="preserve">x<\/w:t><\/w:r>/);
  });
});

/* The database's rule with 2026120105_writing_marks.sql applied, written down: migrations/local-test/writing_marks.py
   checks the same cases against PostgreSQL 17. With the flag off the browser refuses the good ones, as live does
   before the file. */
describe('the fixture’s marks, as the database answers them', () => {
  const FIX = JSON.parse(readFileSync(new URL('./fixtures/writing-rule.json', import.meta.url), 'utf-8')).marks;

  it.each(FIX.good.map(g => [g.name, g]))('%s is accepted with the flag on, with the same plain text', (_n, g) => {
    flag = true;
    expect(Rule.validate(g.doc)).toBeNull();
    expect(M.plainText(g.doc)).toBe(g.plain);
    flag = false;
    expect(Rule.validate(g.doc)).toEqual(expect.any(String));
  });

  it.each(FIX.bad.map(b => [b.name, b.doc]))('%s is refused with the flag on', (_n, d) => {
    flag = true;
    expect(Rule.validate(d)).toEqual(expect.any(String));
  });
});
