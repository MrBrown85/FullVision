// @ts-check
/* data-list-saves.js — the saves of one list, each handed to the outbox when
   it is made. A plain script: it loads beside shared/data.js on every page
   that loads that.

   Units, the category list, rubrics and the learning map are each saved as a
   list, compared with a baseline: what the server holds, as far as this page
   knows. A save used to wait in memory for the one before it to land, so a
   second edit made while the first waited was not in the outbox until then,
   and a page closed first lost it (offline: Add Module, type its name, close
   the tab).

   Now every write of a save is in the outbox before the call that made the
   save returns (_runListSave). It can be, because a row whose create still
   waits is named by its local id (_createQueued, shared/data-map-helpers.js),
   and the outbox sends the writes to one record in order. The baseline moves
   when the save is handed over, to the list the server will hold once
   everything handed over has landed, so the next save sends only what
   changed since.

   If a save fails, the baseline goes back to what the earliest save that
   failed was made over (forgotten, when that was not known), so the next
   save sends again what did not land: what it did when saves waited for one
   another. That copy can name a row by a local id the server has since
   answered, so a save never deletes a row its own list still holds.

   With no outbox a save still waits for the one before it: a write that
   names a local id cannot be held then. */

/** @type {Record<string, { out: number, failed: number, turn: number }>} */
const _listSaves = {}; // 'field:cid' → saves not yet settled, the earliest turn that failed, the latest turn

/** @param {string} field @param {string} cid */
function _listSaveState(field, cid) {
  const key = field + ':' + cid;
  return _listSaves[key] || (_listSaves[key] = { out: 0, failed: 0, turn: 0 });
}

/**
 * Runs a list's save. With the outbox, now: `save` hands every write over
 * before its first await. The promise is done when this save and every one
 * before it has landed or failed, as `queues[cid]` always was.
 * @template T
 * @param {Record<string, Promise<any>>} queues
 * @param {string} cid
 * @param {() => T | Promise<T>} save
 * @returns {Promise<T>}
 */
function _runListSave(queues, cid, save) {
  const earlier = Promise.resolve(queues[cid]);
  if (_isDemoSession() || !_outbox()) return earlier.then(save);
  /** @type {Promise<T>} */
  let next;
  try {
    next = Promise.resolve(save());
  } catch (err) {
    next = Promise.reject(err);
  }
  const mine = () => next;
  return earlier.then(mine, mine);
}

/**
 * A save was handed over: `value` is the list the server will hold when it
 * has landed. Answers the save's turn.
 * @param {string} field
 * @param {string} cid
 * @param {unknown} value
 * @returns {number}
 */
function _listSaveHandedOver(field, cid, value) {
  const st = _listSaveState(field, cid);
  st.out += 1;
  st.turn += 1;
  _rememberServerState(field, cid, value);
  return st.turn;
}

/**
 * A handed-over save landed (`ok`) or failed. `before`: the baseline it was
 * made over, undefined when there was none. `own`: for a list saved whole,
 * the list that landed.
 * @param {string} field
 * @param {string} cid
 * @param {number} turn
 * @param {boolean} ok
 * @param {unknown} [before]
 * @param {unknown} [own]
 */
function _listSaveSettled(field, cid, turn, ok, before, own) {
  const st = _listSaveState(field, cid);
  if (!ok && (!st.failed || turn < st.failed)) {
    st.failed = turn;
    if (before !== undefined) _rememberServerState(field, cid, before);
    else if (_serverState[field]) delete _serverState[field][cid];
  } else if (ok && st.failed && own !== undefined) _rememberServerState(field, cid, own); // the server holds this list
  st.out = Math.max(0, st.out - 1);
  if (!st.out) st.failed = 0;
}

/**
 * Hands a save of rows over (_listSaveHandedOver) and settles it when its
 * writes have. Answers the save's turn once they have landed; throws what the
 * first to fail threw.
 * @param {string} field
 * @param {string} cid
 * @param {unknown} value the list the server will hold
 * @param {unknown} before the baseline the save was made over, undefined when there was none
 * @param {Promise<unknown>} writes
 * @returns {Promise<number>}
 */
function _listSaveSent(field, cid, value, before, writes) {
  const turn = _listSaveHandedOver(field, cid, value);
  return writes.then(
    function () {
      _listSaveSettled(field, cid, turn, true);
      return turn;
    },
    function (err) {
      _listSaveSettled(field, cid, turn, false, before);
      throw err;
    },
  );
}

