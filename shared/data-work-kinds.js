// @ts-check
/* shared/data-work-kinds.js: the five kinds of work a piece takes.

   The Student Work card's "What Can They Send?" is five ticks: Photos, Files,
   Text Editor, Recording, Link (docs/plans/student-work-card-plan.md, "Data").
   Each is one answer in a piece's Student Work settings, read here the way the
   server reads it (public._work_takes, migrations/2026120205_work_kinds.sql),
   so the form, Demo Mode and the teacher's view of the student page agree with
   what a student's send is held to:

     photos     takes_photos, on unless stored off
     files      students_send is 'photos_files' ('photos' means no files)
     writing    takes_writing, on unless stored off
     recording  takes_recording
     link       takes_link, with or without a recording

   A piece that takes no work (students_send 'nothing') takes none of them;
   its ticks stay as stored, so No and then Yes brings back every one but
   Files, which is the Yes itself. A piece that takes work takes at least one:
   the server refuses a save that leaves none, and so does workKindsNone here,
   before anything is sent.

   WorkKinds.of(w)        { photos, files, writing, recording, link } from a
                          piece's answers (getAssessmentStudentWork's shape).
   WorkKinds.anyOn(kinds) whether one of the five is on.
   WorkKinds.known(cid)   whether a save for this class may name the kinds:
                          Demo Mode always; signed in, once the server has
                          shown it keeps them (its list of the class's work
                          says work_kinds, or a row carries takes_photos),
                          with or without a piece in the class. False until
                          that list has been read in this page load. The form
                          asks this each time it draws, before it lets Photos
                          or Text Editor be turned off, or a Link stand
                          without a Recording. getAssessmentStudentWork cannot
                          say: it adds both keys when they are absent.
   WorkKinds.KINDS        the five names, in the card's order.

   Used by shared/data-student-work.js, which is at its size limit, so its
   part of the rule is here: workKindsStored (getAssessmentStudentWork),
   workKindsNone and workKindsInto (saveAssessmentStudentWork) and
   workKindsEntries (getStudentWork). Loaded before it. WorkKinds.of and
   anyOn name nothing of the data layer, so a page without it can load this
   file too. */

export var WORK_KINDS = ['photos', 'files', 'writing', 'recording', 'link'];

/**
 * The five kinds a piece takes, from its Student Work answers, as the server's public._work_takes reads its row.
 * @param {Record<string, any> | null | undefined} w
 * @returns {{ photos: boolean, files: boolean, writing: boolean, recording: boolean, link: boolean }}
 */
export function workKindsOf(w) {
  var s = w || {};
  var on = s.students_send === 'photos' || s.students_send === 'photos_files';
  return {
    photos: on && s.takes_photos !== false,
    files: s.students_send === 'photos_files',
    writing: on && s.takes_writing !== false,
    recording: on && s.takes_recording === true,
    link: on && s.takes_link === true,
  };
}

/** Whether one of the five kinds is on. @param {Record<string, any> | null | undefined} kinds @returns {boolean} */
export function workKindsAnyOn(kinds) {
  var k = kinds || {};
  return WORK_KINDS.some(function (name) {
    return k[name] === true;
  });
}

/**
 * A piece's stored answers with Photos and Text Editor added: on unless stored off (Demo Mode's sample rows and a
 * server from before 2026120205 hold neither). Changed and given back.
 * @template {Record<string, any>} T
 * @param {T} out @returns {T}
 */
export function workKindsStored(out) {
  /** @type {Record<string, any>} */ (out).takes_photos = out.takes_photos !== false;
  /** @type {Record<string, any>} */ (out).takes_writing = out.takes_writing !== false;
  return out;
}

/**
 * Whether this class's saves may name the kinds: Demo Mode always; signed in, only once the server has shown that
 * it keeps them. Its list of the class's work says so (work_kinds, from 2026120205 on, whether or not the class
 * has a piece yet), and so does any of its rows that carries takes_photos. A server from before then shows
 * neither, and is never sent a key it would refuse (it refuses the whole save with it). False until the class's
 * list has been read from the server in this page load.
 * @param {string} cid @returns {boolean}
 */
