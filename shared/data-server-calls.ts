// @ts-check
/* data-server-calls.ts — Calling the server: the sign-in guard, the Demo Mode check, the save queue's door (_writeRpc, _rpcOrNoop), window.v2, Report a Problem.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { _idempotencyKey, uid } from './data-utilities.ts';
import { _onlyOwnReturnSettings } from './data-draft-returned.ts';
import { isClassGone } from './gone-classes.ts';
import { _saveProblemChanged } from './data-state.ts';
import { _trackWriteSync, consumeLongFormSessionExpired, isLongFormAuthContextActive } from './data-sync-status.ts';
import { _noteOutboxSend } from './data-server-changes.ts';
import { _applyKnownRekeys, _blockedLocalIds, _markPendingQueued } from './data-pending-ids.ts';
import { _baselineUndo, _onWriteRefused, _snapshotBaselineRow } from './data-refused-writes.ts';
import { _onOutboxEvent, _prunePendingCreates, _sentDirect } from './data-created.ts';
import { _isSessionExpiredRpcError } from './session-ended.ts';
import { _isMissingRpcError, _queueLongFormSessionRetry, _reportMissingRpc } from './data-server-errors.ts';

/* Flags, goals, goal dates, Core Competency self-assessments and reflections are in shared/data-student-records.js. */

/* Quick observations and sentence starters (getQuickObs, addQuickOb, getObservationTemplates, window.createObservationRich) are in shared/data-observations.js, which loads just after this file. */

/* ── v2 learning-map + structural helpers (Phase 4.5) ───────────────────
   Namespaced under window.v2 to avoid colliding with the existing
   blob-based local client functions (saveLearningMap, deleteRubric, etc.).
   New UI code calls v2.<name>() directly; the legacy blob saves stay (write-path
   plan, Phase 5): each save diffs against the server baseline and sends only
   the rows that changed. */
export const v2: V2Api = window.v2 || {};
window.v2 = v2; // bridged here, not below: the lines that follow add to it through window.v2 as this file loads

/* What a caller may ask of _callRpcWithAuthGuard / _writeRpc. A caller may add its own fields, read by its own guard. */
export interface RpcCallOptions {
  suppressSessionExpiredModal?: boolean;
  viaOutbox?: boolean;
  versionAsked?: boolean;
  entryId?: string;
  /** Whose save it is. */
  owner?: string | null;
  key?: string;
  retryKey?: string;
  retryId?: string;
  guard?: import('../types/strict/L5-29').CategoryGuard;
  onSuccess?: (res: unknown) => void;
  [field: string]: unknown;
}

// What _sendableCoursePatch settles with: the write to send, or the answer to hand back instead.
interface SettledCoursePatch {
  params?: unknown;
  answer?: unknown;
}

/* The server's own answer about a class that is gone, given without asking it: a page still open on the class (a timer,
   a read that was on its way) gets the refusal it would have got. Null for a write, and for any class in the class list. */
function _goneClassAnswer(sb: FvSupabase, name: string, params: object | null | undefined) {
  const cid = params && 'p_course_id' in params ? params.p_course_id : null;
  if (typeof cid !== 'string' || !isClassGone(sb, cid) || COURSES[cid] || !_isReadRpc(name)) return null;
  return { data: null, error: { code: 'P0002', message: 'course not found' } as RpcError };
}

/* One request. A class deleted while it was out has its answer dropped. */
async function _askServer<N extends RpcName>(
  sb: FvSupabase,
  name: N,
  params: RpcCallArgs<N>,
  owner?: string | null,
): Promise<RpcResult<N>> {
  // A save on its way when another teacher signed in, in another tab: it waits for its own, as with nobody signed in.
  const now = owner && window.v2Queue?.savedUser()?.id;
  if (now && now !== owner) return { data: null, error: { message: 'Auth session missing!' } as RpcError };
  const gone = _goneClassAnswer(sb, name, params);
  if (gone) return gone;
  try {
    const res = await sb.rpc(name, params);
    return _goneClassAnswer(sb, name, params) || res;
  } catch (err) {
    return { data: null, error: err as RpcError };
  }
}

