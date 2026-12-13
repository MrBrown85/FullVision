/**
 * The sentence bank loads when Reports first needs it, and the teacher's own
 * kept sentences go into it as it arrives (the comment on loadBank says so).
 * The check after the script loaded looked for window.CommentPersonal, which
 * nothing sets (the module is window.PersonalBank), so nothing was installed
 * until a later save or list read.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const KEPT_ID = '44444444-4444-4444-8444-444444444444';

describe('CommentBank.loadBank', () => {
  let realBank;
  beforeEach(() => {
    localStorage.clear();
    PersonalBank._reset();
    realBank = window.COMMENT_BANK;
    localStorage.setItem(
      'gb-comment-templates',
      JSON.stringify([
        {
          id: KEPT_ID,
          text: 'Next, {he} can say how two people saw the same event in different ways.',
          condition: { part: 'go', group: 'Next Step', needs: ['nextSkill'], claims: ['nextStep'] },
        },
      ]),
    );
  });
  afterEach(() => {
    window.COMMENT_BANK = realBank;
    localStorage.clear();
    PersonalBank._reset();
    PersonalBank.install();
    delete document.head;
  });

  it("puts the teacher's kept sentences into the bank when its script arrives", async () => {
    // Not loaded yet: the first call asks for the script, which here arrives as a fresh, empty bank.
    const fresh = { sentences: [] };
    window.COMMENT_BANK = undefined;
    // The test page has no <head>: this one hands the script over at once. The script's preload link
    // (a module's, as every page's module tags have) comes first and loads nothing here.
    document.head = {
      appendChild: el => {
        if (el.rel === 'modulepreload') return el;
        window.COMMENT_BANK = fresh;
        el.onload();
        return el;
      },
    };
    const ok = await CommentBank.loadBank();
    expect(ok).toBe(true);
    expect(fresh.sentences.some(s => s.mine)).toBe(true);
  });
});
