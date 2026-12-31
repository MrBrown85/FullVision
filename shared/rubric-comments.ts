// @ts-check
/* rubric-comments.js: the Comment Bank per rubric (docs/plans/comment-bank-plan.md).
 *
 * A criterion keeps comments per level (criterion.comments: [{ level, text }]) and a
 * rubric keeps overall comments (rubric.overallComments: [text]). A text may hold the
 * slot [Name], filled with the student's first name when used.
 *
 * Most of this is pure: it reads the class through the existing data functions and
 * changes nothing. The two writes at the end, addCriterionComment and
 * addOverallComment, keep one comment in the bank (Add to Bank in the grader).
 * Nothing here is gated by the commentBank switch; the screens are.
 */
export const RubricComments = (function () {
  'use strict';

  const MAX_TEXT = 500;
  const MAX_COMMENTS = 40;
  const SLOT = '[Name]';

  function _str(v: unknown) {
    return v == null ? '' : String(v);
  }
  function _escapeRe(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /* The text with [Name] filled with the student's first name. With no name the slot stays. */
  function fill(text: unknown, firstName: unknown) {
    const name = _str(firstName).trim();
    const t = _str(text);
    if (!name) return t;
    return t.split(SLOT).join(name);
  }

  /* The text with the first name (a whole word, so "Al" inside "Also" stays) put back to [Name]. */
  function slot(text: unknown, firstName: unknown) {
    const name = _str(firstName).trim();
    const t = _str(text);
    if (!name) return t;
    const re = new RegExp('(?<![\\p{L}\\p{N}_])' + _escapeRe(name) + '(?![\\p{L}\\p{N}_])', 'gu');
    return t.replace(re, SLOT);
  }

  /* What is left of the text once every banked text (filled) is taken out, trimmed. */
  function newPart(text: unknown, bankTexts: string[] | null | undefined, firstName: unknown) {
    let rest = _str(text);
    const pieces = (bankTexts || [])
      .map(function (b) {
        return fill(b, firstName).trim();
      })
      .filter(function (b) {
        return b !== '';
      })
      .sort(function (a, b) {
        return b.length - a.length;
      });
    pieces.forEach(function (piece) {
      rest = rest.split(piece).join(' ');
    });
    return rest.replace(/\s+/g, ' ').trim();
  }

  /* ── The two writes ─────────────────────────────────────────── */

  return {
    fill: fill,
    slot: slot,
    newPart: newPart,
    MAX_TEXT: MAX_TEXT,
    MAX_COMMENTS: MAX_COMMENTS,
  };
})();

window.RubricComments = RubricComments; // bridge until the classic files that read it import it