export async function _callRpcWithAuthGuard<N extends RpcName>(
  name: N,
  params: RpcCallArgs<N>,
  options?: RpcCallOptions,
): Promise<RpcResult<N>> {
  options = options || {};
  var sb = getSupabase();
  if (!sb || _isDemoSession()) return { data: null, error: null };
  // Start-up's sign-in re-check has not answered (_holdForSignIn): a read
  // is asked beside it and its answer waits; anything else waits to be sent.
  var hold = _signInWait;
  if (hold && !_isReadRpc(name)) await hold;

  // Draft and Returned: no update_course carries the student page's switch
  // or Return Grades beside another setting, whoever queued it.
  params = _onlyOwnReturnSettings(name, params as import('../types/strict/L2-19').UpdateCourseParams) as typeof params;
  // Class settings: a write from this build goes as it is; one a build from
  // before it queued (a device's whole copy) is checked against the server
  // first, and may be cut down or not sent at all.
  // Only the check of an old write waits (it reads the class): a write from
  // this build goes out in the same turn it always did.
  if (name === 'update_course') {
    var checked: SettledCoursePatch | Promise<SettledCoursePatch> = _sendableCoursePatch(params, options) as
      SettledCoursePatch | Promise<SettledCoursePatch>;
    if (checked && typeof (checked as Promise<SettledCoursePatch>).then === 'function') checked = await checked;
    // Settled by the line above.
    if ((checked as SettledCoursePatch).answer) return (checked as SettledCoursePatch).answer as RpcResult<N>;
    params = (checked as SettledCoursePatch).params as RpcCallArgs<N>;
  }

  // A list of categories that waited in the outbox is sent only over the
  // list it was made for, or not at all.
  if (name === 'save_categories') {
    var guarded:
      | import('../types/strict/L5-29').CategoryGuardAnswer
      | Promise<import('../types/strict/L5-29').CategoryGuardAnswer | null>
      | null = _guardCategorySave(params as import('../types/strict/L5-29').CategorySaveParams, options);
    if (guarded) {
      guarded = await guarded;
      if (guarded && guarded.answer) return guarded.answer as RpcResult<N>;
    }
  }

  // Before either retry below can fire, so every attempt at this write carries
  // the same key and the server returns the first result instead of inserting
  // a second row.
  _stampIdempotencyKey(name, params);

  // old-app-only: start
  if (!options.suppressSessionExpiredModal && consumeLongFormSessionExpired()) {
    return _queueLongFormSessionRetry(name, params, options, { message: 'idle_timeout', status: 401 });
  }
  // old-app-only: end

  const execRpc = () => _askServer(sb as FvSupabase, name, params, options.owner);
  var res = await execRpc();
  if (hold) await hold;
  if (res && res.error && _isSessionExpiredRpcError(res.error, res.status)) {
    var refreshed = false;
    if (typeof refreshSupabaseSession === 'function') {
      try {
        var refreshedSession = await refreshSupabaseSession();
        refreshed = !!(refreshedSession && refreshedSession.session);
      } catch (e) {
        refreshed = false;
      }
    }
    if (refreshed) {
      res = await execRpc();
    }
    if (res && res.error && _isSessionExpiredRpcError(res.error, res.status)) {
      // old-app-only: start
      if (!options.suppressSessionExpiredModal && isLongFormAuthContextActive()) {
        return _queueLongFormSessionRetry(name, params, options, res.error);
      }
      // old-app-only: end
      if (typeof showSessionExpiredToast === 'function') showSessionExpiredToast();
    }
  }
  if (res && !res.error && typeof options.onSuccess === 'function') {
    options.onSuccess(res);
  }
  return res;
}

export function _isReadRpc(name: string) {
  return /^(get|list)_/i.test(name || '');
}

