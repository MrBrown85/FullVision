/**
 * Keep Pages and .doc, in the page (Colin, Dec 1 2026; docs/status/word-files.md), behind the build flag keepFile:
 * shared/kept-file.ts (the grader's pane and line for a kept .doc or Pages file) and s/send-kept.ts (the student's
 * card and Hand In Just the File in Demo Mode). The flag gates only what a student is offered: a kept file always
 * shows to its teacher.
 */
import { appSource } from './helpers/app-source.js';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = appSource('shared/html.ts');
function context(flag, more = {}) {
  const window = { BuildFlags: { on: name => name === 'keepFile' && flag }, ...more };
  const ctx = { window, document: undefined, crypto: globalThis.crypto, Date, Promise, String, Math, navigator: {} };
  runInNewContext(html, ctx);
  ctx.window.esc = ctx.esc;
  return ctx;
}
const text = s =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

describe('shared/kept-file.ts: the grader', () => {
  const load = flag => {
    const ctx = context(flag);
    runInNewContext(appSource('shared/kept-file.ts'), ctx);
    return ctx.window.KeptFile;
  };
  const PAPER = 'Handed in on paper. Grade it from the paper.';
  const SUB = { id: 'sub-1', files: [], writing: null, kept: { kind: 'pages', bytes: 4800 } };

  it('a kept file shows to the teacher whatever the flag says (the flag gates only what a student is offered)', () => {
    expect(load(false).paneOr('c1', SUB, PAPER)).toBe(load(true).paneOr('c1', SUB, PAPER));
    expect(load(false).words(SUB)).toBe('Pages File');
  });

  it('work handed in on paper: the grader’s own box, exactly as before', () => {
    expect(load(false).paneOr('c1', { id: 'p', files: [], on_paper: true }, PAPER)).toBe(
      '<div class="grader-work-empty"><p>' + PAPER + '</p></div>',
    );
  });

  it('a Pages file, named, with its plain line and its download', () => {
    const K = load(true);
    const pane = K.paneOr('c1', SUB, PAPER);
    expect(text(pane)).toBe(
      'Pages File It can’t be marked up in FullVision. Download it to read it in Pages. Download the Pages File',
    );
    expect(pane).toContain('aria-label="Pages File"');
    expect(pane).toContain('data-kept-sub="sub-1"');
    expect(K.words(SUB)).toBe('Pages File');
    expect(text(K.paneOr('c1', { ...SUB, kept: { kind: 'doc' } }, PAPER))).toContain('Download the Word File');
  });

  it('a PowerPoint, Excel, Keynote or Numbers file: named, with its download (2026121901)', () => {
    const K = load(true);
    const pane = K.paneOr('c1', { ...SUB, kept: { kind: 'pptx', bytes: 90000 } }, PAPER);
    expect(text(pane)).toBe(
      'PowerPoint File It can’t be marked up in FullVision. Download it to read it in PowerPoint. Download the PowerPoint File',
    );
    expect(pane).toContain('data-kept-kind="pptx"');
    expect(K.words({ kept: { kind: 'xlsx' } })).toBe('Excel File');
    expect(K.words({ kept: { kind: 'numbers' } })).toBe('Numbers File');
  });

  it('anything else is the grader’s own box (no kept, a kind it does not know)', () => {
    const K = load(true);
    for (const sub of [{ id: 'x', files: [] }, { id: 'x', kept: { kind: 'docx' } }, null]) {
      expect(K.paneOr('c1', sub, PAPER)).toBe('<div class="grader-work-empty"><p>' + PAPER + '</p></div>');
      expect(K.words(sub)).toBe('');
    }
  });

  it('escapes what it is given', () => {
    const K = load(true);
    expect(K.paneOr('c"1', { id: '<s>', kept: { kind: 'doc' } }, PAPER)).not.toMatch(/<s>|c"1/);
  });
});

describe('s/send-kept.ts: the student’s card and Hand In File Only', () => {
  const STEPS = 'Press and hold the words, tap Select All, then Copy. Return here and choose Paste Here.';
  const painted = [];
  // s/send-writing.ts is on every student page. For a piece with no writing in, it keeps nothing back.
  const SendWriting = { waiting: () => false, ready: () => Promise.resolve(null) };
  const load = flag => {
    const ctx = context(flag, {
      SendWriting,
      StudentPage: {
        paint: x => painted.push(x),
        whileCurrent: p => p,
        askClass: () => Promise.reject(new Error('no')),
      },
    });
    runInNewContext(appSource('s/send-kept.ts'), ctx);
    return ctx.window.SendKept;
  };
  const send = more => ({
    id: 'a1',
    student: 's1',
    real: false,
    replace: false,
    revision: false,
    pages: [],
    note: '',
    wordCant: { name: 'Home Front Letter.pages', reason: 'pages', file: { size: 5000 } },
    ...more,
  });

  it('flag off: no card of its own, and the press is not its', () => {
    const K = load(false);
    expect(K.card(send(), 'pages', STEPS)).toBeNull();
    const s = send();
    expect(K.press('word-keep-send', s, {})).toBe(false);
    expect(s.step).toBeUndefined();
  });

  it('flag on: the artboard’s words for a Pages file and an older Word file, and Hand In File Only', () => {
    const K = load(true);
    const pages = K.card(send(), 'pages', STEPS);
    expect(pages.how).toBe(
      'Your teacher receives this file, but it cannot be converted to writing here, so your teacher cannot comment on it. For comments, open it in Pages. ' +
        STEPS,
    );
    expect(text(pages.second)).toBe('Hand In File Only');
    expect(pages.second).toContain('data-act="word-keep-send"');
    expect(K.card(send(), 'old_doc', STEPS).how).toContain('For comments, open it in Word.');
  });

  it('flag on: none for a revision, photos already chosen, a file over 20 MB, or another kind', () => {
    const K = load(true);
    expect(K.card(send({ revision: true }), 'pages', STEPS)).toBeNull();
    expect(K.card(send({ pages: [{}] }), 'pages', STEPS)).toBeNull();
    expect(
      K.card(send({ wordCant: { reason: 'pages', file: { size: 20 * 1024 * 1024 + 1 } } }), 'pages', STEPS),
    ).toBeNull();
    expect(K.card(send(), 'locked', STEPS)).toBeNull();
    expect(K.card(send(), 'macros', STEPS)).toBeNull();
  });

  it('Demo Mode: Hand In File Only hands it in on this device, as a kept file with no pages', async () => {
    const K = load(true);
    const S = { demoSent: {} };
    const s = send();
    const host = { state: () => S, pieceOf: () => ({ dueDate: '2000-01-01' }) };
    expect(K.press('word-keep-send', s, host)).toBe(true);
    await Promise.resolve();
    expect(s.step).toBe('sent');
    expect(s.wordCant).toBeNull();
    expect(S.demoSent.a1).toMatchObject({ pages: [], writing: null, kept: 'pages', late: true });
  });

  // 2026121901 (Colin, Dec 19 2026: "student should be able to submit powerpoint files and excel docs as well").
  it('a PowerPoint or Excel file chosen: its own card, handed in as it is, where the piece takes files or writing', async () => {
    const takes = kinds => ({ takes: (p, n) => kinds.includes(n) });
    const slides = { name: 'Volcanoes.pptx', size: 90000 };
    const s = send({ wordCant: null });
    const withWays = kinds => {
      const ctx = context(true, {
        SendWriting,
        StudentPage: { paint: () => {}, whileCurrent: p => p, askClass: () => Promise.reject(new Error('no')) },
        SendWays: takes(kinds),
      });
      runInNewContext(appSource('s/send-kept.ts'), ctx);
      return ctx.window.SendKept;
    };
    const P = withWays(['files']);
    expect(P.accept({})).toContain('.pptx');
    expect(P.accept({})).toContain('.numbers');
    expect(withWays(['photos']).accept({})).toBe('');
    expect(withWays(['photos']).chosen(s, [slides], {})).toBe(false);
    expect(P.chosen(s, [slides], {})).toBe(true);
    expect(s.wordCant).toMatchObject({ name: 'Volcanoes.pptx', reason: 'pptx' });
    const card = P.card(s, 'pptx', '');
    expect(card).toMatchObject({ alone: true, what: 'A PowerPoint File' });
    expect(card.how).toBe('Your teacher receives this file unchanged, to open in PowerPoint.');
    expect(text(card.second)).toBe('Hand In File');
    expect(P.card(send({ revision: true, wordCant: { reason: 'xlsx', file: { size: 9 } } }), 'xlsx', '').how).toBe(
      'A revision cannot be an Excel file. Save it as a PDF and choose that instead.',
    );
    expect(P.card(send({ pages: [{}], wordCant: { reason: 'pptx', file: { size: 9 } } }), 'pptx', '').second).toBe('');
    const two = send({ wordCant: null });
    expect(P.chosen(two, [slides, { name: 'photo.jpg', size: 9 }], {})).toBe(true);
    expect(two.wordCant).toBeNull();
    expect(two.message).toBe('Hand in your PowerPoint file on its own.');
    const S = { demoSent: {} };
    expect(P.press('word-keep-send', s, { state: () => S, pieceOf: () => null })).toBe(true);
    await Promise.resolve();
    expect(s.step).toBe('sent');
    expect(S.demoSent.a1).toMatchObject({ pages: [], writing: null, kept: 'pptx' });
  });

  it('a real card that can’t reach the server keeps the card, with a sentence', async () => {
    const K = load(true);
    const s = send({ real: true });
    K.press('word-keep-send', s, {});
    await new Promise(r => setTimeout(r, 0));
    expect(s.step).toBeUndefined();
    expect(s.busy).toBe(false);
    expect(s.keptMessage).toBe('The file was not handed in. Check the internet connection, then try again.');
    expect(text(K.card(s, 'pages', STEPS).second)).toBe(
      'Hand In File Only The file was not handed in. Check the internet connection, then try again.',
    );
  });
});
