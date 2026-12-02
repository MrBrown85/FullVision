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
   WorkKinds.KINDS        the five names, in the card's order.

   Used by shared/data-student-work.js, which is at its size limit, so its
   part of the rule is here: workKindsStored (getAssessmentStudentWork),
   workKindsNone, workKindsRow and workKindsRecKeys (saveAssessmentStudentWork)
   and workKindsEntries (getStudentWork). Loaded before it. The pure part
   (WorkKinds) names nothing of the data layer, so a page without it can load
   this file too. */

var WORK_KINDS = ['photos', 'files', 'writing', 'recording', 'link'];

/**
 * The five kinds a piece takes, from its Student Work answers, as the server's public._work_takes reads its row.
 * @param {Record<string, any> | null | undefined} w
 * @returns {{ photos: boolean, files: boolean, writing: boolean, recording: boolean, link: boolean }}
 */
function workKindsOf(w) {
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
function workKindsAnyOn(kinds) {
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
function workKindsStored(out) {
  /** @type {Record<string, any>} */ (out).takes_photos = out.takes_photos !== false;
  /** @type {Record<string, any>} */ (out).takes_writing = out.takes_writing !== false;
  return out;
}

/**
 * Whether this class's saves may name the kinds: Demo Mode always; signed in, once the server's own row for the
 * piece carries takes_photos (a server from before 2026120205 refuses a key it does not know, and the whole save
 * with it).
 * @param {string} cid @param {string} aid @returns {boolean}
 */
function workKindsKnown(cid, aid) {
  if (_isDemoSession()) return true;
  var ix = _workIndexOf(cid, true);
  var own = ix && ix.settings.get(aid);
  return !!own && 'takes_photos' in own;
}

/**
 * The piece as a save of `w` would leave it: the form's answers over what is stored, for the keys the save sends.
 * @param {string} cid @param {string} aid @param {Record<string, any>} w @param {Record<string, any>} now
 * @returns {Record<string, any>}
 */
function workKindsAfter(cid, aid, w, now) {
  var known = workKindsKnown(cid, aid);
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
function workKindsNone(cid, aid, w) {
  if (w.students_send !== 'photos' && w.students_send !== 'photos_files') return false;
  var after = workKindsAfter(cid, aid, w, getAssessmentStudentWork(cid, aid, true));
  return !workKindsAnyOn(workKindsOf(after));
}

/**
 * `row` (what saveAssessmentStudentWork keeps or sends) with the kinds added. Photos and Text Editor: the form's
 * answer when it gave one and the server knows the key, else what is stored. Signed in with a server that knows
 * them, Recording and Link too, so all five ticks go in one save (set_assessment_student_work): as two calls,
 * turning Photos off and Recording on would be refused or not by which landed first.
 * @param {string} cid @param {string} aid @param {Record<string, any>} w the form's answers
 * @param {Record<string, any>} now what is stored @param {Record<string, any>} row
 * @returns {Record<string, any>}
 */
function workKindsRow(cid, aid, w, now, row) {
  var after = workKindsAfter(cid, aid, w, now);
  row.takes_photos = after.takes_photos;
  row.takes_writing = after.takes_writing;
  if (!_isDemoSession() && workKindsKnown(cid, aid)) {
    if ('takes_recording' in w) row.takes_recording = after.takes_recording;
    if ('takes_link' in w) row.takes_link = after.takes_link;
  }
  return row;
}

/**
 * The form's recording and group keys for the row (teacher/assign-form-rec.js's rowKeys: Demo Mode keeps them in
 * the row; signed in they go through set_assessment_recording). The two that `row` already holds (Recording and
 * Link, above) are left out, so each is sent once.
 * @param {string} cid @param {string} aid @param {Record<string, any>} w @param {Record<string, any>} now
 * @param {Record<string, any>} row @returns {Record<string, any>}
 */
function workKindsRecKeys(cid, aid, w, now, row) {
  var form = /** @type {any} */ (window).AssignFormRec;
  if (!form) return {};
  var left = Object.assign({}, w);
  if (!_isDemoSession()) {
    if ('takes_recording' in row) delete left.takes_recording;
    if ('takes_link' in row) delete left.takes_link;
  }
  return form.rowKeys(left, now, _isDemoSession(), cid, aid);
}

/**
 * getStudentWork's pieces, each with `takes`: the five kinds, as the student page's read (student_submit.work)
 * carries them beside students_send.
 * @template {{ id: string }} T
 * @param {string} cid @param {T[]} entries @returns {(T & { takes: ReturnType<typeof workKindsOf> })[]}
 */
function workKindsEntries(cid, entries) {
  return entries.map(function (e) {
    return Object.assign(e, { takes: workKindsOf(getAssessmentStudentWork(cid, e.id)) });
  });
}

/** @type {any} */ (window).WorkKinds = { KINDS: WORK_KINDS.slice(), of: workKindsOf, anyOn: workKindsAnyOn };
