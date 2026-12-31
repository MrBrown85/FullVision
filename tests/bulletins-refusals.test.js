/**
 * Each refusal M1 raises has its own plain sentence, and none takes another's
 * (shared/data-bulletins.ts _bltMessage). The messages are copied in
 * tests/fixtures/bulletins-m1-messages.js from
 * migrations/2026111801_bulletins.sql (B1a, commit fb3bebfa).
 */
import './setup.js';
import { describe, expect, it } from 'vitest';
import { GENERAL, M1_MESSAGES, NOT_ACCEPTED } from './fixtures/bulletins-m1-messages.js';

describe('the server’s refusals', () => {
  it('no two different rules share a sentence (the shape messages, which the page cannot cause, share one)', () => {
    const rulesBySentence = {};
    for (const m of M1_MESSAGES) (rulesBySentence[m.sentence] ||= new Set()).add(m.raised + '|' + m.code);
    for (const [sentence, rules] of Object.entries(rulesBySentence)) {
      if (sentence === NOT_ACCEPTED || sentence === GENERAL) continue;
      // One rule can serve several calls (not found), but never two rules.
      expect([...rules].length, sentence).toBe(1);
    }
  });

  it('the rules the page can cause are never the general sentence', () => {
    const general = M1_MESSAGES.filter(m => m.sentence === GENERAL).map(m => m.raised);
    expect(general).toEqual(["%: the student is not in the bulletin's class"]);
  });
});