export function workKindsKnown(cid) {
  if (_isDemoSession()) return true;
  var srv = /** @type {Record<string, any>} */ (_workServer)[cid];
  if (!srv) return false;
  var rows = Array.isArray(srv.assessments) ? srv.assessments : [];
  return (
    srv.work_kinds === true ||
    rows.some(function (/** @type {any} */ r) {
      return !!r && 'takes_photos' in r;
    })
  );
}

/**
 * The piece as a save of `w` would leave it: the form's answers over what is stored, for the keys the save sends.
 * @param {string} cid @param {Record<string, any>} w @param {Record<string, any>} now
 * @returns {Record<string, any>}
 */
export function workKindsAfter(cid, w, now) {
  var known = workKindsKnown(cid);
  var pick = function (/** @type {string} */ k, /** @type {boolean} */ may) {
    return may && k in w ? w[k] : now[k];
  };
  return {
    students_send: w.students_send,
    takes_photos: pick('takes_photos', known) !== false,
    takes_writing: pick('takes_writing', known) !== false,
    takes_recording: pick('takes_recording', true) === true,
    takes_link: pick('takes_link', true) === true,
  };
}

/**
 * Whether a save of `w` would leave a piece that takes work with no kind on. The server refuses that save (22023);
 * saveAssessmentStudentWork refuses it first, so nothing is queued that can only fail.
 * @param {string} cid @param {string} aid @param {Record<string, any>} w @returns {boolean}
 */
export function workKindsNone(cid, aid, w) {
  if (w.students_send !== 'photos' && w.students_send !== 'photos_files') return false;
  return !workKindsAnyOn(workKindsOf(workKindsAfter(cid, w, getAssessmentStudentWork(cid, aid, true))));
}

/**
 * `row` (what saveAssessmentStudentWork keeps or sends) with the form's recording and group keys and the kinds
 * added. Changed and given back.
 *
 * The recording and group keys are teacher/assign-form-rec.js's (rowKeys): Demo Mode keeps them in the row; signed
 * in they go through set_assessment_recording. Photos and Text Editor are the form's answer when it gave one and
 * the server knows the key, else what is stored, whatever rowKeys made of them. Signed in with a server that knows
 * them, Recording and Link go in the row too and are kept from rowKeys, so all five ticks land in one save
 * (set_assessment_student_work): as two calls, turning Photos off and Recording on would be refused or not by
 * which landed first.
 * @param {string} cid @param {string} aid @param {Record<string, any>} w the form's answers
 * @param {Record<string, any>} now what is stored @param {Record<string, any>} row
 * @returns {Record<string, any>}
 */
export function workKindsInto(cid, aid, w, now, row) {
  var demo = _isDemoSession();
  var after = workKindsAfter(cid, w, now);
  var together = !demo && workKindsKnown(cid);
  var left = Object.assign({}, w);
  delete left.takes_photos;
  delete left.takes_writing;
  if (together) {
    delete left.takes_recording;
    delete left.takes_link;
  }
  var form = /** @type {any} */ (window).AssignFormRec;
  if (form) Object.assign(row, form.rowKeys(left, now, demo, cid, aid));
  row.takes_photos = after.takes_photos;
  row.takes_writing = after.takes_writing;
  // A tick the form holds as the piece already does is left as stored, so only a change is sent.
  ['takes_recording', 'takes_link'].forEach(function (k) {
    if (together && k in w) row[k] = after[k] === (now[k] === true) ? now[k] : after[k];
  });
  return row;
}

/**
 * getStudentWork's pieces, each with `takes`: the five kinds, as the student page's read (student_submit.work)
 * carries them beside students_send.
 * @template {{ id: string }} T
 * @param {string} cid @param {T[]} entries @returns {(T & { takes: ReturnType<typeof workKindsOf> })[]}
 */
export function workKindsEntries(cid, entries) {
  return entries.map(function (e) {
    return Object.assign(e, { takes: workKindsOf(getAssessmentStudentWork(cid, e.id)) });
  });
}

export const WorkKinds = {
  KINDS: WORK_KINDS.slice(),
  of: workKindsOf,
  anyOn: workKindsAnyOn,
  known: workKindsKnown,
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  WORK_KINDS,
  workKindsOf,
  workKindsAnyOn,
  workKindsStored,
  workKindsKnown,
  workKindsAfter,
  workKindsNone,
  workKindsInto,
  workKindsEntries,
  WorkKinds,
});
