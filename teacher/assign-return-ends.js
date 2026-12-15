// @ts-check
/* assign-return-ends.js — Assignments: a card's Return N Graded, in its header and again at the end of its open
   list (Colin, 2026-12-15: after grading the last group of a long card he had to scroll to the top to return it).
   Both are the one button under the one rule (AssignReturns._returnDraftsButtonHtml: drawn only while the
   assessment has drafts, with the whole class on screen), in places that carry the same data-return-slot-aid, so
   the page's sweep (AssignReturns._refreshReturns) fills and empties the two together. */
import { AssignReturns } from './assign-returns.js';
import { html, raw } from '../shared/html.js';

/** The card's Return N Graded in its place: the header's, or with `foot` the one that ends the open card's list.
 * '' for a DIBELS benchmark, which is not returned. The caller has checked the class holds grades.
 * @param {string} cid @param {FvAssessment} a @param {string[]} shownIds @param {boolean} [foot] @returns {string} */
export function returnSlotHtml(cid, a, shownIds, foot) {
  if (isDibelsScored(a)) return '';
  const drawn = AssignReturns._returnDraftsButtonHtml(cid, a, shownIds);
  // html-safe: built by AssignReturns._returnDraftsButtonHtml, which escapes the names and the title
  const button = raw(AssignReturns._drawnReturn('s' + a.id, drawn));
  return String(
    foot
      ? html`<div class="assess-return-foot" data-return-slot-aid="${a.id}">${button}</div>`
      : html`<span class="assess-return-slot" data-return-slot-aid="${a.id}">${button}</span>`,
  );
}

/** The end of an open card's body, in a class that returns grades When I Return Them; '' in any other.
 * @param {string} cid @param {FvAssessment} a @returns {string} */
export function returnFootHtml(cid, a) {
  return AssignReturns._holdsGrades(cid) ? returnSlotHtml(cid, a, AssignReturns._returnShownIds(cid), true) : '';
}
