/**
 * The Word screens' words (s/send-word-view.ts), as the board's artboards 64, 65 and 67 have them: the one line
 * that always starts "All", a locked file and one too long, and Replace Your Writing?'s date written by hand
 * ("Dec 3", never "Dec. 3"), on the device's own day in any time zone (run once with TZ=UTC).
 */
import { appSource } from './helpers/app-source.js';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

function load(touch) {
  const esc = s =>
    String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const window = {
    WritingHtml: { esc, toHTML: () => '<p>Words</p>' },
    SendWriting: { labelHtml: late => (late ? 'Hand It In Late' : 'Hand It In') },
    SendWordFrom: {
      touch: () => touch,
      copySteps: () =>
        touch
          ? 'Press and hold the words, tap Select All, then Copy. Come back and tap Paste It Here.'
          : 'Select all the words (Ctrl+A, or ⌘A on a Mac), then copy them (Ctrl+C or ⌘C). Come back and click Paste It Here.',
      html: () => '',
      icon: paths => '<svg>' + paths + '</svg>',
    },
  };
  runInNewContext(appSource('s/send-word-view.ts'), { window, esc, Date, isNaN, String });
  return window.SendWordView;
}
const text = html =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
const pick = label => '<label>' + label + '</label>';
const how = (view, reason) =>
  text(view.extrasHtml({ wordCant: { name: 'f.docx', reason } }, '', pick).match(/sp-wd-cant-how">([^<]*)</)[1]);

describe('Help, in the header of Check and Hand In', () => {
  it('is one circled question mark named Help where a Word file is taken, and nothing where it is not', () => {
    const view = load(true);
    expect(view.helpHtml(true)).toMatch(/^<button [^>]*data-act="word-help"[^>]*aria-label="Help"><svg/);
    expect(view.helpHtml(false)).toBe('');
  });
  it('the line under the ways in is only its words: no It’s in Google Docs or It’s in Word', () => {
    const html = load(true).hintHtml('Photos, or Word, PowerPoint or Excel files.');
    expect(text(html)).toBe('Photos, or Word, PowerPoint or Excel files.');
    expect(html).not.toContain('word-from');
  });
});

describe('Check Your Writing (64)', () => {
  const word = more =>
    Object.assign(
      { name: 'My Letter Final.docx', words: 612, pages: [], doc: {}, saved: true, left: 0, equations: 0 },
      more,
    );
  const check = w => load(true).checkHtml({ pages: [], word: w }, { late: false, head: () => '' }, pick);

  it('always reads "All 612 words came across.", even with an equation or a picture left out', () => {
    for (const w of [word(), word({ equations: 1 }), word({ left: 2 }), word({ equations: 1, left: 1 })]) {
      expect(text(check(w).match(/<summary>.*?<\/summary>/)[0])).toBe('All 612 words came across. What Changed');
    }
  });

  it('names what was left out on its own line above, with Hand In a PDF, and not in What Changed', () => {
    const html = check(word({ equations: 1, left: 2 }));
    expect(text(html.match(/sp-wd-warn-words">(.*?)<\/span>/)[1])).toBe(
      '1 equation didn’t come across. 2 pictures were left out.',
    );
    expect(html.indexOf('sp-wd-warn')).toBeLessThan(html.indexOf('<summary>'));
    expect(html).not.toMatch(/pictures? (was|were) left out\.<\/li>/);
  });

  it('shows no amber row when everything came across', () => {
    expect(check(word())).not.toMatch(/sp-wd-warn/);
  });
});

describe("Files That Can't Turn Into Writing (65)", () => {
  it('a locked file, on a phone and with a mouse', () => {
    expect(how(load(true), 'locked')).toBe(
      'Your school or a password locked it. Open it, then press and hold the words, tap Select All, then Copy.',
    );
    expect(how(load(false), 'locked')).toBe(
      'Your school or a password locked it. Open it, then select all the words (Ctrl+A, or ⌘A on a Mac), then copy them (Ctrl+C or ⌘C).',
    );
  });

  it('a file too long, with Choose a PDF Instead second', () => {
    const view = load(true);
    expect(how(view, 'too_long')).toBe(
      'That is about 10,000 words. Copy just the part your teacher asked for, or send the whole thing as a PDF.',
    );
    const html = view.extrasHtml({ wordCant: { name: 'Research Notes.docx', reason: 'too_long' } }, '', pick);
    expect(html.indexOf('Paste It Here')).toBeLessThan(html.indexOf('Choose a PDF Instead'));
  });

  it('a locked file offers Paste It Here, then Choose Another File', () => {
    const html = load(true).extrasHtml({ wordCant: { name: 'Essay (Protected).docx', reason: 'locked' } }, '', pick);
    expect(html.indexOf('Paste It Here')).toBeLessThan(html.indexOf('Choose Another File'));
  });
});

describe('Replace Your Writing? (67)', () => {
  const ask = savedAt =>
    text(load(true).extrasHtml({ wordAsk: { name: 'My Letter Final (2).docx', savedAt } }, '', pick));

  it('names the day as "Dec 3", with no full stop, on the device’s own day', () => {
    // Noon on the device's own Dec 3, so the day is Dec 3 in any time zone the suite runs in.
    expect(ask(new Date(2026, 11, 3, 12).toISOString())).toContain(
      'You already have writing here, with changes you made on Dec 3. My Letter Final (2).docx would take its place.',
    );
    expect(ask(new Date(2027, 4, 21, 12).toISOString())).toContain('on May 21.');
    expect(ask(new Date(2027, 8, 1, 12).toISOString())).toContain('on Sep 1.');
  });

  it('leaves the day out when there is none', () => {
    expect(ask('')).toContain('You already have writing here. My Letter Final (2).docx would take its place.');
    expect(ask('not a date')).toContain('You already have writing here. My Letter');
  });
});

describe('Paste It Here, when the piece has left the page', () => {
  function loadWord() {
    const opened = [];
    const window = {
      SendWriting: {},
      SendWordView: {},
      SendWordKeep: {},
      StudentPage: { paint() {} },
      Writing: { open: (send, p) => opened.push(p.title) },
    };
    runInNewContext(appSource('s/send-word.ts'), { window, Promise, Date, isNaN, String, RegExp, Object });
    return { word: window.SendWord, opened };
  }
  const press = (piece, word) => word.press('word-paste', { id: 'p1' }, { pieceOf: () => piece });

  it('opens the editor for a piece that is there, and does nothing for one that is gone', () => {
    const { word, opened } = loadWord();
    expect(press({ title: 'Letter' }, word)).toBe(true);
    expect(opened).toEqual(['Letter']);
    expect(() => press(null, word)).not.toThrow();
    expect(opened).toEqual(['Letter']);
  });
});
