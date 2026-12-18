// @ts-check
/* grader-audio-comments.js — comments at a moment, in the grader (A5; boards 44, 14 and redlines 17, rows 6, 8
   and 9). C or Comment at 5:06 opens the picker (the piece's criteria, No Criterion, the last one used lit),
   then a field takes the words. The list under the waveform has each comment's time pin, criterion chip, words
   and a delete; the same comments are pins on the waveform. Saved through RecordingData.saveComments, a short
   moment after the last key, as the writing comments are.

   A level chosen while the recording plays marks that criterion with the moment (a comment with no words,
   GraderAudioModel.mark): the criterion card shows ▶ and the time, and the chip jumps there. */
import { esc } from '../shared/html.ts';

import type { AudioSession, CommentSaver } from './grader-audio-model.ts';
export const GraderAudioComments = (function () {
  'use strict';
  var G = window.GraderAudio;
  var M = window.GraderAudioModel;
  var H = window.GraderAudioHtml;
  var RM = window.RecordingModel;
  var SAVE_MS = 600;

  function critName(s: AudioSession, crit: string | null) {
    var c = s.crits.find(x => x.id === crit);
    return c ? c.name! : '';
  }

  /** The list saved. RecordingData holds a live save that fails and tries it again (the sync dot shows it); a save
      it refuses outright leaves the list unsaved here, so the next change or letting the recording go sends it again.
     */
  function save(s: CommentSaver) {
    s.dirty = false;
    var list = s.comments;
    window.RecordingData.saveComments(s.cid, s.aid, s.sid, M.kept(list)).then(null, function () {
      if (s.comments === list) s.dirty = true;
    });
  }
  function schedule(s: CommentSaver) {
    s.dirty = true;
    clearTimeout(s.saveTimer);
    s.saveTimer = setTimeout(() => save(s), SAVE_MS);
  }
  /** The recording is let go: what is typed is saved at once.*/
  function flush(s: CommentSaver) {
    clearTimeout(s.saveTimer);
    if (s.dirty) save(s);
  }

  /** The list and the pins, painted from the comments.*/
  function paint(s: AudioSession) {
    paintList(s);
    var pins = s.comments.map(c => {
      var name = critName(s, c.crit);
      var time = RM.fmt(c.at);
      return {
        id: c.id,
        at: s.total ? c.at / s.total : 0,
        label: time + (name ? ' · ' + name : ''),
        name: 'Comment at ' + time + (name ? ', ' + name : ''),
      };
    });
    var bounds = s.parts.slice(0, -1).map(p => (RM.offsetOf(s.parts, p.id) + RM.partMs(p)) / (s.total || 1));
    window.AudioWave.paint(s.root, { pins: pins, boundaries: bounds });
    if (window.GraderTranscript) window.GraderTranscript.pins(s);
  }

  /**
   * One comment's row; an earlier one says where it now falls.
   **/
  function graRowHtml(s: AudioSession, c: RecComment) {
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

  /**
   * A heading and its rows.
   **/
  function graSection(title: string, rows: string) {
    return '<h3 class="gra-h">' + esc(title) + '</h3>' + rows;
  }

  /** The list: one under "Comments on the Recording", or for a recording sent again the earlier ones then the new.*/
  function graListHtml(s: AudioSession) {
    var list = s.comments;
    if (!list.length) return graSection('Comments on the Recording', '');
    if (!s.again) return graSection('Comments on the Recording', list.map(c => graRowHtml(s, c)).join(''));
    var isEarlier = (c: FvCriterion) => s.earlier!.indexOf(c.id) >= 0;
    var old = list
      .filter(isEarlier)
      .map(c => graRowHtml(s, c))
      .join('');
    var fresh = list
      .filter(c => !isEarlier(c))
      .map(c => graRowHtml(s, c))
      .join('');
    return (
      (old ? graSection('Your Comments From ' + (s.again.firstDay || 'the First Time'), old) : '') +
      (fresh || !old ? graSection('Comments on the Recording', fresh) : '')
    );
  }

  function paintList(s: AudioSession) {
    var box = s.root.querySelector<HTMLElement>('[data-gra-list]');
    if (!box) return;
    var ids = s.comments.map(c => c.id).join('|');
    // Typing in a field: the list is left alone until a comment comes or goes.
    if (box.contains(document.activeElement) && box.dataset.ids === ids) return;
    box.dataset.ids = ids;
    // html-safe: GraderAudioHtml.graCommentHtml escapes every word; the headings go through esc
    box.innerHTML = graListHtml(s);
  }

  /* ── Adding ───────────────────────────────────────────────── */

  /** C or Comment at: the picker opens at the moment now.*/
  function begin(s: AudioSession) {
    if (s.readOnly) return;
    s.pickerAt = s.player.time();
    if (!s.crits.length) return add(s, null);
    var picker = s.root.querySelector<HTMLElement>('[data-gra-picker]')!;
    // html-safe: GraderAudioHtml.graPickerHtml escapes the names
    picker.innerHTML = H.graPickerHtml(RM.fmt(s.pickerAt), s.crits, M.lastCrit(s.comments));
    picker.hidden = false;
    var lit = picker.querySelector<HTMLElement>('.is-last') || picker.querySelector<HTMLElement>('.gra-pick');
    if (lit) lit.focus();
  }

  function closePicker(s: AudioSession) {
    var picker = s.root.querySelector<HTMLElement>('[data-gra-picker]');
    if (!picker || picker.hidden) return;
    picker.hidden = true;
    var btn = s.root.querySelector<HTMLElement>('[data-gra="comment"]');
    if (btn) btn.focus({ preventScroll: true });
  }

  /**
   *@param crit "" is No Criterion
   */
  function pick(s: AudioSession, crit: string) {
    var picker = s.root.querySelector<HTMLElement>('[data-gra-picker]');
    if (picker) picker.hidden = true;
    add(s, crit || null);
  }

  function add(s: AudioSession, crit: string | null) {
    var at = s.pickerAt != null ? s.pickerAt : s.player.time();
    s.pickerAt = null;
    var row = { id: M.newId(), at: at, crit: crit, text: '' };
    s.comments = M.add(s.comments, row);
    schedule(s);
    paint(s);
    decorate(s);
    var field = s.root.querySelector<HTMLElement>('[data-gra-text="' + row.id + '"]');
    if (field) field.focus();
  }

  /* ── Editing ──────────────────────────────────────────────── */

  function typed(s: AudioSession, id: string, text: string) {
    if (s.readOnly) return;
    s.comments = M.edit(s.comments, id, { text: text });
    schedule(s);
  }

  /**
   * A field left empty: an untagged comment with no words goes.
   **/
  function left(s: AudioSession, id: string) {
    var c = s.comments.find(x => x.id === id);
    if (c && !M.kept([c]).length) remove(s, id);
  }

  function remove(s: AudioSession, id: string) {
    s.comments = M.remove(s.comments, id);
    schedule(s);
    paint(s);
    decorate(s);
  }

  /* ── The rubric ───────────────────────────────────────────── */

  /**
   * A level chosen while it plays marks the criterion with the moment, once the grader has redrawn.
   **/
  function markLater(s: AudioSession, crit: string, level: string) {
    if (!crit || !s.player.playing()) return;
    var at = s.player.time();
    setTimeout(() => {
      if (G.state() !== s) return;
      var card = s.root.closest('.grader-dialog')!.querySelector('.grdt-crit[data-critid="' + crit + '"]');
      if (!card || !card.querySelector('.is-on')) return;
      s.comments = M.mark(s.comments, crit, at);
      schedule(s);
      paint(s);
      decorate(s);
    }, 0);
  }

  /** The ▶ chip on each criterion card that has a moment.*/
  function decorate(s: AudioSession) {
    var dialog = s.root.closest('.grader-dialog');
    if (!dialog) return;
    dialog.querySelectorAll('.gra-moment').forEach(el => el.remove());
    dialog.querySelectorAll<HTMLElement>('.grdt-crit[data-critid]').forEach((card: HTMLElement) => {
      var at = M.momentFor(s.comments, card.dataset.critid as string);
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
