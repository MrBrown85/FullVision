// @ts-check
/* assign-form-rec.js: New Assessment and Edit Assessment, the Student Work answers behind the five ticks, the
   recording's Maximum Length and the group switches (slice A7 of docs/plans/audio-submissions-plan.md, redrawn in
   docs/plans/student-work-card-plan.md). The rows are drawn by teacher/assign-form-card.js and
   teacher/assign-form-groups.js; this file seeds the answers from what a piece holds and says what a save sends.

   The recording keys are behind `recordings`, the group keys behind `workTogether`. With both flags off nothing here
   changes what is kept or sent. takes_photos and takes_writing (the plan's Data section) are sent only where they
   can be kept: Demo Mode, and a signed-in server whose rows already carry them. */
import { BuildFlags } from '../shared/build-flags.js';

export const AssignFormRec = (function () {
  'use strict';
  var win = /** @type {any} */ (window);

  var REC_KEYS = ['takes_recording', 'recording_minutes', 'recording_minutes_per', 'takes_link'];
  var TOG_KEYS = ['self_groups', 'self_group_max'];
  var KIND_KEYS = ['takes_photos', 'takes_writing'];
  /** @type {Record<string, unknown>} */
  var DEFAULTS = {
    takes_recording: false,
    recording_minutes: null,
    recording_minutes_per: 'all',
    takes_link: false,
    self_groups: 'no',
    self_group_max: null,
    takes_photos: true,
    takes_writing: true,
  };
  /** @param {string} name */
  function flagOn(name) {
    return typeof BuildFlags !== 'undefined' && BuildFlags.on(name);
  }
  function recFlag() {
    return flagOn('recordings');
  }
  function togFlag() {
    return flagOn('workTogether');
  }
  /** @param {Record<string, unknown>} w */
  function isQuiz(w) {
    return !!(win.QuizBuilder && win.QuizBuilder.chosen(w.students_send) === 'quiz');
  }
  /** @param {Record<string, unknown>} w */
  function togOn(w) {
    return togFlag() && (w.self_groups === 'yes' || w.self_groups === 'ok') && !isQuiz(w);
  }

  /* ── The model ─────────────────────────────────────────────────────────── */

  /** @param {unknown} v */
  function wholeNumber(v) {
    var n = typeof v === 'number' ? v : parseInt(String(v == null ? '' : v), 10);
    return isFinite(n) && n >= 1 && n <= 999 ? Math.floor(n) : null;
  }

  /* `out`, the form's answers, with the new ones added for the flags that are on. `saved` is what the piece holds. rec_target ('none' | 'all' | 'each') and group_cap ('any' | 'upto') are the form's
     own state for the two segmented controls and never leave it. */
  /** @param {Record<string, unknown> | null | undefined} saved @param {Record<string, unknown>} out */
  function seed(saved, out) {
    var s = saved || {};
    // Photos and Text Editor are on unless the piece says otherwise.
    out.takes_photos = s.takes_photos !== false;
    out.takes_writing = s.takes_writing !== false;
    if (recFlag()) {
      out.takes_recording = s.takes_recording === true;
      out.recording_minutes = wholeNumber(s.recording_minutes);
      out.recording_minutes_per = s.recording_minutes_per === 'each' ? 'each' : 'all';
      out.takes_link = s.takes_link === true;
      out.rec_target = out.recording_minutes == null ? 'none' : out.recording_minutes_per;
    }
    if (togFlag()) {
      out.self_groups = s.self_groups === 'yes' || s.self_groups === 'ok' ? s.self_groups : 'no';
      out.self_group_max = wholeNumber(s.self_group_max);
      out.group_cap = out.self_group_max == null ? 'any' : 'upto';
    }
    return out;
  }

  /* The answers as they are saved: the plan's keys only. What the teacher did not touch is saved as it was stored:
     No keeps the piece's ticks (the plan's Data section), and Each Student stays until pressed. A new quiz takes
     neither a recording nor groups. */
  /** @param {Record<string, unknown> | null | undefined} w */
  function forSave(w) {
    if (!w || (!('takes_recording' in w) && !('self_groups' in w) && !('takes_photos' in w))) return w;
    var out = Object.assign({}, w);
    var fresh = isQuiz(w) && w._collabWas == null;
    if ('takes_recording' in w) {
      out.takes_recording = !fresh && w.takes_recording === true;
      // A link on its own is kept where the kinds can be; else only with a recording.
      out.takes_link = !fresh && w.takes_link === true && (kindsLive() || out.takes_recording);
      out.recording_minutes = fresh ? null : wholeNumber(w.recording_minutes);
      out.recording_minutes_per = w.recording_minutes_per === 'each' ? 'each' : 'all';
    }
    if ('self_groups' in w) {
      out.self_groups = fresh ? 'no' : w.self_groups;
      out.self_group_max = fresh ? null : wholeNumber(w.self_group_max);
    }
    delete out.rec_target;
    delete out.group_cap;
    return out;
  }

  /* The keys saveAssessmentStudentWork adds to a piece's row. Signed in, only a key whose flag is on, and only when
     the server already holds it or it differs from its default (so a piece nobody touched sends nothing new). Demo
     Mode keeps what was asked, and what the piece held when the form did not ask (a flag off). Signed in, they go
     through RecordingData.settingsOut, never the row: set_assessment_student_work refuses them. */
  /** @param {Record<string, unknown>} w @param {Record<string, unknown>} now @param {boolean} demo @param {string} cid @param {string} aid */
  function rowKeys(w, now, demo, cid, aid) {
    /** @type {Record<string, unknown>} */
    var out = {};
    KIND_KEYS.forEach(function (k) {
      // Signed in, only to a server that keeps them, and only a change: never a patch an older server refuses.
      if (k in w && (demo ? w[k] !== DEFAULTS[k] || k in now : k in now && w[k] !== now[k])) out[k] = w[k];
    });
    REC_KEYS.concat(TOG_KEYS).forEach(function (k) {
      var flag = REC_KEYS.indexOf(k) >= 0 ? recFlag() : togFlag();
      if (k in w && (demo || flag)) {
        if (demo || k in now || w[k] !== DEFAULTS[k]) out[k] = w[k];
      } else if (demo && k in now) out[k] = now[k];
    });
    if (demo || !cid || !win.RecordingData) return out;
    /** @type {Record<string, unknown>} */
    var rec = {};
    Object.keys(out).forEach(function (k) {
      // On a No piece, set_assessment_recording would turn a recording or link on into Yes: not sent.
      var turnsYes = (k === 'takes_recording' || k === 'takes_link') && out[k] && w.students_send === 'nothing';
      if (KIND_KEYS.indexOf(k) < 0 && !turnsYes) rec[k] = out[k];
    });
    var kept = win.RecordingData.settingsOut(cid, aid, rec, now);
    KIND_KEYS.forEach(function (k) {
      if (k in out) kept[k] = out[k];
    });
    return kept;
  }

  /* Can Photos, Text Editor and a Link alone be kept? In Demo Mode, and signed in when the class's server knows the
     keys (WorkKinds.known, shared/data-work-kinds.js, the plan's data slice D1). */
  function kindsLive() {
    if (typeof isDemoMode === 'function' && isDemoMode()) return true;
    var cid = typeof getActiveCourse === 'function' ? getActiveCourse() : '';
    return !!(win.WorkKinds && win.WorkKinds.known && cid && win.WorkKinds.known(cid));
  }

  /* The save itself. The server takes the piece's dates and its Late Work only in one order
     (shared/data-assessment-dates.js): this write is queued at once and the dates a step later, which is right for a
     due date moved later. Moved earlier or cleared, Late Work waits for the dates, as moveAssessmentDates does.
     `w._dueWas` is the due date the form opened with. */
  /** @param {string} cid @param {string} aid @param {AssignFormWorkState} w */
  function save(cid, aid, w) {
    var out = forSave(w);
    var a = (getAssessments(cid) || []).find((/** @type {any} */ x) => x && x.id === aid);
    var due = a && a.dueDate ? String(a.dueDate).slice(0, 10) : '';
    var queued = typeof _assessmentDispatchQueue !== 'undefined' ? _assessmentDispatchQueue[cid] : null;
    if (w._dueWas && (!due || due < w._dueWas) && queued)
      Promise.resolve(queued).then(() => saveAssessmentStudentWork(cid, aid, out));
    else saveAssessmentStudentWork(cid, aid, out);
  }

  return {
    save: save,
    seed: seed,
    togOn: togOn,
    kindsLive: kindsLive,
    forSave: forSave,
    rowKeys: rowKeys,
    REC_KEYS: REC_KEYS,
    TOG_KEYS: TOG_KEYS,
    KIND_KEYS: KIND_KEYS,
  };
})();

window.AssignFormRec = AssignFormRec; // bridge until the classic files that read it import it
