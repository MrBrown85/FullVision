// @ts-check
/* data-bank-review.js — Suggested for Your Bank, on the device and on the server
   (migrations/2026121604_bank_offer_and_review.sql): the sentences offered from each approved comment, the
   teacher's Keep or Skip on each, and the sheet's status, so the same sheet is offered with the same answers on
   every device and Done is done everywhere. teacher/comment-personal.js draws the sheet and calls this.

   The device's copy is gb-bank-suggest:<class>:<report> ({ by: { student: { name, items } },
   decided: { "student:item": "kept" | "skipped" }, status, done }); Demo Mode's is gb-bank-suggest-demo:, and is
   sent nowhere. */
import { OLDEST, firstSend, readPart, sendChange, writeWaits } from './server-copy.js';

const WRITES = ['set_bank_offer', 'set_bank_answer', 'set_bank_review_status'];
/** @param {string} cid @param {string} termId */
const _key = (cid, termId) => (_demo() ? 'gb-bank-suggest-demo:' : 'gb-bank-suggest:') + cid + ':' + termId;
/** @type {Record<string, Promise<void> | number>} class and report: the read in the air, or when it ended */
const _reads = {};

/** @param {string} key @param {CpState} st */
function _keepSheet(key, st) {
  try {
    localStorage.setItem(key, JSON.stringify(st));
  } catch (e) {
    /* the device copy is a convenience; the server row is the record */
  }
}
/** @param {string} termId @param {string} sid @param {{ name: string, items: any[] }} offer @param {string} [madeAt] */
function _sendOffer(termId, sid, offer, madeAt) {
  if (!_isSendableId(sid)) return;
  const params = { p_enrollment_id: sid, p_term_key: termId, p_student_name: offer.name, p_items: offer.items };
  sendChange('set_bank_offer', params, 'bank:' + sid + ':' + termId, madeAt);
}
/** @param {string} termId @param {string} key "student:item" @param {string} what @param {string} [madeAt] */
function _sendAnswer(termId, key, what, madeAt) {
  const at = key.lastIndexOf(':');
  const sid = key.slice(0, at);
  if (!_isSendableId(sid)) return;
  const params = { p_enrollment_id: sid, p_term_key: termId, p_item: Number(key.slice(at + 1)), p_answer: what };
  sendChange('set_bank_answer', params, 'bank:' + sid + ':' + termId, madeAt);
}
/** @param {string} cid @param {string} termId @param {string} status @param {string} [madeAt] */
function _sendStatus(cid, termId, status, madeAt) {
  if (!_isUuid(cid)) return;
  const params = { p_course_id: cid, p_term_key: termId, p_status: status };
  sendChange('set_bank_review_status', params, 'bank:' + cid + ':' + termId, madeAt);
}

