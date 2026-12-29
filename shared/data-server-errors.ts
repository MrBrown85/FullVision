// @ts-check
/* data-server-errors.ts — What a failed call means: a function the server does not have, a sign-in that has run out.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { getLongFormAuthContext } from './data-sync-status.ts';
import type { RpcCallOptions } from './data-server-calls.ts';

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

/* Whether the server says the sign-in has ended. By its status or code: 401, our own functions' PT401, and PostgREST's for a
   token it won't take. By words only in its `message`: `details` and `hint` hold what was sent (PostgreSQL puts the whole
   refused row there) or the browser's own report of a lost connection, so a "401" in an id, or a teacher's "unauthorized",
   is not the server's. */
export function _isSessionExpiredRpcError(err: RpcError | null | undefined, status?: unknown) {
  if (!err) return false;
  if ([status, err.status, err.statusCode].some(each => Number(each) === 401)) return true;
  if (/^(401|PT401|PGRST30[123])$/.test(String(err.code ?? ''))) return true;
  return /jwt.*expired|session.*expired|refresh.*token|not authenticated|unauthorized|invalid jwt|auth session missing/i.test(
    err.message || '',
  );
}

// old-app-only: start
export function _handledSessionExpiredError(
  sourceError: { message?: string; code?: string; handledSessionExpired?: boolean } | null | undefined,
) {
  return {
    message: 'session_expired',
    status: 401,
    handledSessionExpired: true,
    sourceError: sourceError || null,
  };
}

export function _buildLongFormRetryKey(name: string, options: RpcCallOptions) {
  options = options || {};
  return options.retryKey || [name, options.retryId || ''].filter(Boolean).join(':');
}

/* A write from the outbox stays queued while the session is expired (the
   outbox pauses), so signing in again resumes the outbox rather than sending
   the write a second time beside it. */
export function _queueLongFormSessionRetry<N extends RpcName>(
  name: N,
  params: RpcCallArgs<N>,
  options: RpcCallOptions,
  sourceError: RpcError | null | undefined,
) {
  var ctx = getLongFormAuthContext();
  if (!ctx || !window.UI || typeof window.UI.queueSessionExpiredRetry !== 'function') {
    return Promise.resolve({ data: null, error: sourceError || null });
  }
  window.UI.queueSessionExpiredRetry({
    key: _buildLongFormRetryKey(name, options),
    getDraftText: ctx.getDraftText as (() => string) | undefined,
    retry: function () {
      var q = window.v2Queue;
      if (options && options.viaOutbox && q && typeof q.resume === 'function') {
        return q.resume().then(function () {
          return { data: null, error: null };
        });
      }
      return _callRpcWithAuthGuard(name, params, Object.assign({}, options, { suppressSessionExpiredModal: true }));
    },
  });
  return Promise.resolve({ data: null, error: _handledSessionExpiredError(sourceError) });
}
// old-app-only: end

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
