/**
 * Keep Pages and .doc, in the page (Colin, Dec 1 2026; docs/plans/word-files-plan.md), behind the build flag keepFile:
 * shared/kept-file.js (the grader's pane and line for a kept .doc or Pages file) and s/send-kept.js (the student's
 * card and Hand In Just the File in Demo Mode). The flag gates only what a student is offered: a kept file always
 * shows to its teacher.
 */
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const html = readFileSync('shared/html.js', 'utf8');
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

describe('shared/kept-file.js: the grader', () => {
  const load = flag => {
    const ctx = context(flag);
    runInNewContext(readFileSync('shared/kept-file.js', 'utf8'), ctx);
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

describe('s/send-kept.js: the student’s card and Hand In Just the File', () => {
  const STEPS = 'Press and hold the words, tap Select All, then Copy. Come back and tap Paste It Here.';
  const painted = [];
  const load = flag => {
    const ctx = context(flag, {
      StudentPage: {
        paint: x => painted.push(x),
        whileCurrent: p => p,
        askClass: () => Promise.reject(new Error('no')),
      },
    });
    runInNewContext(readFileSync('s/send-kept.js', 'utf8'), ctx);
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

  it('flag on: the artboard’s words for a Pages file and an older Word file, and Hand In Just the File', () => {
    const K = load(true);
    const pages = K.card(send(), 'pages', STEPS);
    expect(pages.how).toBe(
      'Your teacher gets this file, but it can’t become writing here, so your teacher can’t comment on it. For comments, open it in Pages. ' +
        STEPS,
    );
    expect(text(pages.second)).toBe('Hand In Just the File');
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

  it('Demo Mode: Hand In Just the File hands it in on this device, as a kept file with no pages', async () => {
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

  it('a real card that can’t reach the server keeps the card, with a sentence', async () => {
    const K = load(true);
    const s = send({ real: true });
    K.press('word-keep-send', s, {});
    await new Promise(r => setTimeout(r, 0));
    expect(s.step).toBeUndefined();
    expect(s.busy).toBe(false);
    expect(s.keptMessage).toBe('It didn’t send. Check your connection, then try again.');
    expect(text(K.card(s, 'pages', STEPS).second)).toBe(
      'Hand In Just the File It didn’t send. Check your connection, then try again.',
    );
  });
});
