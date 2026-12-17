// @ts-check
/* data-take-back.js — Take Back a returned grade (docs/plans/take-back-return-plan.md; the server's side is
   migrations/2026121701_take_back_return.sql). The teacher takes back a piece they returned: the student stops seeing
   its grade and feedback until the next Return, which shows the grade taken back as its Before. The teacher's grade is
   not touched and shows as a draft (To Return). Only in a class that holds grades (Student Page on, When I Return
   Them); never on DIBELS.

   The row changes on this device at once (GradeState.afterTakeBack); a signed-in class sends take_back_return, one
   student to a call, so the outbox files it under the cell's key (cell:<student>:<piece>, shared/offline-queue.js) and
   it goes in order with that cell's saves and Returns. It carries its age (shared/change-age.js), so the newer of a
   Take Back and a Return wins whichever device reaches the server last. This file keeps its own record of each Take
   Back on its way (_takenBackHere), apart from a Return's (_returnedHere), and a refused one puts back only its own
   change, and only while the row is still as it left it. Failures show on the sync dot only (CLAUDE.md rule 5).

   An open revision on the piece is cancelled with it, as Take Back on the revision does; pages already sent stay
   handed in. Signed in, the server cancels it in the same call; until the call lands, _fbRevisions shows it cancelled
   from the queued call (takeBackCancels). */
import {
  _classOfAssessment,
  _convergeOnServer,
  _gradeStateFailed,
  _saveGradeReturns,
  getReturnSettings,
} from './data-draft-returned.js';
import { _fbChanged, _fbOn, _fbServer, refreshCourseFeedback } from './data-feedback-live.js';
import { _studentFeedbackDraft, _studentFeedbackWrite } from './data-markup.js';
import { _revisionOpen, _revisionWorking } from './data-revisions.js';
import { takeBackCancels } from './take-back-match.js';

/** Each Take Back this page sent and the server has not answered: 'cid:aid:sid' → the row before and after it.
 * @type {Record<string, { was: B20GradeRow | null, now: B20GradeRow | null }>} */
export const _takenBackHere = {};

/** True when the class can take back grades on piece `aid`: it holds grades, and the piece is not DIBELS.
 * @param {string} cid @param {string} aid @returns {boolean} */
export function takeBackOffered(cid, aid) {
  const a = cid ? _assessmentById(cid, aid) : null;
  return !!a && !isDibelsScored(a) && GradeState.holds(getReturnSettings(cid));
}

/** True when the student has been given the piece and it can be taken back: a returned row (a draft over a returned
 * grade too), or a grade with no row, which was returned before the rule was kept. Missing and Excused included.
 * @param {string} cid @param {string} sid @param {string} aid @returns {boolean} */
export function canTakeBack(cid, sid, aid) {
  if (!takeBackOffered(cid, aid)) return false;
  const row = getGradeReturn(cid, sid, aid);
  if (row) return !!row.returned_at;
  return GradeState.stateOf(cid, sid, aid) === GradeState.RETURNED;
}

/** Who of `studentIds` can be taken back on `aid`, in the order given.
 * @param {string} cid @param {string} aid @param {string[]} studentIds @returns {string[]} */
export function takeBackIds(cid, aid, studentIds) {
  return (studentIds || []).filter((sid, i, all) => all.indexOf(sid) === i && canTakeBack(cid, sid, aid));
}

/** True when the student's piece is taken back and waits for a Return: the student is sent none of it.
 * @param {string} cid @param {string} sid @param {string} aid @returns {boolean} */
export function isTakenBack(cid, sid, aid) {
  const row = getGradeReturn(cid, sid, aid);
  return !!(row && row.taken_back_at);
}

/** Take Back: `studentIds` (one id or a list) stop seeing piece `aid` until the next Return. Students who cannot be
 * taken back are skipped. Answers as the server does: { taken_back, enrollment_ids, taken_back_at }. Never throws: a
 * failure is reported and the answer is that nothing was taken back.
 * @param {string} cid @param {string} aid @param {string | string[]} studentIds */
export function takeBackReturn(cid, aid, studentIds) {
  const ids = Array.isArray(studentIds) ? studentIds : studentIds ? [studentIds] : [];
  try {
    return _takeBack(cid, aid, takeBackIds(cid, aid, ids));
  } catch (e) {
    _gradeStateFailed('taking back returned grades', e);
    return { taken_back: 0, enrollment_ids: [], taken_back_at: null };
  }
}

/** @param {string} cid @param {string} aid @param {string[]} ids */
function _takeBack(cid, aid, ids) {
  if (!ids.length) return { taken_back: 0, enrollment_ids: [], taken_back_at: null };
  const at = new Date().toISOString();
  const rows = getGradeReturns(cid);
  /** @type {Record<string, B20GradeRow>} */
  const was = rows[aid] || {};
  const of = Object.assign({}, was);
  ids.forEach(sid => {
    const kept = GradeState.afterTakeBack(of[sid] || null, _revisionWorking(cid, sid, aid), at);
    if (kept) of[sid] = /** @type {B20GradeRow} */ (kept);
    else delete of[sid];
  });
  const out = Object.assign({}, rows);
  if (Object.keys(of).length) out[aid] = of;
  else delete out[aid];
  _saveGradeReturns(cid, out);
  if (_isDemoSession()) ids.forEach(sid => _cancelOpenRevisionHere(cid, sid, aid, at));
  _sendTakeBacks(cid, aid, ids, was, of);
  return { taken_back: ids.length, enrollment_ids: ids.slice(), taken_back_at: at };
}

