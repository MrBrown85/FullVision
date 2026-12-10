/**
 * Word files become writing (shared/word-writing.js; docs/plans/word-files-plan.md).
 *
 * The fixtures are real Word files: tests/fixtures/docx/mac-word-*.docx were saved by Word 16 for Mac
 * (Nov 30 2026, the author scrubbed to "A Student"), and tests/fixtures/docx/windows/ are mammoth's own
 * test files, saved by Word 2010 and 2016 on Windows (BSD-2-Clause, LICENSE beside them). The refusals
 * are built here from bytes, so the file's name is never what decides.
 */
import { appSource } from './helpers/app-source.js';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { DOMParser } from 'linkedom';

for (const f of [
  'shared/writing-model.js',
  'shared/writing-rule.js',
  'shared/writing-paste-lines.js',
  'shared/writing-paste.js',
  'shared/word-writing.js',
  'vendor/fflate/fflate.min.js',
  'vendor/mammoth/mammoth.browser.min.js',
]) {
  runInThisContext(appSource(new URL(`../${f}`, import.meta.url)), { filename: f });
}
const W = window.WordWriting;
const Rule = window.WritingRule;
const M = window.WritingModel;
const fflate = window.fflate;
const opts = { mammoth: window.mammoth, fflate, parser: new DOMParser() };

const fixture = name => {
  const b = readFileSync(new URL(`./fixtures/docx/${name}`, import.meta.url));
  return new File([b], name.split('/').pop());
};
const convert = file => W.convert(file, opts);
const enc = s => new TextEncoder().encode(s);
const TYPES =
  '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
const RELS =
  '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
/* A minimal Word document, one paragraph of each text. */
const docx = (paras, extra = {}, types = TYPES) =>
  fflate.zipSync({
    '[Content_Types].xml': enc(types),
    '_rels/.rels': enc(RELS),
    'word/document.xml': enc(
      '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        paras.map(t => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`).join('') +
        '</w:body></w:document>',
    ),
    ...extra,
  });
const made = (bytes, name) => new File([bytes], name);
const OLE = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);

describe('a real Word file becomes writing', () => {
  it('Mac Word: headings, marks, accents and emoji, nested lists, a numbered list, a table, a link as text, a picture', async () => {
    const got = await convert(fixture('mac-word-letter.docx'));
    expect(got.ok).toBe(true);
    expect(Rule.validate(got.doc)).toBeNull();
    const b = got.doc.blocks;
    expect(b[0]).toEqual({ t: 'h1', c: [{ x: 'A Letter From the Home Front' }] });
    expect(b[1]).toEqual({ t: 'h2', c: [{ x: 'Montreal, May 1917' }] });
    // Georgia, red and 18 pt are gone; bold, italic and underline stay.
    expect(b[2]).toEqual({
      t: 'p',
      c: [
        { x: 'Dear Thomas, the ' },
        { x: 'factory', b: true },
        { x: ' is ' },
        { x: 'loud', i: true },
        { x: ' and ' },
        { x: 'busy', u: true },
        { x: '. Café, naïve, 🎉 emoji.' },
      ],
    });
    expect(b[3]).toEqual({
      t: 'ul',
      items: [
        { c: [{ x: 'Bread is short' }] },
        { c: [{ x: 'Coal is shorter' }] },
        { c: [{ x: 'We burn the fence' }], lvl: 1 },
      ],
    });
    expect(b[4]).toEqual({
      t: 'ol',
      items: [{ c: [{ x: 'First, the rations' }] }, { c: [{ x: 'Second, the news' }] }],
    });
    expect(b[5].t).toBe('table');
    expect(M.plainText({ v: 1, blocks: [b[5]] })).toBe('Year\tEvent\n1917\tConscription');
    expect(b[6]).toEqual({ t: 'p', c: [{ x: 'Love, ' }, { x: 'Mother', a: 'https://example.org/letters' }] });
    expect(got.pictures).toHaveLength(1);
    expect(got.pictures[0].type).toBe('image/png');
    expect(got.words).toBe(M.plainText(got.doc).match(/\S+/g).length);
    expect(got.chars).toBe(M.charCount(got.doc));
    expect(got.tracked).toBe(false);
    expect(got.comments).toBe(false);
  });

  it('Mac Word: tracked changes come as if accepted, and the comment is left out', async () => {
    const got = await convert(fixture('mac-word-tracked.docx'));
    expect(got.ok).toBe(true);
    // Word recorded "The " deleted and "Pure" inserted, then " Steam is a gas." inserted at the end.
    expect(M.plainText(got.doc)).toBe('Purewater boils at one hundred degrees. Ice melts at zero. Steam is a gas.');
    expect(M.plainText(got.doc)).not.toMatch(/Check this number/);
    expect(got.tracked).toBe(true);
    expect(got.comments).toBe(true);
  });

  it.each([
    ['windows/simple-list.docx', 'Apple\nBanana'],
    ['windows/tables.docx', 'Above\nTop left\tTop right\nBottom left\tBottom right\nBelow'],
    ['windows/text-box.docx', 'Datum plane'],
    ['windows/comments.docx', 'Ouch.'],
    // Footnotes: a numbered list at the end, without the ↑ links back.
    ['windows/footnotes.docx', 'Ouch[1].[2]\nA tachyon walks into a bar.\nFin.'],
  ])('Windows Word: %s', async (name, plain) => {
    const got = await convert(fixture(name));
    expect(got.ok).toBe(true);
    expect(Rule.validate(got.doc)).toBeNull();
    expect(M.plainText(got.doc)).toBe(plain);
  });

  it('Windows Word: underline in bold is kept; a strict-format file opens', async () => {
    const u = await convert(fixture('windows/underline.docx'));
    expect(u.doc.blocks[0].c).toEqual([
      { x: 'The ', b: true },
      { x: 'Sunset', b: true, u: true },
      { x: ' Tree', b: true },
    ]);
    const strict = await convert(fixture('windows/strict-format.docx'));
    expect(strict.ok).toBe(true);
    expect(strict.chars).toBeGreaterThan(0);
  });

  it('a picture alone, with no words, is refused as No Words, with the picture counted', async () => {
    expect(await convert(fixture('windows/tiny-picture.docx'))).toEqual({ ok: false, reason: 'no_words', pictures: 1 });
  });
});

