// @ts-check
/* data-term-rating-save.ts — v2.saveTermRating, the term rating's save.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _isUuid } from './data-utilities.ts';
import { _isSendableId, _resolveKnownId } from './data-pending-ids.ts';

/* The v2 server-call wrappers (window.v2.upsertSubject through window.v2.getAssessmentDetail) are in
   shared/data-rpc-wrappers.js, which loads just after this file. */

/* Withdrawn students (withdrawStudent, reenrolStudent, getWithdrawnStudents, deleteWithdrawnStudent, _takeStudentRecords, forgetStudentServerState)
   are in shared/data-withdrawn.js, which loads just after this file. */

/* ── v2 write RPCs from Phase 5.5 ─────────────────────────────────────── */

/**
 *@param [opts] when the change was made
 */
window.v2.saveTermRating = function (
  enrollmentId,
  term,
  payload: Record<string, unknown>,
  opts: { madeAt?: string | null },
) {
  payload = payload || {};
  var wire: Record<string, unknown> = {};
  if ('narrativeHtml' in payload) wire.narrative_html = payload.narrativeHtml;
  if ('workHabitsRating' in payload) wire.work_habits_rating = payload.workHabitsRating;
  if ('participationRating' in payload) wire.participation_rating = payload.participationRating;
  if ('socialTraits' in payload) wire.social_traits = payload.socialTraits || [];
  if (payload.habits && typeof payload.habits === 'object')
    wire.habits = _habitsWire(payload.habits as Record<string, unknown>);
  if ('approved' in payload) wire.approved = !!payload.approved;
  // What the report prints for the grade, and the IE's deadline
  // (20261031_term_rating_reporting_basis). A server without the columns
  // ignores both keys.
  if ('reportingBasis' in payload) wire.reporting_basis = payload.reportingBasis || 'grade';
  if ('ieDeadline' in payload) wire.ie_deadline = payload.ieDeadline || null;
  // What an approved comment was built from (20261031_term_rating_draft_meta),
  // for the marks-changed check. A server without the column ignores it.
  if ('draftMeta' in payload) {
    wire.draft_meta = payload.draftMeta && typeof payload.draftMeta === 'object' ? payload.draftMeta : null;
  }
  if (Array.isArray(payload.dimensions)) {
    // A section goes by its server id; one whose own save waits holds this send (_rowParamIds); another is left out.
    wire.dimensions = payload.dimensions
      .map(d => ({ section_id: _resolveKnownId('section', d.sectionId), rating: Number(d.rating) }))
      .filter(d => _isSendableId(d.section_id));
  }
  if (Array.isArray(payload.strengthTagIds)) {
    wire.strength_tags = payload.strengthTagIds.filter(_isUuid);
  }
  if (Array.isArray(payload.growthTagIds)) {
    wire.growth_tags = payload.growthTagIds.filter(_isUuid);
  }
  if (Array.isArray(payload.mentionAssessmentIds)) {
    wire.mention_assessments = payload.mentionAssessmentIds.filter(_isUuid);
  }
  if (Array.isArray(payload.mentionObservationIds)) {
    wire.mention_observations = payload.mentionObservationIds.filter(_isUuid);
  }
  return _trackPendingSync(
    _writeRpc(
      'save_term_rating',
      {
        p_enrollment_id: enrollmentId,
        p_term: Number(term),
        p_payload: wire,
      },
      { retryKey: 'save_term_rating:' + enrollmentId + ':' + Number(term), madeAt: opts && opts.madeAt },
    ).then(function (res: RpcResult<RpcName>) {
      if (res.error && !res.error.handledSessionExpired) console.warn('save_term_rating failed:', res.error);
      return res;
    }),
  );
};