/** Is the save with this turn the last of its list: none handed over after it, and none still on its way?
 * Only then is a copy read from the server everything this page has saved.
 * @param {string} field @param {string} cid @param {number} turn */
function _listSaveIsLast(field, cid, turn) {
  const st = _listSaveState(field, cid);
  return st.turn === turn && !st.out;
}

/* A rubric list as the server will hold it, for the baseline. upsert_rubric
   leaves out a competency the server does not have yet, and the rubric is
   sent again when that competency lands (_resendRubricLinks). The baseline
   leaves it out too: with it in, the re-key that follows would write the
   link into the baseline, and the rubric sent again would look unchanged. */
/**
 * @param {FvRubric[] | null | undefined} rubrics
 * @returns {FvRubric[]}
 */
function _rubricsAsSent(rubrics) {
  /** @type {FvRubric[]} */
  const out = _cloneValue(rubrics) || [];
  out.forEach(function (r) {
    if (r && Array.isArray(r.tagIds)) r.tagIds = r.tagIds.filter(_isUuid);
    ((r && r.criteria) || []).forEach(function (c) {
      if (c && Array.isArray(c.tagIds)) c.tagIds = c.tagIds.filter(_isUuid);
    });
  });
  return out;
}

/* ── A new criterion's id, read back by the next page ────────────────────
   upsert_rubric answers with the rubric's id only; a new criterion's or
   checkbox's id is read back from the rubric tables (_resolveRubricCriteria).
   A page that closes before the read returns leaves the record of the create
   with its entry gone, and maybe a later save of the rubric waiting in the
   outbox, naming the row by its local id. Forgetting the record, as for any
   record whose entry is gone, let that save go with the local id in it, which
   the server refuses. The next page keeps the record and does the read itself,
   when the outbox next starts to send (so, online). */
/** @type {Record<string, any>[]} */
const _readBacksOwed = [];
/** @type {(() => void) | null} */
let _readBackUnsubscribe = null;

/**
 * For a record whose entry has left the outbox (_prunePendingCreates).
 * @param {NonNullable<Window['v2Queue']>} q
 * @param {Record<string, any>} rec
 * @returns {boolean} keep the record: its id will be read back
 */
function _readBackOwed(q, rec) {
  if ((rec.kind !== 'criterion' && rec.kind !== 'check') || !rec.queued) return false;
  if (typeof q.subscribe !== 'function' || typeof q.deadLetter !== 'function') return false;
  // Its create is on the failed list: the server refused it, and there is no row.
  if (q.deadLetter().some(e => e && e.id === rec.entryId)) return false;
  _readBacksOwed.push(rec);
  if (!_readBackUnsubscribe) {
    _readBackUnsubscribe = q.subscribe(evt => {
      if (evt && evt.kind === 'flush:start') _readBackNow();
    });
  }
  return true;
}

function _readBackNow() {
  if (!_readBacksOwed.length || !navigator.onLine) return;
  const recs = _readBacksOwed.splice(0);
  if (_readBackUnsubscribe) _readBackUnsubscribe();
  _readBackUnsubscribe = null;
  /** @type {Record<string, Record<string, any>[]>} */
  const byRubric = {};
  recs.forEach(rec => {
    if (!_pendingCreateFor(rec.kind, rec.localId)) return; // another tab's read got there first
    // The rubric that holds the row, under its server id: the page before this one re-keyed it when the create landed.
    const rubric = /** @type {FvRubric[]} */ (getRubrics(rec.cid) || []).find(r =>
      ((r && r.criteria) || []).some(
        c => c && (c.id === rec.localId || (c.checks || []).some(check => check && check.id === rec.localId)),
      ),
    );
    rec._serverRubricId = rubric && _isUuid(rubric.id) ? rubric.id : _isUuid(rec.parent) ? rec.parent : null;
    const key = rec.cid + ' ' + rec._serverRubricId;
    (byRubric[key] = byRubric[key] || []).push(rec);
  });
  // No rubric found: nothing to pair with, and what waited on the row goes to the failed list.
  Object.keys(byRubric).forEach(key => _resolveRubricCriteria(byRubric[key]));
}
