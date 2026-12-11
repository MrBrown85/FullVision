// @ts-check
/* grader-audio-comments.js — comments at a moment, in the grader (A5; boards 44, 14 and redlines 17, rows 6, 8
   and 9). C or Comment at 5:06 opens the picker (the piece's criteria, No Criterion, the last one used lit),
   then a field takes the words. The list under the waveform has each comment's time pin, criterion chip, words
   and a delete; the same comments are pins on the waveform. Saved through RecordingData.saveComments, a short
   moment after the last key, as the writing comments are.

   A level chosen while the recording plays marks that criterion with the moment (a comment with no words,
   GraderAudioModel.mark): the criterion card shows ▶ and the time, and the chip jumps there. */
import { esc } from '../shared/html.js';

export const GraderAudioComments = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var H = window.GraderAudioHtml;
  var RM = window.RecordingModel;
  var SAVE_MS = 600;

  /** @param {any} s @param {string|null} crit */
  function critName(s, crit) {
    var c = s.crits.find((/** @type {any} */ x) => x.id === crit);
    return c ? c.name : '';
  }

  /** The list saved. RecordingData holds a live save that fails and tries it again (the sync dot shows it); a save
      it refuses outright leaves the list unsaved here, so the next change or letting the recording go sends it again.
      @param {any} s */
  function save(s) {
    s.dirty = false;
    var list = s.comments;
    window.RecordingData.saveComments(s.cid, s.aid, s.sid, M.kept(list)).then(null, function () {
      if (s.comments === list) s.dirty = true;
    });
  }
  /** @param {any} s */
  function schedule(s) {
    s.dirty = true;
    clearTimeout(s.saveTimer);
    s.saveTimer = setTimeout(() => save(s), SAVE_MS);
  }
  /** The recording is let go: what is typed is saved at once. @param {any} s */
  function flush(s) {
    clearTimeout(s.saveTimer);
    if (s.dirty) save(s);
  }

  /** The list and the pins, painted from the comments. @param {any} s */
  function paint(s) {
    paintList(s);
    var pins = s.comments.map((/** @type {any} */ c) => {
      var name = critName(s, c.crit);
      var time = RM.fmt(c.at);
      return {
        id: c.id,
        at: s.total ? c.at / s.total : 0,
        label: time + (name ? ' · ' + name : ''),
        name: 'Comment at ' + time + (name ? ', ' + name : ''),
      };
    });
    var bounds = s.parts
      .slice(0, -1)
      .map((/** @type {any} */ p) => (RM.offsetOf(s.parts, p.id) + RM.partMs(p)) / (s.total || 1));
    window.AudioWave.paint(s.root, { pins: pins, boundaries: bounds });
    if (window.GraderTranscript) window.GraderTranscript.pins(s);
  }

  /** One comment's row; an earlier one says where it now falls. @param {any} s @param {any} c */
  function graRowHtml(s, c) {
    var earlier = s.again && s.earlier && s.earlier.indexOf(c.id) >= 0;
    return H.graCommentHtml({
      id: c.id,
      time: RM.fmt(c.at),
      crit: critName(s, c.crit),
      text: c.text || '',
      mark: M.isMark(c),
      ro: !!s.readOnly,
      state: earlier ? window.GraderAudioAgain.stateOf(s, c) : '',
    });
  }

  /** A heading and its rows. @param {string} title @param {string} rows */
  function graSection(title, rows) {
    return '<h3 class="gra-h">' + esc(title) + '</h3>' + rows;
  }

  /** The list: one under "Comments on the Recording", or for a recording sent again the earlier ones then the new. @param {any} s */
  function graListHtml(s) {
    var list = s.comments;
    if (!list.length) return graSection('Comments on the Recording', '');
    if (!s.again)
      return graSection('Comments on the Recording', list.map((/** @type {any} */ c) => graRowHtml(s, c)).join(''));
    var isEarlier = (/** @type {any} */ c) => s.earlier.indexOf(c.id) >= 0;
    var old = list
      .filter(isEarlier)
      .map((/** @type {any} */ c) => graRowHtml(s, c))
      .join('');
    var fresh = list
      .filter((/** @type {any} */ c) => !isEarlier(c))
      .map((/** @type {any} */ c) => graRowHtml(s, c))
      .join('');
    return (
      (old ? graSection('Your Comments From ' + (s.again.firstDay || 'the First Time'), old) : '') +
      (fresh || !old ? graSection('Comments on the Recording', fresh) : '')
    );
  }

  /** @param {any} s */
  function paintList(s) {
    var box = s.root.querySelector('[data-gra-list]');
    if (!box) return;
    var ids = s.comments.map((/** @type {any} */ c) => c.id).join('|');
    // Typing in a field: the list is left alone until a comment comes or goes.
    if (box.contains(document.activeElement) && box.dataset.ids === ids) return;
    box.dataset.ids = ids;
    // html-safe: GraderAudioHtml.graCommentHtml escapes every word; the headings go through esc
    box.innerHTML = graListHtml(s);
  }

  /* ── Adding ───────────────────────────────────────────────── */

  /** C or Comment at: the picker opens at the moment now. @param {any} s */
  function begin(s) {
    if (s.readOnly) return;
    s.pickerAt = s.player.time();
    if (!s.crits.length) return add(s, null);
    var picker = s.root.querySelector('[data-gra-picker]');
    // html-safe: GraderAudioHtml.graPickerHtml escapes the names
    picker.innerHTML = H.graPickerHtml(RM.fmt(s.pickerAt), s.crits, M.lastCrit(s.comments));
    picker.hidden = false;
    var lit = picker.querySelector('.is-last') || picker.querySelector('.gra-pick');
    if (lit) lit.focus();
  }

  /** @param {any} s */
  function closePicker(s) {
    var picker = s.root.querySelector('[data-gra-picker]');
    if (!picker || picker.hidden) return;
    picker.hidden = true;
    var btn = s.root.querySelector('[data-gra="comment"]');
    if (btn) btn.focus({ preventScroll: true });
  }

  /** @param {any} s @param {string} crit "" is No Criterion */
  function pick(s, crit) {
    var picker = s.root.querySelector('[data-gra-picker]');
    if (picker) picker.hidden = true;
    add(s, crit || null);
  }

  /** @param {any} s @param {string|null} crit */
  function add(s, crit) {
    var at = s.pickerAt != null ? s.pickerAt : s.player.time();
    s.pickerAt = null;
    var row = { id: M.newId(), at: at, crit: crit, text: '' };
    s.comments = M.add(s.comments, row);
    schedule(s);
    paint(s);
    decorate(s);
    var field = s.root.querySelector('[data-gra-text="' + row.id + '"]');
    if (field) field.focus();
  }

  /* ── Editing ──────────────────────────────────────────────── */

  /** @param {any} s @param {string} id @param {string} text */
  function typed(s, id, text) {
    if (s.readOnly) return;
    s.comments = M.edit(s.comments, id, { text: text });
    schedule(s);
  }

  /** A field left empty: an untagged comment with no words goes. @param {any} s @param {string} id */
  function left(s, id) {
    var c = s.comments.find((/** @type {any} */ x) => x.id === id);
    if (c && !M.kept([c]).length) remove(s, id);
  }

  /** @param {any} s @param {string} id */
  function remove(s, id) {
    s.comments = M.remove(s.comments, id);
    schedule(s);
    paint(s);
    decorate(s);
  }

  /* ── The rubric ───────────────────────────────────────────── */

  /** A level chosen while it plays marks the criterion with the moment, once the grader has redrawn. @param {any} s @param {string} crit @param {string} level */
  function markLater(s, crit, level) {
    if (!crit || !s.player.playing()) return;
    var at = s.player.time();
    setTimeout(() => {
      if (G.state() !== s) return;
      var card = s.root.closest('.grader-dialog').querySelector('.grdt-crit[data-critid="' + crit + '"]');
      if (!card || !card.querySelector('.is-on')) return;
      s.comments = M.mark(s.comments, crit, at);
      schedule(s);
      paint(s);
      decorate(s);
    }, 0);
  }

  /** The ▶ chip on each criterion card that has a moment. @param {any} s */
  function decorate(s) {
    var dialog = s.root.closest('.grader-dialog');
    if (!dialog) return;
    dialog.querySelectorAll('.gra-moment').forEach((/** @type {any} */ el) => el.remove());
    dialog.querySelectorAll('.grdt-crit[data-critid]').forEach((/** @type {any} */ card) => {
      var at = M.momentFor(s.comments, card.dataset.critid);
      var head = card.querySelector('.grdr-head') || card;
      if (at == null || !head) return;
      var time = RM.fmt(at);
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'gra-moment';
      chip.dataset.at = String(at);
      chip.setAttribute('aria-label', 'Play the recording at ' + time);
      // html-safe: a fixed graIcon and a time from RecordingModel.fmt
      chip.innerHTML = H.graIcon(H.I.play, 10) + time;
      var before = head.querySelector('.rsg-crit-comment');
      head.insertBefore(chip, before);
    });
  }

  return {
    paint: paint,
    begin: begin,
    pick: pick,
    closePicker: closePicker,
    remove: remove,
    typed: typed,
    left: left,
    flush: flush,
    schedule: schedule,
    markLater: markLater,
    decorate: decorate,
  };
})();

window.GraderAudioComments = GraderAudioComments; // bridge until the classic files that read it import it
