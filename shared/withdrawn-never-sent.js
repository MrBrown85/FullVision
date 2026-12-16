// @ts-check
import { getWithdrawnStudents, reenrolStudent, withdrawStudent, _studentWriteId } from './data-withdrawn.js';

/* withdrawn-never-sent.js — a student withdrawn before they ever reached the server (the server move, step 5b).
   Their entry is the only copy of them and of their marks: a class made
   offline sends nothing for its Withdrawn list, and a student whose own
   save was refused has no id to withdraw by. One who holds work is sent as
   a withdrawn student, in three steps: re-enrol (the roster save creates
   them, each record's own save sends it), wait until the roster save has
   put the create in the outbox, then withdraw again, which queues
   withdraw_student behind the create. The roster save reads the roster
   when its turn comes, so withdrawing in the same turn sends nothing.
   Between the steps no page draws: the wait is for this device's own
   queue, never the server. One with no work stays on this device only. */
/** @param {Record<string, any>} [records] */
function _holdsWork(records) {
  return Object.keys(records || {}).some(function (field) {
    const v = /** @type {Record<string, any>} */ (records)[field];
    return v && typeof v === 'object' ? Object.keys(v).length > 0 : typeof v === 'string' ? !!v.trim() : !!v;
  });
}

/* Step 1. In a class with no server id yet this only puts them back, and
   the class's move sends them with everyone else. Returns their ids. */
/** @param {string} cid @returns {string[]} */
function _reenrolNeverSent(cid) {
  const ids = getWithdrawnStudents(cid)
    .filter(
      (/** @type {any} */ w) =>
        w && w.student && w.student.id && !_studentWriteId(cid, w.student.id) && _holdsWork(w.records),
    )
    .map((/** @type {any} */ w) => w.student.id);
  ids.forEach((/** @type {string} */ sid) => reenrolStudent(cid, sid));
  return ids;
}

/* Steps 2 and 3. A student whose create is not in the outbox (it was
   refused) stays re-enrolled: withdrawn, nothing would ever send them. */
/** @param {string} cid @param {string[]} ids */
async function _withdrawOnceQueued(cid, ids) {
  if (!ids.length) return;
  await /** @type {Record<string, Promise<unknown>>} */ (_studentDispatchQueue)[cid];
  ids.forEach(function (sid) {
    const rec = _pendingCreateFor('student', sid);
    if (rec && rec.queued) withdrawStudent(cid, sid);
    else console.warn('A withdrawn student could not be sent and stays on the roster:', sid);
  });
}

/* A class made on this device has reached the server: step 1 under its old id, so the move (shared/data.js,
   _moveCourseDataLocalToCanonical) sends them with the class, then steps 2 and 3 under the server's. */
/** @param {string} localId @param {string} canonicalId @param {(from: string, to: string) => void} move */
export function _moveWithNeverSent(localId, canonicalId, move) {
  const back = _reenrolNeverSent(localId);
  move(localId, canonicalId);
  _withdrawOnceQueued(canonicalId, back).catch(e => console.warn('Sending a withdrawn student failed:', e));
}

/* At a class load, for a class the server has, with nothing waiting to be
   sent: the three steps, and the saves a re-enrol does not make. */
/** @param {string} cid */
export function _sendWithdrawnNeverSent(cid) {
  if (!_writesEnabled() || !_isUuid(cid) || _hasUnsentWrites() || !_hasServerState('students', cid)) return;
  const ids = _reenrolNeverSent(cid);
  if (!ids.length) return;
  const of = function (/** @type {Record<string, any>} */ all) {
    /** @type {Record<string, any>} */
    const mine = {};
    ids.forEach(sid => all && all[sid] !== undefined && (mine[sid] = all[sid]));
    return mine;
  };
  saveAssignmentStatuses(cid, getAssignmentStatuses(cid));
  saveNotes(cid, getNotes(cid));
  StudentRecordsSync.replay(cid, {
    goals: of(getGoals(cid)),
    reflections: of(getReflections(cid)),
    coreSelf: of(getCoreSelf(cid)),
    flags: of(getFlags(cid)),
    termRatings: of(getTermRatings(cid)),
  });
  return _withdrawOnceQueued(cid, ids).catch(e => console.warn('Sending a withdrawn student failed:', e));
}
