/**
 * The sentence bank loads when Reports first needs it, and the teacher's own
 * kept sentences go into it as it arrives (the comment on loadBank says so).
 * The check after the script loaded looked for window.CommentPersonal, which
 * nothing sets (the module is window.PersonalBank), so nothing was installed
 * until a later save or list read.
 *
 * The bank is a module that loadBank fetches with its own import()
 * (docs/plans/es-modules-plan.md, slice 9). setup.js has already imported it,
 * so here the import() is answered by vi.doMock: a fresh, empty bank arrives,
 * through the bridge the real file runs (window.COMMENT_BANK = COMMENT_BANK),
 * or the fetch fails.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const KEPT_ID = '44444444-4444-4444-8444-444444444444';
const BANK = '../shared/comment-bank.js';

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
    vi.doUnmock(BANK);
    vi.resetModules();
    window.COMMENT_BANK = realBank;
    localStorage.clear();
    PersonalBank._reset();
    PersonalBank.install();
  });

  /* One test, in this order: loadBank keeps what it fetched for the page's life, and the test cannot start it
     afresh. */
  it("answers false on a failed fetch, then fetches again, puts the teacher's kept sentences in, and fetches once", async () => {
    // Not loaded yet, and the fetch fails: false, and nothing is kept, so the next ask tries again.
    window.COMMENT_BANK = undefined;
    vi.doMock(BANK, () => {
      throw new Error('Failed to fetch dynamically imported module');
    });
    await expect(CommentBank.loadBank()).resolves.toBe(false);
    vi.doUnmock(BANK);
    vi.resetModules();

    // The next ask imports the file again, which here arrives as a fresh, empty bank.
    const fresh = { sentences: [] };
    let fetched = 0;
    vi.doMock(BANK, () => {
      fetched++;
      window.COMMENT_BANK = fresh;
      return { COMMENT_BANK: fresh };
    });
    await expect(CommentBank.loadBank()).resolves.toBe(true);
    expect(fetched).toBe(1);
    expect(window.COMMENT_BANK).toBe(fresh);
    expect(fresh.sentences.some(s => s.mine)).toBe(true);

    // Loaded once: a second ask fetches nothing.
    await expect(CommentBank.loadBank()).resolves.toBe(true);
    expect(fetched).toBe(1);
  });
});
