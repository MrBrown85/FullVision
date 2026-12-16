// @ts-check
/* server-copy.js — what the three parts moved to the server in step 2 share (No School days, what Quiz Confirm
   wrote, Suggested for Your Bank; migrations/2026121602 to 2026121604): a keyed write through the outbox, a quiet
   read, "is a write of this kind waiting", and the note of a first send. Demo Mode sends and reads nothing: its
   copies stay under the same keys. */

/** The age a first send goes with: as old as the server counts (180 days), so it can never beat a change the
 * server already holds, an emptied row its lists leave out included. */
export const OLDEST = new Date(0).toISOString();

const WRITES = /^(set_no_school_day|note_quiz_written|set_bank_(offer|answer|review_status))$/;
/* Counts each of these writes as it is sent and as it lands: a read that overlapped either may not hold it. */
let _sends = 0;
let _heard = false;

/** One change, through the outbox, with its own idempotency key. Entries with the same `key` leave in order.
 * @param {string} name @param {Record<string, any>} params @param {string} key @param {string} [madeAt] */
export function sendChange(name, params, key, madeAt) {
  _sends++;
  const id = _newEntryId();
  const done = _writeRpc(name, Object.assign({}, params, { p_idempotency_key: id }), { entryId: id, key, madeAt });
  _trackPendingSync(done);
}

/** A list function's answer, or null: Demo Mode, offline, a failed read, or a change sent or landed while it was in
 * the air (the answer may not hold it). @param {string} name @param {Record<string, any>} params
 * @returns {Promise<Record<string, any> | null>} */
export async function readPart(name, params) {
  if (!_useSupabase || _isDemoSession() || !navigator.onLine) return null;
  if (!_heard && window.v2Queue) {
    _heard = true;
    window.v2Queue.subscribe(e => {
      if (e.kind === 'flush:success' && WRITES.test(e.meta?.endpoint || '')) _sends++;
    });
  }
  const before = _sends;
  try {
    const res = await _callRpcWithAuthGuard(name, params, { suppressSessionExpiredModal: true });
    return !res || res.error || before !== _sends ? null : _rpcObject(res.data) || {};
  } catch (e) {
    return null;
  }
}

/** Is a write of one of these kinds waiting in the outbox? A read does not replace the device's copy while one is.
 * @param {string[]} names @param {(payload: Record<string, any>) => boolean} mine */
export function writeWaits(names, mine) {
  const outbox = window.v2Queue;
  return (
    !!outbox &&
    names.some(name => outbox.queued(name).some((/** @type {{ payload: Record<string, any> }} */ e) => mine(e.payload)))
  );
}

/** True the first time it is asked for a part of a class on this device, and notes it (a view key).
 * @param {string} part `<class>:<part>` */
export function firstSend(part) {
  if (localStorage.getItem('fv-sent-up:' + part)) return false;
  _safeLSSet('fv-sent-up:' + part, '1');
  return true;
}