/* Demo Mode: an open revision is cancelled, as cancelRevision cancels one (a hidden grade is not returned, so there
   is none to give back here). */
/** @param {string} cid @param {string} sid @param {string} aid @param {string} at */
function _cancelOpenRevisionHere(cid, sid, aid, at) {
  const open = _revisionOpen(cid, sid, aid);
  if (!open) return;
  const draft = _studentFeedbackDraft(cid);
  const r = draft.revisions[open.id];
  if (!r) return;
  Object.assign(r, { cancelled_at: at, updated_at: at });
  _studentFeedbackWrite(cid, draft);
}

/* A signed-in teacher's Take Back, sent: take_back_return, one student to a call, each with its own key. A call the
   outbox has no room for puts the row back at once; one the server refuses is put back from the outbox's own event
   (_onTakeBackEvent), which also runs after a reload. */
/** @param {string} cid @param {string} aid @param {string[]} sids
 * @param {Record<string, B20GradeRow>} was @param {Record<string, B20GradeRow>} now */
function _sendTakeBacks(cid, aid, sids, was, now) {
  if (!_writesEnabled() || !_isSendableId(aid)) return;
  _listen();
  sids.forEach(sid => {
    if (!_isSendableId(sid)) return;
    const key = cid + ':' + aid + ':' + sid;
    _takenBackHere[key] = { was: was[sid] || null, now: now[sid] || null };
    const body = { p_assessment_id: aid, p_enrollment_ids: [sid], p_idempotency_key: _newEntryId() };
    const sent = _writeRpc('take_back_return', body);
    if (sent && sent.refused) {
      _untakeBack(cid, aid, sid);
      _convergeOnServer(cid);
    }
    _fbChanged(cid);
    _trackPendingSync(
      Promise.resolve(sent).then(res => {
        const error = res && res.error;
        if (error && !error.refused && !error.handledSessionExpired) console.warn('take_back_return failed:', error);
        if (!error) {
          delete _takenBackHere[key];
          _takeBackLanded(cid, aid, sid);
        }
        _refreshGradeReturnsSoon(cid);
      }),
    );
  });
}

/* The server took it back and cancelled the student's open revision with it: the cached list says so at once, so
   the revision does not show open again between the call landing and the next read. */
/** @param {string} cid @param {string} aid @param {string} sid */
function _takeBackLanded(cid, aid, sid) {
  if (!_fbOn(cid)) return;
  const at = new Date().toISOString();
  ((_fbServer[cid] && _fbServer[cid].revisions) || []).forEach(r => {
    const x = /** @type {RevisionRequest} */ (r);
    if (takeBackCancels(x, { p_assessment_id: aid, p_enrollment_ids: [sid] })) {
      Object.assign(x, { state: 'cancelled', closed_at: at, updated_at: at });
    }
  });
  _fbChanged(cid);
  refreshCourseFeedback(cid, { force: true });
}

/** The outbox this file listens to: a refused Take Back is put right from the outbox's own event, in every tab and
 * after a reload. Checked at each send, since the outbox can be made again. @type {unknown} */
let _listening = null;
function _listen() {
  const q = /** @type {{ subscribe?: (fn: (evt: any) => void) => unknown } | undefined} */ (window.v2Queue);
  if (!q || _listening === q || typeof q.subscribe !== 'function') return;
  _listening = q;
  q.subscribe(_onTakeBackEvent);
}

/** The outbox refused a Take Back for good (a dead letter: the server said not_holding, or no such piece): the row
 * goes back to Returned and the class is read again. @param {{ kind?: string, meta?: any }} evt */
export function _onTakeBackEvent(evt) {
  const meta = evt && evt.meta;
  if (!meta || evt.kind !== 'flush:dead-letter' || meta.endpoint !== 'take_back_return') return;
  const p = meta.payload || {};
  const cid = _classOfAssessment(p.p_assessment_id);
  if (!cid) return;
  let back = false;
  (Array.isArray(p.p_enrollment_ids) ? p.p_enrollment_ids : []).forEach((/** @type {string} */ sid) => {
    if (_untakeBack(cid, p.p_assessment_id, sid)) back = true;
  });
  if (back) _invalidateAndRerender();
  _convergeOnServer(cid);
}
_listen();

/** A Take Back was not made (the outbox had no room, or the server refused it): the row goes back to what it was,
 * unless something has changed it since. With no record of it (a reload came between), the next read of the
 * server's rows puts it right. True when the row was put back.
 * @param {string | null} cid @param {string} aid @param {string} sid @returns {boolean} */
export function _untakeBack(cid, aid, sid) {
  try {
    const key = cid + ':' + aid + ':' + sid;
    const made = _takenBackHere[key];
    delete _takenBackHere[key];
    if (!made || !cid) return false;
    const rows = getGradeReturns(cid);
    const at = (rows[aid] || {})[sid] || null;
    if (JSON.stringify(at) !== JSON.stringify(made.now)) return false;
    const out = Object.assign({}, rows);
    out[aid] = Object.assign({}, out[aid]);
    if (made.was) out[aid][sid] = made.was;
    else delete out[aid][sid];
    if (!Object.keys(out[aid]).length) delete out[aid];
    _saveGradeReturns(cid, out);
    return true;
  } catch (e) {
    _gradeStateFailed('putting back a grade that could not be taken back', e);
    return false;
  }
}