export const BankReview = {
  /** @param {string} cid @param {string} termId @returns {CpState} */
  sheetState(cid, termId) {
    let st = _safeParseLS(_key(cid, termId), null);
    if (!st || typeof st !== 'object') st = {};
    st.by = st.by || {};
    st.decided = st.decided || {};
    return st;
  },
  /** A comment was approved: its sentences, offered.
   * @param {string} cid @param {string} termId @param {string} sid @param {string} name @param {any[]} items */
  noteOffer(cid, termId, sid, name, items) {
    const st = BankReview.sheetState(cid, termId);
    st.by[sid] = { name, items };
    _keepSheet(_key(cid, termId), st);
    _sendOffer(termId, sid, st.by[sid]);
  },
  /** Keep or Skip on one sentence. @param {string} cid @param {string} termId @param {string} key @param {string} what */
  noteAnswer(cid, termId, key, what) {
    const st = BankReview.sheetState(cid, termId);
    st.decided[key] = what;
    _keepSheet(_key(cid, termId), st);
    _sendAnswer(termId, key, what);
  },
  /** Later or Done. Done stays done. @param {string} cid @param {string} termId @param {string} status */
  noteStatus(cid, termId, status) {
    const st = BankReview.sheetState(cid, termId);
    st.status = status;
    if (status === 'done') st.done = true;
    _keepSheet(_key(cid, termId), st);
    _sendStatus(cid, termId, status);
  },

  /** Brings the server's sheet to this device, unless one of its writes is still waiting. The first read of a
   * class and report on this device first sends what the answer lacks: each student's offer, each answer, the status.
   * What is under a student with no server id cannot be matched to anyone there: it is not sent, and stays.
   * @param {string} cid @param {string} termId */
  async readSheet(cid, termId) {
    const server = _isUuid(cid) && (await readPart('list_bank_review', { p_course_id: cid, p_term_key: termId }));
    if (!server || !server.by || !server.decided) return;
    const st = BankReview.sheetState(cid, termId);
    if (firstSend(cid + ':bank:' + termId)) {
      Object.keys(st.by).forEach(sid => server.by[sid] || _sendOffer(termId, sid, st.by[sid], OLDEST));
      Object.keys(st.decided).forEach(k => server.decided[k] || _sendAnswer(termId, k, st.decided[k], OLDEST));
      if (st.done && !server.done) _sendStatus(cid, termId, 'done', OLDEST);
      if (st.status === 'later' && !server.status) _sendStatus(cid, termId, 'later', OLDEST);
    }
    const _ofThisSheet = (/** @type {Record<string, any>} */ p) =>
      p.p_course_id === cid || (p.p_term_key === termId && !!p.p_enrollment_id);
    if (writeWaits(WRITES, _ofThisSheet)) return;
    Object.keys(st.by).forEach(sid => _isUuid(sid) || (server.by[sid] = st.by[sid]));
    Object.keys(st.decided).forEach(
      k => _isUuid(k.slice(0, k.lastIndexOf(':'))) || (server.decided[k] = st.decided[k]),
    );
    /** @type {CpState} */
    const next = { by: server.by, decided: server.decided };
    if (server.status) next.status = server.status;
    if (server.done) next.done = true;
    _keepSheet(_key(cid, termId), next);
  },

  /** Runs `then` once this page has the server's sheet for the class and report: at once in Demo Mode and within
   * a minute of the last read, otherwise after a read has answered or failed, if the page is still where it was.
   * @param {string} cid @param {string} termId @param {() => void} then */
  whenRead(cid, termId, then) {
    const k = cid + '|' + termId;
    const at = location.hash;
    const last = _reads[k];
    if (!_useSupabase || _demo() || !_isUuid(cid) || (typeof last === 'number' && Date.now() - last < 60000)) {
      return then();
    }
    const read = typeof last === 'object' ? last : (_reads[k] = BankReview.readSheet(cid, termId));
    const _afterRead = () => {
      if (_reads[k] === read) _reads[k] = Date.now();
      if (location.hash === at) then();
    };
    read.then(_afterRead, _afterRead);
  },
};

/* A student made offline got their server id: every report of the class names them by the new one. */
/** @param {Event} e */
export function _bankReviewRekeyed(e) {
  const d = /** @type {CustomEvent} */ (e).detail || {};
  if (d.kind !== 'student') return;
  const start = _key(d.cid, '');
  for (let i = 0; i < localStorage.length; i++) {
    const name = localStorage.key(i) || '';
    if (!name.startsWith(start)) continue;
    const st = BankReview.sheetState(d.cid, name.slice(start.length));
    /** @param {Record<string, any>} map @param {string} from @param {string} to */
    const _rekeyIn = (map, from, to) => {
      if (from in map) ((map[to] = map[from]), delete map[from]);
    };
    _rekeyIn(st.by, d.from, d.to);
    Object.keys(st.decided).forEach(
      k => k.startsWith(d.from + ':') && _rekeyIn(st.decided, k, d.to + k.slice(d.from.length)),
    );
    _keepSheet(name, st);
  }
}
document.addEventListener('fv:id-rekeyed', _bankReviewRekeyed);
