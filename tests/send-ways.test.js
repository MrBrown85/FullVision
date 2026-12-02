/**
 * The ways in follow the teacher's five ticks (s/send-ways.js; docs/plans/student-work-card-plan.md, slice P1),
 * and what the Word screens offer follows Files (s/send-word-view.js, s/send-word-keep.js): a read without
 * `takes` is as before; a page says where it came from; kind_off is said, and the piece read again.
 */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ALL = { photos: true, files: true, writing: true, recording: false, link: false };
const only = on => ({ photos: false, files: false, writing: false, recording: false, link: false, ...on });
const WORD = ',.docx';

/* s/send-ways.js over a stand-in page: one piece on it, `piece`, and SendWriting's `on` as the student page has
   it (the editor loaded: the piece takes work and Text Editor is on). */
function load(piece, opts = {}) {
  const asked = [];
  const painted = [];
  const window = {
    StudentPage: {
      addScreens: m => (window.screen = m),
      viewOf: () => ({ work: [piece] }),
      paint: sel => painted.push(sel || ''),
      pageOpened: () => (asked.push('work'), Promise.resolve()),
    },
    SendWriting: {
      on: p => opts.editor !== false && window.SendWays.takes(p, 'writing'),
      has: () => false,
      startHtml: (send, p) =>
        window.SendWriting.on(p) ? '<button class="sp-btn sp-wr-start">Write It Here</button>' : '',
    },
    SendWord: {
      accept: p => (window.SendWriting.on(p) ? WORD : ''),
      hintHtml: words => (words ? '<p class="sp-send-hint">' + esc(words) + '</p>' : ''),
    },
    RecStudent: opts.rec ? { on: () => true, takes: () => true, refresh: () => asked.push('rec-list') } : undefined,
    RecFile: opts.rec ? { accept: () => ',audio/*' } : undefined,
  };
  runInNewContext(readFileSync('s/send-ways.js', 'utf8'), { window, esc, String, Promise });
  window.screen.share({ screen: 'send' });
  return { W: window.SendWays, asked, painted };
}
const pick = (label, cls, accept, o) =>
  '<label class="sp-btn ' +
  cls +
  '">' +
  label +
  '<input accept="' +
  accept +
  '"' +
  (o.capture ? ' capture' : '') +
  '></label>';
const piece = (takes, send = 'photos_files') => ({
  id: 'a1',
  title: 'Lab',
  send: { takes: send, kinds: takes === undefined ? null : takes },
});
const labels = html =>
  [...html.matchAll(/class="sp-btn ([\w-]+)[^"]*"[^>]*>(?:<svg.*?<\/svg>)?([A-Z][\w ]+)/g)].map(m => [
    m[2].trim(),
    m[1],
  ]);

describe('the ways in', () => {
  it('without takes in the read, and with the defaults, draw exactly as before', () => {
    for (const send of ['photos', 'photos_files']) {
      const a = load(piece(undefined, send));
      const b = load(piece(send === 'photos' ? { ...ALL, files: false } : ALL, send));
      const old = a.W.startHtml({ pages: [] }, piece(undefined, send), pick);
      expect(b.W.startHtml({ pages: [] }, piece(send === 'photos' ? { ...ALL, files: false } : ALL, send), pick)).toBe(
        old,
      );
      expect(labels(old)).toEqual([
        ['Use the Camera', 'sp-btn-primary'],
        ['Choose a File', 'sp-btn-tint'],
        ['Write It Here', 'sp-wr-start'],
      ]);
      expect(old).toContain(send === 'photos' ? 'Photos or Word files.' : 'Photos, PDFs or Word files.');
    }
  });

  it('each tick adds its way in; the first is the filled one; Choose a File takes what the ticks allow', () => {
    const cases = [
      [only({ photos: true }), ['Use the Camera', 'Choose a File'], 'image/*', 'Take a photo of each page.'],
      [only({ files: true }), ['Choose a File'], 'application/pdf', ''],
      [only({ writing: true }), ['Choose a File', 'Write It Here'], '.docx', ''],
      [only({ link: true }), ['Paste a Link'], null, ''],
      [
        only({ photos: true, files: true }),
        ['Use the Camera', 'Choose a File'],
        'image/*,application/pdf',
        'Photos or PDFs.',
      ],
      [
        only({ photos: true, writing: true, link: true }),
        ['Use the Camera', 'Choose a File', 'Write It Here', 'Paste a Link'],
        'image/*' + WORD,
        'Photos or Word files.',
      ],
    ];
    for (const [k, want, accept, hint] of cases) {
      const p = piece(k);
      const html = load(p).W.startHtml({ pages: [] }, p, pick);
      expect(labels(html).map(l => l[0])).toEqual(want);
      expect(labels(html)[0][1]).toBe('sp-btn-primary');
      const chooser = /Choose a File<input accept="([^"]*)"/.exec(html);
      expect(chooser ? chooser[1] : null).toBe(accept);
      if (hint) expect(html).toContain(hint);
      else expect(html).not.toContain('sp-send-hint');
    }
  });

  it('the Word-PDF line shows only with Photos and Files on and Text Editor off', () => {
    const line = 'Photos or PDFs. Working in Word';
    for (const [k, shown] of [
      [only({ photos: true, files: true }), true],
      [only({ photos: true }), false],
      [only({ files: true }), false],
      [only({ photos: true, files: true, writing: true }), false],
    ]) {
      expect(load(piece(k)).W.hint(piece(k)).startsWith(line)).toBe(shown);
    }
  });

  it('Recording: Choose a File that would take only audio is left out beside Choose an Audio File', () => {
    const p = piece(only({ recording: true }));
    const { W } = load(p, { rec: true });
    expect(W.accept(p)).toBe('audio/*');
    expect(labels(W.startHtml({ pages: [] }, p, pick))).toEqual([]);
    const q = piece(only({ recording: true, files: true }));
    expect(load(q, { rec: true }).W.accept(q)).toBe('application/pdf,audio/*');
  });

  it('a piece that takes no pages and has none: no note and no Send', () => {
    const p = piece(only({ link: true }));
    const { W } = load(p);
    expect(W.pagesOff({ pages: [] }, p)).toBe(true);
    expect(W.pagesOff({ pages: [{}] }, p)).toBe(false);
    expect(W.pagesOff({ pages: [] }, piece(undefined))).toBe(false);
  });
});