describe('what the bytes say, not the name', () => {
  it('an older .doc (OLE) is old_doc; a .docx that is OLE has a password', async () => {
    expect(await convert(made(OLE, 'letter old.doc'))).toEqual({ ok: false, reason: 'old_doc' });
    expect(await convert(made(OLE, 'Essay.docx'))).toEqual({ ok: false, reason: 'locked' });
  });

  it('macros are refused, by the part or the content type, whatever the name', async () => {
    const vba = docx(['Hi'], { 'word/vbaProject.bin': new Uint8Array([1, 2, 3]) });
    expect(await convert(made(vba, 'Essay.docx'))).toEqual({ ok: false, reason: 'macros' });
    const typed = docx(['Hi'], {}, TYPES.replace('document.main+xml', 'document.macroEnabled.main+xml'));
    expect(await convert(made(typed, 'Essay.docm'))).toEqual({ ok: false, reason: 'macros' });
  });

  it('a Pages file is pages, even named .docx; a zip with no Word document is not_word', async () => {
    const pages = fflate.zipSync({ 'Index/Document.iwa': new Uint8Array([1]), 'Metadata/Properties.plist': enc('x') });
    expect(await convert(made(pages, 'Home Front Letter.pages'))).toEqual({ ok: false, reason: 'pages' });
    expect(await convert(made(pages, 'renamed.docx'))).toEqual({ ok: false, reason: 'pages' });
    const pptx = fflate.zipSync({ 'ppt/presentation.xml': enc('<p/>') });
    expect(await convert(made(pptx, 'slides.docx'))).toEqual({ ok: false, reason: 'not_word' });
  });

  it('a photo named .docx, an empty file, a broken zip and one over 20 MB are refused', async () => {
    expect(await convert(made(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 'photo.docx'))).toEqual({
      ok: false,
      reason: 'not_word',
    });
    expect(await convert(made(new Uint8Array(0), 'empty.docx'))).toEqual({ ok: false, reason: 'unreadable' });
    const broken = docx(['Hi']).slice(0, 60);
    expect(await convert(made(broken, 'cut.docx'))).toEqual({ ok: false, reason: 'unreadable' });
    const huge = { name: 'big.docx', size: W.MAX_BYTES + 1, arrayBuffer: () => Promise.reject(new Error('read')) };
    expect(await convert(huge)).toEqual({ ok: false, reason: 'too_big' });
  });

  it('isWordish goes by name or type, before the bytes are read', () => {
    expect(W.isWordish({ name: 'a.DOCX' })).toBe(true);
    expect(W.isWordish({ name: 'a.pages' })).toBe(true);
    expect(
      W.isWordish({ name: 'x', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }),
    ).toBe(true);
    expect(W.isWordish({ name: 'a.pdf', type: 'application/pdf' })).toBe(false);
    expect(W.isWordish({ name: 'a.pptx' })).toBe(false);
  });
});