/* Can writes be queued? True when signed in to Supabase, including while
   cloud sync is paused (degraded): those writes wait in the outbox and go out
   on recovery. False in demo mode and local-only dev. */
export function _writesEnabled() {
  return (_useSupabase || _supabaseDegraded || _isSendingOnly) && localStorage.getItem('gb-demo-mode') !== '1';
}

/* The new app, on the new database, reads nothing here, but what waited on this device before the switch is still today's to
   send (door/todaysWaiting.ts). Its answers have to be heard too: a photo goes once its start is answered, and a mark for a
   student or a piece made with no internet once that is made. */
export let _isSendingOnly = false;
export function _sendOnlyFor(teacherId: string) {
  _isSendingOnly = true;
  window._teacherId = teacherId;
  _outbox();
}

/* Demo Mode stays on this computer: no RPC reaches Supabase and nothing
   waits in the outbox. The anon client still exists there, so a
   getSupabase() check alone lets calls through (and they fail as anon). */
export function _isDemoSession() {
  return typeof isDemoMode === 'function' && isDemoMode();
}

export var _outboxConfigured = false;
export var _outboxUnsubscribe: (() => void) | null = null;
export function _outbox() {
  var q = window.v2Queue;
  if (!q || typeof q.push !== 'function') return null;
  if (!_outboxConfigured) {
    _outboxConfigured = true;
    q.configure({
      send: function (name: string, params: QueuePayload, options: QueueSendOptions) {
        if (!getSupabase()) return { data: null, error: { message: 'no_supabase' } };
        return _callRpcWithAuthGuard(
          name as RpcName,
          params as RpcCallArgs<RpcName>,
          Object.assign({}, options, { viaOutbox: true }) as RpcCallOptions,
        );
      },
      isPaused: function () {
        return _supabaseDegraded || !!_signInWait;
      },
      onSend: _noteOutboxSend,
    });
    // Creates are re-keyed from the outbox's own events, so a create that
    // lands after a reload (no .then waiting for it) still re-keys.
    if (typeof _outboxUnsubscribe === 'function') _outboxUnsubscribe();
    _outboxUnsubscribe = typeof q.subscribe === 'function' ? q.subscribe(_onOutboxEvent) : null;
    // Not before the outbox has loaded (IndexedDB answers late): an entry not yet read would look gone.
    if (typeof q.has === 'function')
      q.whenLoaded ? q.whenLoaded(() => _prunePendingCreates(q)) : _prunePendingCreates(q);
  }
  return q;
}

/* Every write RPC goes through here and on to the outbox
   (shared/offline-queue.js), which keeps writes to one record in order and
   retries network failures until the server accepts them. Resolves with the
   final { data, error }. Without the outbox (unit tests that don't load it)
   the write is sent directly.

   options.entryId names the outbox entry (a pending create's record uses
   it; for idempotent endpoints it is the idempotency key too). A payload
   naming a local id whose create is still queued is held behind that
   create and re-keyed when it lands; without the outbox such a write has
   nothing to wait in, so it is dropped with a warning.

   Every entry remembers the baseline row its write was diffed against, so
   a rejection can put it back (_baselineUndo). A write the outbox refuses
   (full) resolves { error: { refused } } and counts in _writeRefusals. */
