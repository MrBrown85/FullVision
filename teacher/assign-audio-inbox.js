// @ts-check
/* assign-audio-inbox.js — a recording in the Dashboard Inbox (slice A6, artboard 46). A To Grade stack whose
   top work is a recording draws a dark sheet with a play button and the recording's waveform in place of a
   photo, and "About 24 Min" under its name. Clicking it opens the grader as any stack does; the Inbox's
   other stacks and the Return stacks are untouched. Behind the 'recordings' flag: with it off every
   function here hands back what it was given, or ''. The hooks are in dash-inbox-queue.js (top, itemRec)
   and dash-inbox-stacks.js (sheetHtml, minHtml). */
export const AssignAudioInbox = (function () {
  'use strict';
  var W = /** @type {any} */ (window);

  /** The recording of a student's work in a piece the Inbox lists, or null. @param {string} cid @param {string} aid @param {string} sid */
  function recOf(cid, aid, sid) {
    if (!W.AssignAudio || !W.AssignAudio.on()) return null;
    var a = (W.getAssessments(cid) || []).filter(function (/** @type {any} */ x) {
      return x.id === aid;
    })[0];
    return a && W.AssignAudio.takes(cid, a) ? W.AssignAudio.recFor(cid, aid, sid) : null;
  }

  /** A stack's top item: its newest work, when that is a recording, else what the queue chose.
      @param {string} cid @param {string} aid @param {any[]} subs the work to grade, newest first @param {any} top */
  function top(cid, aid, subs, top) {
    var first = subs && subs[0];
    var rec = first ? recOf(cid, aid, first.enrollment_id) : null;
    if (!rec) return top;
    var st = (W.getStudents(cid) || []).filter(function (/** @type {any} */ s) {
      return s.id === first.enrollment_id;
    })[0];
    return { sid: first.enrollment_id, name: st ? W.displayName(st) : '', file: null, paper: false, rec: rec };
  }

  /** An opened stack's item: the recording of the first of its members who has one, or null. @param {string} cid @param {string} aid @param {string[]} members */
  function itemRec(cid, aid, members) {
    for (var i = 0; i < members.length; i++) {
      var rec = recOf(cid, aid, members[i]);
      if (rec) return rec;
    }
    return null;
  }

  /** The dark sheet: a play button over the waveform. @param {any} rec */
  function sheetHtml(rec) {
    return (
      '<span class="aa-sheet" aria-hidden="true"><span class="aa-sheet-play">' +
      W.AssignAudio.ICON.play +
      '</span><span class="aa-sheet-wave">' +
      W.AssignAudioWave.html(rec, { height: 26, bars: 24 }) +
      '</span></span>'
    );
  }

  /** "About 24 Min" under a recording stack's name; '' for any other stack. @param {string} cid @param {any} s a stack from DashInboxQueue.build */
  function minHtml(cid, s) {
    if (!s || !s.top || !s.top.rec) return '';
    var t = W.AssignAudioModel.minutesText(W.RecordingData.minutes(cid, s.aid));
    return t ? '<span class="aa-min">About ' + W.esc(t) + '</span>' : '';
  }

  return { top: top, itemRec: itemRec, sheetHtml: sheetHtml, minHtml: minHtml };
})();

window.AssignAudioInbox = AssignAudioInbox; // bridge until the classic files that read it import it
