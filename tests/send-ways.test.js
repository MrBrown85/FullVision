/**
 * The ways in follow the teacher's five ticks (s/send-ways.ts; docs/plans/student-work-card-plan.md, slice P1),
 * and what the page does when they change while it is open (s/send-ways-held.ts): each tick's way in, the Word
 * flow on Text Editor, where a page came from, pages held back, files left out as chosen, kind_off said and the
 * piece read again. That a piece with the defaults draws every screen as released is e2e/student-send-kinds.spec.js
 * (against e2e/fixtures/send-released/).
 */
import { appSource } from './helpers/app-source.js';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ALL = { photos: true, files: true, writing: true, recording: false, link: false };
const only = on => ({ photos: false, files: false, writing: false, recording: false, link: false, ...on });
const WORD = ',.docx';

/* s/send-ways.ts over a stand-in page: one piece on it, `piece`, and SendWriting's `on` as the student page has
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
        window.SendWriting.on(p) ? '<button class="sp-btn sp-btn-tint sp-wr-start">Write It Here</button>' : '',
    },
    SendWord: {
      accept: p => (window.SendWriting.on(p) ? WORD : ''),
      hintHtml: words => (words ? '<p class="sp-send-hint">' + esc(words) + '</p>' : ''),
    },
    RecStudent: opts.rec
      ? { on: () => true, takes: () => opts.list !== false, refresh: () => asked.push('rec-list') }
      : undefined,
    RecFile: opts.rec ? { accept: () => ',audio/*' } : undefined,
  };
  const ctx = { window, esc, String, Promise, JSON, Object };
  runInNewContext(appSource('s/send-ways.ts'), ctx);
  runInNewContext(appSource('s/send-ways-held.ts'), ctx);
  const S = { screen: 'send', preview: !!opts.preview };
  window.screen.share(S);
  return { W: window.SendWays, H: window.SendWaysHeld, asked, painted, S, screen: window.screen };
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
  it('each tick adds its way in; the first is the filled one; Choose a File takes what the ticks allow', () => {
    const cases = [
      [only({ photos: true }), ['Use the Camera', 'Choose a File'], 'image/*', 'Take a photo of each page.'],
      [only({ files: true }), ['Choose a File'], 'application/pdf', ''],
      [only({ writing: true }), ['Write It Here', 'Choose a File'], '.docx', ''],
      [only({ link: true }), ['Paste a Link'], null, ''],
      [
        only({ photos: true, files: true }),
        ['Use the Camera', 'Choose a File'],
        'image/*,application/pdf',
        'Send photos, a PDF, or a PowerPoint or Excel file.',
      ],
      [
        only({ photos: true, writing: true, link: true }),
        ['Use the Camera', 'Choose a File', 'Write It Here', 'Paste a Link'],
        'image/*' + WORD,
        'Photos, or Word, PowerPoint or Excel files.',
      ],
    ];
    for (const [k, want, accept, hint] of cases) {
      const p = piece(k);
      const html = load(p, { rec: true }).W.startHtml({ pages: [] }, p, pick);
      expect(labels(html).map(l => l[0])).toEqual(want);
      expect(labels(html)[0][1]).toBe('sp-btn-primary');
      const chooser = /Choose a File<input accept="([^"]*)"/.exec(html);
      expect(chooser ? chooser[1] : null).toBe(accept);
      if (hint) expect(html).toContain(hint);
      else expect(html).not.toContain('sp-send-hint');
    }
  });

  it('once a page is added, every way in is tinted: Hand It In is the only filled button', () => {
    const p = piece(only({ photos: true, files: true, writing: true }));
    const html = load(p).W.startHtml({ pages: [{ key: 'pg' }] }, p, pick);
    expect(labels(html).map(l => l[1])).toEqual(['sp-btn-tint', 'sp-btn-tint', 'sp-btn-tint']);
    expect(html).not.toContain('sp-btn-primary');
  });

  it('the Word-PDF line shows only with Photos and Files on and Text Editor off', () => {
    const line = 'Send photos, a PDF, or a PowerPoint or Excel file. Made it in Word';
    for (const [k, shown] of [
      [only({ photos: true, files: true }), true],
      [only({ photos: true }), false],
      [only({ files: true }), false],
      [only({ photos: true, files: true, writing: true }), false],
    ]) {
      expect(load(piece(k)).W.hint(piece(k)).startsWith(line)).toBe(shown);
    }
  });

  it('Recording comes from the tick, not the list: no chooser that would take only audio', () => {
    const p = piece(only({ recording: true }));
    const { W } = load(p, { rec: true, list: false });
    expect(W.recording(p)).toBe(true);
    expect(W.accept(p)).toBe('audio/*');
    expect(labels(W.startHtml({ pages: [] }, p, pick))).toEqual([]);
    const q = piece(only({ recording: true, files: true }));
    expect(load(q, { rec: true, list: false }).W.accept(q)).toBe('application/pdf,audio/*');
    // Without the tick in the read, the list says, as before.
    expect(load(piece(undefined), { rec: true, list: false }).W.recording(piece(undefined))).toBe(false);
  });

  it('Preview as Student: Record Here and Paste a Link are shown, greyed and not pressable', () => {
    const p = piece(only({ recording: true, link: true }));
    const html = load(p, { preview: true }).W.startHtml({ pages: [] }, p, pick);
    expect(labels(html).map(l => l[0])).toEqual(['Record Here', 'Paste a Link']);
    expect(html.match(/disabled/g)).toHaveLength(2);
    expect(html).not.toContain('data-act');
  });

  it('a piece that takes no pages and has none: no note and no Send', () => {
    const p = piece(only({ link: true }));
    const { W } = load(p);
    expect(W.pagesOff({ pages: [] }, p)).toBe(true);
    expect(W.pagesOff({ pages: [{}] }, p)).toBe(false);
    expect(W.pagesOff({ pages: [] }, piece(undefined))).toBe(false);
  });

  it('no camera and no Retake without Photos', () => {
    expect(load(piece(only({ files: true }))).W.camera({ id: 'a1' })).toBe(false);
    expect(load(piece(only({ photos: true }))).W.camera({ id: 'a1' })).toBe(true);
    expect(load(piece(undefined)).W.camera({ id: 'a1' })).toBe(true);
  });
});

describe('where a page came from', () => {
  it('photo, pdf or word; a PDF chosen inside the Word flow is the Word file’s', () => {
    const { W } = load(piece(ALL));
    expect(['jpeg', 'png', 'heic', 'pdf', 'word', undefined].map(f => W.from({ from: f }))).toEqual([
      'photo',
      'photo',
      'photo',
      'pdf',
      'word',
      undefined,
    ]);
    expect(W.pageFrom({ fvFrom: 'word' }, 'pdf')).toBe('word');
    expect(W.pageFrom({}, 'pdf')).toBe('pdf');
  });

  it('a file chosen inside the Word flow carries its mark, whatever else is pressed while it is read', () => {
    const w = load(piece(ALL));
    const f = { name: 'a.pdf' };
    const screenOf = () => w.screen;
    screenOf().change({ getAttribute: () => 'word', files: [f] });
    // Another change on the page (the note, the plan question) leaves the file's mark alone.
    screenOf().change({ getAttribute: () => null, files: null });
    expect(w.W.pageFrom(f, 'pdf')).toBe('word');
  });

  it('a Word flow page goes with Text Editor, Files or not; a PDF with Files; a photo with Photos', () => {
    const p = piece(only({ photos: true, writing: true }));
    const { W } = load(p);
    expect(['jpeg', 'pdf', 'word', undefined].map(f => W.takesPage(p, f))).toEqual([true, false, true, true]);
  });
});

describe('when the ticks change while the page is open', () => {
  it('pages the piece no longer takes are held, said, and come back when it takes them again', () => {
    const p = piece(only({ files: true, writing: true }));
    const { H } = load(p);
    const send = {
      id: 'a1',
      pages: [
        { from: 'jpeg', url: 'blob:1' },
        { from: 'pdf', url: 'blob:2' },
      ],
    };
    expect(H.hold(send, p).map(pg => pg.from)).toEqual(['pdf']);
    send.held.push({ from: 'word', url: 'blob:3' });
    expect(H.heldHtml(send)).toContain('>1 photo and 1 picture from your Word file will not be sent.<');
    send.held.pop();
    expect(H.heldHtml(send)).toContain('>1 photo will not be sent.<');
    p.send.kinds = ALL;
    expect(H.hold(send, p).map(pg => pg.from)).toEqual(['pdf', 'jpeg']);
    expect(H.heldHtml(send)).toBe('');
  });

  it('kind_off: one sentence, a new send next time, the piece read again, then what changed', async () => {
    const p = piece(ALL);
    const { H, S, asked } = load(p, { rec: true });
    const send = { id: 'a1', request: 'r1', pages: [{ from: 'jpeg' }, { from: 'pdf' }] };
    S.send = send;
    expect(H.refusal(send, 'not_found')).toBe('');
    expect(H.refusal(send, 'kind_off')).toBe('Your teacher changed how to send this assignment.');
    expect(send.request).toBe('');
    p.send.kinds = only({ files: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(asked).toEqual(['rec-list', 'work']);
    expect(send.message).toBe(
      'Your teacher is not taking photos or writing for this assignment. You can still send your other work.',
    );
    expect(send.pages.map(pg => pg.from)).toEqual(['pdf']);
  });

  it('kind_off with nothing changed: Send is held, and the line says to ask the teacher', async () => {
    const p = piece(ALL);
    const { H, S } = load(p);
    const send = { id: 'a1', request: 'r1', pages: [{ from: 'jpeg' }] };
    S.send = send;
    H.refusal(send, 'kind_off');
    await Promise.resolve();
    await Promise.resolve();
    expect(send.message).toBe('Your teacher changed how to send this assignment. Ask your teacher what to send.');
    expect(H.blocked(send, p)).toBe(true);
    p.send.kinds = only({ photos: true });
    expect(H.blocked(send, p)).toBe(false);
  });

  it('files chosen that the piece does not take are left out, and the line says which and what to do', () => {
    const photo = { name: 'IMG_1.HEIC', type: '' };
    const pdf = { name: 'a.pdf', type: 'application/pdf' };
    const p = piece(only({ files: true }));
    const send = { id: 'a1', message: '' };
    expect(load(p).H.keep(send, [photo, pdf])).toEqual([pdf]);
    expect(send.message).toBe(
      '1 photo was not added. Your teacher is not taking photos for this assignment. Choose another way to send it below.',
    );
    const q = piece(only({ photos: true }));
    expect(load(q).H.keep(send, [pdf, pdf])).toEqual([]);
    expect(send.message).toBe(
      '2 PDFs were not added. Your teacher is not taking PDFs for this assignment. Choose another way to send it below.',
    );
    // A PDF chosen inside the Word flow goes with Text Editor.
    const w = piece(only({ photos: true, writing: true }));
    expect(load(w).H.keep({ id: 'a1' }, [{ ...pdf, fvFrom: 'word' }])).toEqual([{ ...pdf, fvFrom: 'word' }]);
    // Without the ticks in the read, nothing is left out here.
    expect(load(piece(undefined)).H.keep(send, [pdf])).toEqual([pdf]);
  });
});

describe('the Word flow', () => {
  it('Hand In a PDF and Choose a PDF Instead are the Word file’s: their pages say word', () => {
    const window = {
      WritingHtml: { esc, toHTML: () => '<p>Words</p>' },
      SendWriting: { labelHtml: () => 'Hand It In' },
      SendWordFrom: { touch: () => true, copySteps: () => 'Copy it.', html: () => '', icon: () => '' },
    };
    runInNewContext(appSource('s/send-word-view.ts'), { window, esc, Date, isNaN, String });
    const V = window.SendWordView;
    const pickIn = label => '<label>' + label + '<input accept="x"></label>';
    const word = { name: 'Essay.docx', words: 9, pages: [], doc: {}, saved: true, left: 2, equations: 0 };
    const check = V.checkHtml({ word, pages: [] }, { late: false, head: t => '<h1>' + t + '</h1>' }, pickIn);
    expect(check).toContain('Hand In a PDF<input data-from="word" accept="x">');
    expect(check).toContain('Your teacher also gets Essay.docx.');
    const cant = V.extrasHtml({ wordCant: { name: 'f.docx', reason: 'no_words' }, pages: [] }, '', pickIn);
    expect(cant).toContain('Choose a PDF Instead<input data-from="word"');
  });
});