export function _writeRpc<N extends string>(
  name: N,
  params: any, // any: a write's arguments; ~14 typed wrappers pass their own shapes (typing it per RPC name is the next step)
  options?: any, // any: as params
): Promise<QueueReply<N>> & { refused?: string } {
  if (_isDemoSession()) return Promise.resolve({ data: null, error: null });
  params = params || {};
  options = options || {};
  if (
    options.entryId &&
    typeof FV_IDEMPOTENT_RPCS !== 'undefined' &&
    (FV_IDEMPOTENT_RPCS as Record<string, unknown>)[name]
  ) {
    params.p_idempotency_key = options.entryId;
  }
  _stampIdempotencyKey(name, params);
  _applyKnownRekeys(name, params);
  var blockedOn = _blockedLocalIds(name, params);
  var outbox = _outbox();
  if (outbox) {
    var entryId = options.entryId || params.p_idempotency_key || _idempotencyKey() || uid();
    var undo = _snapshotBaselineRow(name, params);
    var pushed = outbox.push(name, params, {
      id: entryId,
      key: options.key,
      blockedOn: blockedOn,
      sendOptions: options,
      guard: options.guard,
    });
    if (pushed && pushed.refused) {
      _onWriteRefused(name, params, undo, pushed.refused, options.entryId);
      return pushed;
    }
    if (_outboxRefused) {
      _outboxRefused = false;
      _saveProblemChanged();
    }
    // A cell write that replaced a queued one already holds the older row.
    if (undo && !_baselineUndo[entryId]) _baselineUndo[entryId] = undo;
    if (options.entryId) _markPendingQueued(options.entryId);
    return pushed;
  }
  if (blockedOn.length) {
    console.warn(name + ' not sent: waits on a record with no server id yet (' + blockedOn.join(', ') + ')');
    return Promise.resolve({ data: null, error: { message: 'blocked on local id', blocked: true } });
  }
  var sb = getSupabase();
  if (!sb) return Promise.resolve({ data: null, error: null });
  if (options.entryId) _markPendingQueued(options.entryId);
  if (options.entryId && name === 'upsert_rubric') _sentDirect[options.entryId] = params;
  return _callRpcWithAuthGuard(name as RpcName, params, options) as Promise<QueueReply<N>>;
}

export function _rpcOrNoop(
  name: string,
  params: any, // any: as _writeRpc
  options?: any, // any: as _writeRpc
) {
  var sb = getSupabase();
  if (!sb || _isDemoSession()) return Promise.resolve({ data: null, error: null });
  var call = _isReadRpc(name)
    ? _callRpcWithAuthGuard(name as RpcName, params, options)
    : _writeRpc(name, params, options);
  return _trackWriteSync(
    name,
    call.then(function (res: RpcResult<RpcName>) {
      if (res.error && !res.error.handledSessionExpired) {
        if (_isMissingRpcError(res.error)) _reportMissingRpc(name, res.error);
        else console.warn(name + ' failed:', res.error);
      }
      return res;
    }),
  );
}

/* Demo Mode (loadSeedIfNeeded, applyDemoStudentPage, resetDemoData, leaveDemoMode and the rest)
   is in shared/data-demo.js, which loads just after this file. */

/* Report a Problem (teacher/ui.js): one report to submit_support_report
   (migrations/20261105_support_report.sql). It goes through the outbox like
   every write (and counts on the sync dot until it lands), so a report
   written offline is sent when the device is back online. The fields are the teacher's text and what the form shows as
   attached: the page's name, the build and the browser. Never student data. */
export const submitSupportReport = function (
  report: { page?: string; message?: string; browser?: string; appVersion?: string } | null | undefined,
) {
  report = report || {};
  return _rpcOrNoop('submit_support_report', {
    p_page: String(report.page || '').slice(0, 200),
    p_message: String(report.message || '').slice(0, 5000),
    p_browser: report.browser ? String(report.browser).slice(0, 300) : null,
    p_app_version: report.appVersion ? String(report.appVersion).slice(0, 100) : null,
  });
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _outbox,
  submitSupportReport,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _callRpcWithAuthGuard: {
    get: () => _callRpcWithAuthGuard,
    // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
    set: value => (_callRpcWithAuthGuard = value),
    configurable: true,
  },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _writesEnabled: { get: () => _writesEnabled, set: value => (_writesEnabled = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _isDemoSession: { get: () => _isDemoSession, set: value => (_isDemoSession = value), configurable: true },
  _outboxConfigured: { get: () => _outboxConfigured, set: value => (_outboxConfigured = value) },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _writeRpc: { get: () => _writeRpc, set: value => (_writeRpc = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  _rpcOrNoop: { get: () => _rpcOrNoop, set: value => (_rpcOrNoop = value), configurable: true },
});
