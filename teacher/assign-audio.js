// @ts-check
/* assign-audio.js — recordings on the Assignments page (slice A6, docs/plans/audio-submissions-plan.md,
   artboard 49). Behind the 'recordings' build flag: with it off, or on a piece that takes no recording,
   every function here hands back what it was given (or ''), so the page is today's, byte for byte.

   The page calls these from one-line hooks:
     chipHtml(cid, a)           the "Recordings" chip beside the piece's other chips (assign-dibels.js)
     gradeHtml(cid, a, button)  Listen to All, and the Grade Submissions button with its listening time
                                (assign-grader-queue.js, _gradeSubmissionsHtml)
     rowHtml(cid, aid, st)      an opened row's inline player and "N Also Sent" (assign-rubric-grading.js, the
                                student head; assign-grader-parts.js, one student's grader)
   Playing is assign-audio-play.js; the Inbox's sheet is assign-audio-inbox.js; the sums are
   assign-audio-model.js. Text goes in through esc. */
import { esc } from '../shared/html.js';

export const AssignAudio = (function () {
  'use strict';
  var M = /** @type {any} */ (window).AssignAudioModel;

  var ICON = {
    mic: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/></svg>',
    play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
    pause:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M9 5v14"/><path d="M15 5v14"/></svg>',
    listen:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
    phones:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3z"/><path d="M3 19a2 2 0 0 0 2 2h1v-6H3z"/></svg>',
    open: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14L21 3"/><path d="M21 14v7H3V3h7"/></svg>',
    clip: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12l-8.5 8.5a6 6 0 0 1-8.5-8.5l9-9a4 4 0 0 1 5.7 5.7l-9 9a2 2 0 0 1-2.8-2.8l8.3-8.3"/></svg>',
    caret:
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>',
  };

  /** Whether recordings are on for this browser. */
  function on() {
    var w = /** @type {any} */ (window);
    return !!(w.BuildFlags && w.BuildFlags.on('recordings') && w.RecordingData && M);
  }

  /** @param {string} cid @param {any} a */
  function takes(cid, a) {
    return !!(a && on() && /** @type {any} */ (window).RecordingData.settings(cid, a.id).takesRecording);
  }

  /** The student's recording, or their group's (a pair shares one). Null when none has parts.
      @param {string} cid @param {string} aid @param {string} sid @returns {any} */
  function recFor(cid, aid, sid) {
    var w = /** @type {any} */ (window);
    var own = w.RecordingData.of(cid, aid, sid);
    if (own && own.parts && own.parts.length) return own;
    var g = typeof w.getStudentWorkGroup === 'function' ? w.getStudentWorkGroup(cid, sid, aid) : null;
    var /** @type {object | null} */ found = null;
    ((g && g.members) || []).forEach(function (/** @type {string} */ m) {
      var r = !found && m !== sid ? w.RecordingData.of(cid, aid, m) : null;
      if (r && r.parts && r.parts.length) found = r;
    });
    return found;
  }

  /** The "Recordings" chip, as "Pair" and the other quiet chips are. @param {string} cid @param {any} a */
  function chipHtml(cid, a) {
    if (!takes(cid, a)) return '';
    return '<span class="aa-chip">' + ICON.mic + 'Recordings</span>';
  }

  /** Listen to All and the button, with its listening time. `button` is today's button.
      @param {string} cid @param {any} a @param {string} button */
  function gradeHtml(cid, a, button) {
    if (!takes(cid, a)) return button;
    var min = /** @type {any} */ (window).RecordingData.minutes(cid, a.id);
    var label = ICON.phones + esc(M.gradeWords(min));
    var listen = min > 0 ? listenHtml(cid, a) : '';
    return (
      listen +
      button
        .replace('class="assess-grade-work-btn"', 'class="assess-grade-work-btn aa-grade"')
        .replace('>Grade Submissions</button>', '>' + label + '</button>')
    );
  }

  /** @param {string} cid @param {any} a */
  function listenHtml(cid, a) {
    return (
      '<button type="button" class="assess-grade-work-btn aa-listen" data-action="aaListenAll"' +
      ' data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(a.id) +
      '">' +
      ICON.listen +
      'Listen to All</button>'
    );
  }

  /** The chips of the parts, as buttons that go to the part. @param {any} rec */
  function chipsHtml(rec) {
    return M.partChips(rec)
      .map(function (/** @type {any} */ c, /** @type {number} */ i) {
        return (
          '<button type="button" class="aa-part" data-action="aaPart" data-part="' +
          i +
          '" style="color:' +
          esc(c.text_colour) +
          '">' +
          esc(c.text) +
          '</button>'
        );
      })
      .join('');
  }

  /** Beside the recording: the photos, PDF or writing that came with it. @param {any} sub @param {string} ids */
  function alsoHtml(sub, ids) {
    var n = M.alsoSentCount(sub);
    if (!n) return '';
    return (
      '<div class="aa-also"><button type="button" class="aa-also-btn" data-action="aaAlso"' +
      ids +
      '>' +
      ICON.clip +
      n +
      ' Also Sent' +
      ICON.caret +
      '</button></div>'
    );
  }

  /** The player's controls and waveform for one recording. @param {any} rec @param {string} ids
      @param {{ playing:boolean, at:number, rate:number }} s @param {number | null} limit the piece's Maximum Length */
  function playerHtml(rec, ids, s, limit) {
    var total = /** @type {any} */ (window).RecordingModel.total(rec.parts);
    var wave = /** @type {any} */ (window).AssignAudioWave.html(rec, {
      height: 38,
      bars: 120,
      played: total ? s.at / total : 0,
      marks: true,
    });
    return (
      '<div class="aa-player" role="group" aria-label="Recording">' +
      '<button type="button" class="aa-play" data-action="aaPlay"' +
      ids +
      ' aria-label="' +
      (s.playing ? 'Pause' : 'Play') +
      '">' +
      (s.playing ? ICON.pause : ICON.play) +
      '</button><div class="aa-mid"><div class="aa-wave" data-aa-wave' +
      ids +
      ' data-total="' +
      total +
      '" role="slider" tabindex="0" aria-label="Recording position" aria-valuemin="0" aria-valuemax="' +
      Math.round(total / 1000) +
      '" aria-valuenow="' +
      Math.round(s.at / 1000) +
      '">' +
      wave +
      '</div><div class="aa-meta"><span class="aa-time">' +
      esc(M.timeText(s.at, total, limit)) +
      '</span>' +
      chipsHtml(rec) +
      '</div></div>' +
      '<button type="button" class="aa-rate" data-action="aaRate" aria-label="Playback speed">' +
      esc(String(s.rate)) +
      '\u00d7</button>' +
      '<button type="button" class="aa-btn" data-action="aaOpen"' +
      ids +
      '>' +
      ICON.open +
      'Open in Grader</button>' +
      '<button type="button" class="aa-help" data-action="aaKeys" aria-label="Keyboard keys" aria-expanded="false">?</button>' +
      '</div>'
    );
  }

  /** The player and its extras for an opened row; '' with nothing sent.
      @param {string} cid @param {string} aid @param {any} st the student, or the member a group's row is drawn from */
  function rowHtml(cid, aid, st) {
    var w = /** @type {any} */ (window);
    var a = w.getAssessments(cid).filter(function (/** @type {any} */ x) {
      return x.id === aid;
    })[0];
    if (!st || !takes(cid, a)) return '';
    var rec = recFor(cid, aid, st.id);
    if (!rec) return '';
    var ids = ' data-cid="' + esc(cid) + '" data-aid="' + esc(aid) + '" data-sid="' + esc(st.id) + '"';
    var s = w.AssignAudioPlay.stateOf(cid, aid, st.id);
    return (
      '<div class="aa-row" data-aa-row' +
      ids +
      '>' +
      playerHtml(rec, ids, s, w.RecordingOver ? w.RecordingOver.limit(cid, aid, rec) : null) +
      alsoHtml(w.getStudentSubmission(cid, st.id, aid), ids) +
      '</div>'
    );
  }

  return {
    ICON: ICON,
    on: on,
    takes: takes,
    recFor: recFor,
    chipHtml: chipHtml,
    gradeHtml: gradeHtml,
    rowHtml: rowHtml,
  };
})();

window.AssignAudio = AssignAudio; // bridge until the classic files that read it import it
