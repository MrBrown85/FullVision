// @ts-check
/* data-server-errors.ts — What a failed call means: a function the server does not have, a sign-in that has run out.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import './data-sync-status.ts';

// learning-map helpers (part) is in shared/data-map-helpers.js.

// _registerRubricRows is in shared/data-map-helpers.js, beside _registerLearningMapRows.

/* Categories (getCategories, saveCategories, getCategoryById, _persistCategoriesToCanonical, _guardCategorySave, getCategoryDraft)
   are in shared/data-categories.js, which loads just after this file. */

/* Student profile summaries (getStudentProfileSummaries, loadStudentProfileSummaries, _applyStudentProfileSummaries) are in
   shared/data-profile-summaries.js, which loads just after this file. _isMissingRpcError stays here: other code uses it. */

export function _isMissingRpcError(error: { code?: string; message?: string; details?: string } | null | undefined) {
  var msg = '';
  if (error && error.code) msg += error.code + ' ';
  if (error && error.message) msg += error.message + ' ';
  if (error && error.details) msg += error.details + ' ';
  return /PGRST202|function .*not found|could not find the function|schema cache/i.test(msg);
}

/* A write RPC the server doesn't have means a migration never reached
   production, and every call to it is silently lost. Report it once per name
   so it shows up in Sentry instead of hiding. */
export var _reportedMissingRpcs: Record<string, boolean> = {};
export function _reportMissingRpc(
  name: string,
  error: { message?: string; code?: string; handledSessionExpired?: boolean } | null | undefined,
) {
  if (_reportedMissingRpcs[name]) return;
  _reportedMissingRpcs[name] = true;
  console.error('Server is missing RPC ' + name + ' — this write was not saved:', error);
  if (window.Sentry && typeof window.Sentry.captureMessage === 'function') {
    window.Sentry.captureMessage('Missing RPC: ' + name, 'error');
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _isMissingRpcError,
  _reportMissingRpc,
});
