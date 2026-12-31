/**
 * Strengths for a tie at the top (Nov 1): with 8–12 competencies several
 * tie at the top, so the "strongest" gate finds no half-step lead and most
 * students got no strengths sentence.
 *
 * - topTieOf: nothing past the "strongest" gate; two or more competencies,
 *   each on 3+ pieces, within half a step of the highest, every one of them
 *   half a step or more over the rest (of which there is at least one).
 * - topSkillOf: the strongest skill, else one of the tie: the skill named
 *   for the fewest classmates this session, then the shortest wording.
 * - The per-skill frames that do not assert "strongest" (`when.topSkill`)
 *   fit under the strongest and under the tie; the ones that do
 *   (`when.strongSkill`) stay gated on the strongest.
 * - Order: strongest, then the tie, then even results.
 * - verify() checks the tie facts; the At a Glance tag stays "Strongest".
 */
import './setup.js';
import './helpers/page-names.js';
import { describe, expect, it } from 'vitest';

// The languages hidden and newcomer frames are bound to a skill (topSkill)
// but need their story too (tests/comment-bank-languages-frames.test.js).
const topFrames = COMMENT_BANK.sentences.filter(s => s.group === 'Overall' && s.when && s.when.topSkill && !s.story);
const strongFrames = COMMENT_BANK.sentences.filter(s => s.group === 'Overall' && s.when && s.when.strongSkill);

describe('the per-skill frames under a tie', () => {
  it('splits the 344 frames: 258 that claim a strength (topSkill), 86 that assert the strongest (strongSkill)', () => {
    // 43 tie-safe frames from lane G, then round three (lane I): 129 for the
    // 43 skills lane H added and 86 more for the original 43, all tie-safe.
    expect(topFrames.length).toBe(258);
    expect(strongFrames.length).toBe(86);
    topFrames.forEach(s => {
      expect(s.needs, s.id).toEqual(['topSkill']);
      expect(s.claims, s.id).toEqual(['strength']);
      expect(s.text, s.id).not.toMatch(/strongest|highest|\bmost\b|\bbest\b|\btop\b/i);
    });
    strongFrames.forEach(s => expect(s.text, s.id).toMatch(/strongest|highest|\bmost\b|\bbest\b|\btop\b/i));
    // Every skill in the table has three or more frames that fit a tie.
    Object.entries(CommentBank.SKILLS).forEach(([family, rows]) =>
      rows.forEach(row =>
        expect(
          topFrames.filter(s => s.subjects[0] === family && s.when.topSkill === row.key).length,
          family + '.' + row.key,
        ).toBeGreaterThanOrEqual(3),
      ),
    );
  });
});
