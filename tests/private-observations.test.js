/**
 * Concern and Note observations are private (Colin, Oct 29 2026): they never
 * print or go home on a report, and every list of observations marks them
 * "Private". Generate quotes no observation at all (Colin, Oct 30).
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

describe('isPrivateObservation', () => {
  it('is true for Concern and Note only', () => {
    expect(isPrivateObservation({ sentiment: 'concern' })).toBe(true);
    expect(isPrivateObservation({ sentiment: 'note' })).toBe(true);
    expect(isPrivateObservation({ sentiment: 'strength' })).toBe(false);
    expect(isPrivateObservation({ sentiment: 'growth' })).toBe(false);
    expect(isPrivateObservation({})).toBe(false);
    expect(isPrivateObservation(null)).toBe(false);
  });

  it('draws the Private label only for a private observation', () => {
    expect(obsPrivateLabelHtml({ sentiment: 'note' })).toContain('Private');
    expect(obsPrivateLabelHtml({ sentiment: 'concern' })).toContain('obs-private');
    expect(obsPrivateLabelHtml({ sentiment: 'growth' })).toBe('');
    expect(obsPrivateLabelHtml({})).toBe('');
  });
});

describe('Generate', () => {
  /* Colin, Oct 30: Generate never uses observations, private or not. The
     wider check (every Demo draft, every observation) is in
     comment-bank-selection.test.js. */
  it('has no slot for an observation, whatever the facts hold', () => {
    const f = {
      name: 'Ava',
      pronouns: { subj: 'she', obj: 'her', poss: 'her', refl: 'herself' },
      comps: [],
      work: [],
      record: { total: 0, handed: 0, late: 0, missing: 0 },
      obs: [{ id: 's', text: 'Led the group.', day: 'Oct 24', sentiment: 'strength' }],
      voice: {},
      confidence: [],
      habits: {},
      levelText: () => '',
    };
    const ctx = CommentBank.context(f, { note: 's' });
    ['note', 'when', 'concernNote', 'concernWhen'].forEach(k => expect(ctx[k], k).toBeUndefined());
    Object.keys(ctx)
      .filter(k => typeof ctx[k] === 'string')
      .forEach(k => expect(ctx[k], k).not.toMatch(/Led the group/));
  });
});