describe('a send', () => {
  it('each page says where it came from', () => {
    const { W } = load(piece(ALL));
    expect(['jpeg', 'png', 'heic', 'pdf', 'word', undefined].map(f => W.from({ from: f }))).toEqual([
      'photo',
      'photo',
      'photo',
      'pdf',
      'word',
      undefined,
    ]);
  });

  it('kind_off is said in one sentence, starts a new send next time, and reads the piece again', async () => {
    const { W, asked, painted } = load(piece(ALL), { rec: true });
    const send = { id: 'a1', request: 'r1', pages: [{}] };
    expect(W.refusal(send, 'not_found')).toBe('');
    expect(W.refusal(send, 'kind_off')).toBe('Your teacher changed how you can send this one. Try again.');
    expect(send.request).toBe('');
    expect(send.pages).toHaveLength(1);
    await Promise.resolve();
    expect(asked).toEqual(['rec-list', 'work']);
    expect(painted).toContain('');
  });

  it('a photo or a PDF the piece does not take is refused on the page', () => {
    const p = piece(only({ files: true }));
    const { W } = load(p);
    const send = { id: 'a1', message: '' };
    expect(W.refuse(send, [{ name: 'a.pdf', type: 'application/pdf' }])).toBe(false);
    expect(W.refuse(send, [{ name: 'IMG_1.HEIC', type: '' }])).toBe(true);
    expect(send.message).toBe('This one doesn’t take photos.');
    const q = piece(only({ photos: true }));
    expect(load(q).W.refuse(send, [{ name: 'a.pdf', type: 'application/pdf' }])).toBe(true);
    expect(send.message).toBe('This one doesn’t take PDFs.');
    expect(load(piece(undefined)).W.refuse(send, [{ name: 'a.pdf', type: 'application/pdf' }])).toBe(false);
  });
});

describe('the Word screens follow Files', () => {
  function view(files) {
    const window = {
      WritingHtml: { esc, toHTML: () => '<p>Words</p>' },
      SendWordFrom: { touch: () => true, copySteps: () => 'Copy it.', html: () => '' },
      SendWays: { sendTakes: (send, k) => (k === 'files' ? files : true) },
    };
    runInNewContext(readFileSync('s/send-word-view.js', 'utf8'), { window, Date, isNaN, String });
    return window.SendWordView;
  }
  const word = { name: 'Essay.docx', words: 9, pages: [], doc: {}, saved: true, left: 2, equations: 0 };
  const at = { late: false, head: t => '<h1>' + t + '</h1>' };
  const pickL = label => '<label>' + label + '</label>';

  it('with Files off: no PDF to choose, and the teacher does not get the Word file', () => {
    for (const files of [true, false]) {
      const V = view(files);
      const check = V.checkHtml({ word, pages: [] }, at, pickL);
      expect(check.includes('Send a PDF')).toBe(files);
      expect(check.includes('Your teacher also gets Essay.docx.')).toBe(files);
      expect(check).toContain('2 pictures were left out.');
      const cant = V.extrasHtml({ wordCant: { name: 'f.docx', reason: 'too_long' }, pages: [] }, '', pickL);
      expect(cant.includes('Choose a PDF Instead')).toBe(files);
    }
  });

  it('with Files off, a Word file’s pictures are left out, not made pages', async () => {
    const window = { StudentPage: {}, SendWays: { sendTakes: () => false } };
    runInNewContext(readFileSync('s/send-word-keep.js', 'utf8'), { window, Promise, File: class {} });
    const host = { prepare: () => () => Promise.resolve({ ok: true, pages: [{}] }), pageOf: () => ({}) };
    const got = await window.SendWordKeep.pictures(
      { room: 30, pages: [] },
      [{ type: 'image/png', bytes: [] }, {}],
      host,
    );
    expect(got).toEqual({ pages: [], left: 2 });
  });
});
