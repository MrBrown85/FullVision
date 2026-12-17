// @ts-check
/* take-back-match.js — which open revision request a queued Take Back cancels (shared/data-take-back.js). Its own
   file, importing nothing, so shared/data-feedback-live.js can read it without an import cycle. */

/** True when a queued take_back_return (its payload `p`) cancels request `r`: the same student and piece, still open.
 * @param {{ state?: string, assessment_id?: string, enrollment_id?: string }} r
 * @param {{ p_assessment_id?: unknown, p_enrollment_ids?: unknown }} p @returns {boolean} */
export function takeBackCancels(r, p) {
  const ids = Array.isArray(p.p_enrollment_ids) ? p.p_enrollment_ids : [];
  const open = r.state === 'open' || r.state === 'sent' || r.state === 'grading';
  return open && r.assessment_id === p.p_assessment_id && ids.indexOf(r.enrollment_id) >= 0;
}
