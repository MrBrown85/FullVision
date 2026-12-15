// @ts-check
/* grader-audio-again.js — a recording sent again (A5; board 54). When the student's work has more than one
   version (the app's own getSubmissionVersions), the pane opens on the new one with First Time | Sent Again
   above the card, each part marked Same or Redone against the first time, Play What Changed, "Your Comments
   From Dec 1" with where each now falls, and the levels given the first time outlined on the rubric.

   The first time's parts are `rec.first.parts` when the data gives them, else the parts sent by then (a part's
   `at` not after the first version's sent time). The earlier comments were written against the first
   recording's time; the first time the teacher opens Sent Again they are moved to where they fall in the new
   one (GraderAudioModel.whereNow) and saved there, the originals kept on this device for the First Time view
   (read-only). */
import { esc } from '../shared/html.js';

export const GraderAudioAgain = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var RM = window.RecordingModel;

  /** @param {string} cid @param {string} ts */
  function graDayOf(cid, ts) {
    var day = typeof courseDayOf === 'function' ? courseDayOf(cid, ts) : String(ts).slice(0, 10);
    return day ? formatShortDate(day) : '';
  }

  /** Whether this recording came in more than once, and what changed; null when it did not. @param {string} cid @param {string} aid @param {string} sid @param {any} rec */
  function detect(cid, aid, sid, rec) {
    var all = typeof getSubmissionVersions === 'function' ? getSubmissionVersions(cid, sid, aid) : [];
    if (!all || all.length < 2) return null;
    var firstAt = all[0].sent_at || all[0].created_at || '';
    var nowAt = all[all.length - 1].sent_at || all[all.length - 1].created_at || '';
    var firstParts =
      rec.first && Array.isArray(rec.first.parts)
        ? rec.first.parts
        : rec.parts.filter((/** @type {any} */ p) => !p.at || !firstAt || p.at <= firstAt);
    var states = M.compare(firstParts, rec.parts);
    if (!firstParts.length || states.every(st => st === 'same')) return null;
    return {
      firstParts: firstParts,
      states: states,
      changed: M.changedMs(rec.parts, states, RM.partMs),
      firstDay: graDayOf(cid, firstAt),
      nowDay: graDayOf(cid, nowAt),
      nowAt: nowAt,
    };
  }

  /** First Time | Sent Again, and Play What Changed. @param {any} again */
  function graBarHtml(again) {
    var H = window.GraderAudioHtml;
    var seg = (/** @type {string} */ v, /** @type {string} */ words) =>
      '<button type="button" class="seg-btn" data-gra="version" data-version="' +
      v +
      '" aria-pressed="' +
      (again.version === v) +
      '">' +
      esc(words) +
      '</button>';
    return (
      '<div class="gra-versions"><div class="seg" role="group" aria-label="Which Time It Was Sent">' +
      seg('first', 'First Time' + (again.firstDay ? ' · ' + again.firstDay : '')) +
      seg('now', 'Sent Again' + (again.nowDay ? ' · ' + again.nowDay : '')) +
      '</div>' +
      (again.version === 'now'
        ? '<button type="button" class="gra-changed-btn" data-gra="changed">' +
          H.graIcon(H.I.play, 14) +
          esc('Play What Changed · ' + RM.fmt(again.changed)) +
          '</button>'
        : '') +
      '</div>'
    );
  }

  /** The session opens: the earlier comments are moved into the new recording once, and kept as they were
      for the First Time view. @param {any} s the session, with `again` and the comments read from the data */
  function prepare(s) {
    var again = s.rec.again;
    s.again = again;
    s.readOnly = again.version === 'first';
    var key = 'fv-rec-earlier-' + again.base;
    /** @type {any} */ var saved = null;
    try {
      saved = JSON.parse(G.read(key) || 'null');
    } catch (e) {
      saved = null;
    }
    if (!saved || saved.nowAt !== again.nowAt) {
      var original = s.comments;
      var now = s.fullParts;
      var moved = original.map((/** @type {any} */ c) =>
        Object.assign({}, c, { at: M.whereNow(c, again.firstParts, now, RM.partMs).at }),
      );
      saved = { nowAt: again.nowAt, original: original, ids: original.map((/** @type {any} */ c) => c.id) };
      G.write(key, JSON.stringify(saved));
      s.comments = moved;
      window.GraderAudioComments.schedule(s);
    }
    s.earlier = saved.ids;
    if (s.readOnly) s.comments = saved.original;
  }

  /** Where an earlier comment now falls, in words: "In Part 2, Redone". @param {any} s @param {any} c */
  function stateOf(s, c) {
    var now = s.fullParts;
    var at = M.whereNow({ at: c.at }, s.again.firstParts, now, RM.partMs);
    var seen = M.compare(s.again.firstParts, now)[at.part];
    return 'In Part ' + (at.part + 1) + ', ' + (seen === 'same' ? 'Same' : 'Redone');
  }

  /** The earlier levels outlined on the rubric, and what they are called. @param {any} s */
  function decorate(s) {
    var dialog = s.root.closest('.grader-dialog');
    if (!dialog) return;
    dialog.querySelectorAll('.gra-outlined').forEach((/** @type {any} */ el) => el.remove());
    dialog.querySelectorAll('.gra-was').forEach((/** @type {any} */ el) => el.classList.remove('gra-was'));
    if (!s.again || s.again.version !== 'now') return;
    var r = typeof getRevisionRequest === 'function' ? getRevisionRequest(s.cid, s.sid, s.aid) : null;
    var copy = (r && r.first_grade && r.first_grade.criteria) || null;
    var rubric = s.a.rubricId ? getRubricById(s.cid, s.a.rubricId) : null;
    if (!copy || !rubric) return;
    (rubric.criteria || []).filter(Boolean).forEach((/** @type {any} */ crit) => {
      var card = dialog.querySelector('.grdt-crit[data-critid="' + crit.id + '"]');
      var was = null;
      rubricCriterionScoreKeys(crit).some((/** @type {string} */ k) => {
        was = copy[k] && copy[k].value > 0 ? copy[k].value : null;
        return !!was;
      });
      var btn = card && was ? card.querySelector('.grdl-level[data-level="' + was + '"]') : null;
      if (btn) btn.classList.add('gra-was');
    });
    var head = dialog.querySelector('.grader-rubric-head');
    if (!head) return;
    var chip = document.createElement('span');
    chip.className = 'gra-outlined';
    chip.textContent = 'Outlined: What You Gave' + (s.again.firstDay ? ' ' + s.again.firstDay : '');
    head.appendChild(chip);
  }

  return { detect: detect, graBarHtml: graBarHtml, prepare: prepare, stateOf: stateOf, decorate: decorate };
})();

window.GraderAudioAgain = GraderAudioAgain; // bridge until the classic files that read it import it