describe('what the writing has no place for, counted for Check Your Writing', () => {
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const MATH = 'http://schemas.openxmlformats.org/officeDocument/2006/math';
  const raw = body =>
    made(
      fflate.zipSync({
        '[Content_Types].xml': enc(TYPES),
        '_rels/.rels': enc(RELS),
        'word/document.xml': enc(
          `<?xml version="1.0"?><w:document xmlns:w="${W}" xmlns:m="${MATH}"><w:body>${body}</w:body></w:document>`,
        ),
      }),
      'counted.docx',
    );

  it('an equation (OMML) is left out whole by mammoth, and counted; a paragraph of them is one each', async () => {
    const eq = '<m:oMath><m:r><m:t>x</m:t></m:r></m:oMath>';
    const got = await convert(
      raw(
        `<w:p><w:r><w:t xml:space="preserve">Solve </w:t></w:r>${eq}<w:r><w:t>.</w:t></w:r></w:p><w:p><m:oMathPara>${eq}${eq}</m:oMathPara></w:p>`,
      ),
    );
    expect(M.plainText(got.doc)).toBe('Solve .');
    expect(got.equations).toBe(3);
  });

  it('the notes of a real Windows Word file are counted', async () => {
    expect((await convert(fixture('windows/footnotes.docx'))).notes).toBe(2);
  });

  // Writing marks are on by default since Dec 1 2026: the highlight is kept as a mark, so nothing is lost to name.
  it('highlighting is kept, and not counted as lost', async () => {
    const got = await convert(
      raw('<w:p><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>Marked</w:t></w:r></w:p>'),
    );
    expect(got).toMatchObject({ ok: true, highlight: false, notes: 0, equations: 0 });
    expect(got.doc.blocks[0].c).toEqual([{ x: 'Marked', h: 'y' }]);
  });

  // The device that turned the marks off (?fv-build-off=writingMarks) is told, as before.
  it('with writing marks off on the device, highlighting is noticed', async () => {
    localStorage.setItem('fv-build-writingMarks', '0');
    try {
      const got = await convert(
        raw('<w:p><w:r><w:rPr><w:highlight w:val="yellow"/></w:rPr><w:t>Marked</w:t></w:r></w:p>'),
      );
      expect(got).toMatchObject({ ok: true, highlight: true, notes: 0, equations: 0 });
    } finally {
      localStorage.removeItem('fv-build-writingMarks');
    }
  });

  it('the Mac Word letter has none of them', async () => {
    const got = await convert(fixture('mac-word-letter.docx'));
    expect([got.highlight, got.notes, got.equations]).toEqual([false, 0, 0]);
  });
});

describe('the writing limit', () => {
  it('60,000 characters exactly fits; one more is too_long', async () => {
    // Two paragraphs make one line break: 59,999 + 1 = 60,000 characters in the plain text.
    const fits = await convert(made(docx(['a'.repeat(30000), 'b'.repeat(29999)]), 'fits.docx'));
    expect(fits.ok).toBe(true);
    expect(fits.chars).toBe(60000);
    const over = await convert(made(docx(['a'.repeat(30000), 'b'.repeat(30000)]), 'over.docx'));
    expect(over).toEqual({ ok: false, reason: 'too_long', chars: 60001 });
  });

  it('characters count as code points, as the database counts them', async () => {
    const got = await convert(made(docx(['🎉'.repeat(60000)]), 'emoji.docx'));
    expect(got.ok).toBe(true);
    expect(got.chars).toBe(60000);
  });
});
