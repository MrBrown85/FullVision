// @ts-check
/* points-typed.ts — a typed number that can't be a score: below 0, or above the extra credit limit (twice the total).
   It is a slip, such as 155 for 15.5, so parsePointsInput keeps the saved score, and every score box (the gradebook,
   the Assignments page, the grader and the phone) tells the teacher through here. Until Dec 18 2026 it was saved as
   the limit, or as 0, and the gradebook and the phone said nothing
   (docs/decisions/2026-12-18-a-score-over-the-limit-is-not-saved.md). */
import { POINTS_EXTRA_CREDIT_FACTOR, formatPoints } from './constants.ts';

// old-app-only: start
const SHOWN_MS = 6000;
// old-app-only: end

/** What to tell the teacher about `text`, typed for a piece out of `max`; '' when it can be saved, is blank, is not a
 * number, or is the score the student already has (`saved`: the total may have been lowered since). */
export function refusedPointsText(text: unknown, max: number, saved: number | null | undefined, name: string): string {
  const n = parseFloat(String(text ?? '').replace(',', '.'));
  if (!isFinite(n) || n === saved) return '';
  const limit = max * POINTS_EXTRA_CREDIT_FACTOR;
  const said = (name ? name + ': ' : '') + formatPoints(n) + ' was not saved. ';
  if (n < 0) return said + 'A score can’t be below 0.';
  if (!(max > 0) || n <= limit) return '';
  return said + 'This is out of ' + formatPoints(max) + ', and extra credit stops at ' + formatPoints(limit) + '.';
}

// old-app-only: start
/** Tells the teacher when what they typed is not saved. True when it isn't: the caller saves nothing. The student is
 * named, because Return has often moved on to the next one by then. */
export function tellRefusedPoints(cid: string, sid: string, text: unknown, max: number, saved?: number | null) {
  const st = (getStudents(cid) || []).find((s: FvStudent) => s.id === sid);
  const said = refusedPointsText(text, max, saved, st ? displayNameFirst(st) : '');
  if (!said) return false;
  const phone = window.MComponents;
  if (phone && phone.showToast) phone.showToast(said, { low: true, duration: SHOWN_MS });
  else showSyncToast(said, 'info', SHOWN_MS);
  return true;
}
// old-app-only: end
