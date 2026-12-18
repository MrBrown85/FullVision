// @ts-check
/* grade-audio-comment.js — Comment at a Moment, as a sheet on the phone (docs/plans/audio-submissions-plan.md,
   slice A8; artboard 62). Opened by "Comment at 5:06" on a recording's card, by a pin or by a criterion's marked
   moment, so a new comment starts where the playhead is and an old one opens to edit.

   The sheet: Cancel, "Comment at 5:06", Save; "Hear 5:01 to 5:06 Again" with the part and who spoke it and
   −5s / +5s to move the moment; About (the piece's criteria, and General); the comment field. Editing also offers
   Delete Comment. Comments are saved as the whole list through RecordingData.saveComments, like the desktop's.
   Every word of a name or a comment goes through MComponents.esc. Playback itself belongs to grade-audio.js. */
import { esc } from '../shared/html.ts';

import type { GaBox } from './grade-audio.ts';

/** The Comment at a Moment sheet while it is open. */
interface GaOpen {
  box: GaBox;
  rec: Recording;
  total: number;
  criteria: { id: string; name: string }[];
  at: number;
  crit: string | null;
  id: string;
  text: string;
}

export const MGradeAudioComment = (function () {
  'use strict';

  var M = window.MGradeAudioModel;
  var open: GaOpen | null = null;

  var ICON = {
    replay:
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
    check:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
    trash:
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></svg>',
  };

  /** The words a screen reader and the title say for this moment. */
  function whenText() {
    return window.RecordingModel.fmt(open!.at);
  }

  // html-safe: names and the comment go through esc; ids and times are ours
  function chipsHtml() {
    var list = open!.criteria.concat([{ id: '', name: 'General' }]);
    return list
      .map(function (c) {
        var on = (open!.crit || '') === c.id;
        return (
          '<button type="button" class="m-ra-chip" data-mga="about" data-crit="' +
          esc(c.id) +
          '" aria-pressed="' +
          on +
          '">' +
          (on ? ICON.check.replace('width="16" height="16"', 'width="14" height="14"') : '') +
          esc(c.name) +
          '</button>'
        );
      })
      .join('');
  }

  // html-safe: described above
  function sheetHtml() {
    var when = whenText();
    return (
      '<div class="m-ra-sheet" role="dialog" aria-modal="true" aria-labelledby="m-ra-title">' +
      '<div class="m-ra-sheet-head"><button type="button" class="m-ra-cancel" data-mga="cancel">Cancel</button>' +
      '<span class="m-ra-sheet-title" id="m-ra-title">Comment at ' +
      esc(when) +
      '</span><button type="button" class="m-ra-save" data-mga="save">' +
      ICON.check +
      'Save</button></div>' +
      '<div class="m-ra-hear"><button type="button" class="m-ra-hear-btn" data-mga="hear" aria-label="Replay ' +
      esc(M.windowText(open!.at)) +
      '">' +
      ICON.replay +
      '</button><div class="m-ra-hear-text"><span class="m-ra-hear-line">Hear ' +
      esc(M.windowText(open!.at)) +
      ' Again</span><span class="m-ra-hear-where">' +
      esc(M.whereText(open!.rec, open!.at)) +
      '</span></div><div class="m-ra-nudge" role="group" aria-label="Move the moment">' +
      '<button type="button" class="m-ra-nudge-btn" data-mga="earlier" aria-label="Earlier by 5 seconds">−5s</button>' +
      '<button type="button" class="m-ra-nudge-btn" data-mga="later" aria-label="Later by 5 seconds">+5s</button></div></div>' +
      '<div class="m-ra-about"><span class="m-ra-about-head" id="m-ra-about">About</span>' +
      '<div class="m-ra-chips" role="group" aria-labelledby="m-ra-about">' +
      chipsHtml() +
      '</div></div>' +
      '<label class="m-ra-sr" for="m-ra-text">Your comment at ' +
      esc(when) +
      '</label><textarea id="m-ra-text" class="m-ra-text" rows="4" maxlength="1000" placeholder="Your comment at ' +
      esc(when) +
      '">' +
      esc(open!.text) +
      '</textarea>' +
      (open!.id
        ? '<button type="button" class="m-ra-delete" data-mga="delete">' + ICON.trash + 'Delete Comment</button>'
        : '') +
      '</div>'
    );
  }

  /** The words typed so far are kept while the sheet is redrawn. */
  function keepText() {
    var f = document.getElementById('m-ra-text') as HTMLTextAreaElement | null;
    if (f && open) open.text = String(f.value || '');
  }

  /** The title, the window and the part say the moment now; the field and chips stay as they are. */
  function paintMoment() {
    var when = whenText();
    var t = document.getElementById('m-ra-title');
    if (t) t.textContent = 'Comment at ' + when;
    var line = document.querySelector('.m-ra-hear-line');
    if (line) line.textContent = 'Hear ' + M.windowText(open!.at) + ' Again';
    var where = document.querySelector('.m-ra-hear-where');
    if (where) where.textContent = M.whereText(open!.rec, open!.at);
    var btn = document.querySelector('.m-ra-hear-btn');
    if (btn) btn.setAttribute('aria-label', 'Replay ' + M.windowText(open!.at));
    var f = document.getElementById('m-ra-text') as HTMLTextAreaElement | null;
    if (f) f.placeholder = 'Your comment at ' + when;
    var lab = document.querySelector('.m-ra-sr');
    if (lab) lab.textContent = 'Your comment at ' + when;
  }

  /**
   * Open the sheet: a new comment at `at` (ms), or the existing one `id` to edit.
   *
   */
  function openSheet(box: GaBox, at: number, id: string) {
    var s = window.MGradeAudio.sessionOf(box);
    if (!s) return;
    var old = id
      ? s.comments.find(function (c) {
          return c.id === id;
        })
      : null;
    open = {
      box: box,
      rec: s.rec,
      total: s.total,
      criteria: window.MGradeAudio.criteriaOn(box),
      at: old ? old.at : M.clamp(at, 0, s.total),
      crit: old ? old.crit : null,
      id: old ? old.id : '',
      text: old ? old.text : '',
    };
    window.MGradeAudio.pause();
    window.MComponents.presentSheet(sheetHtml(), {
      onClose: function () {
        open = null;
      },
    });
    var f = document.getElementById('m-ra-text');
    if (f) f.focus({ preventScroll: true });
  }

  /** The list as it stands with this comment added, changed or (text '') taken away.*/
  function save(text: string) {
    var o = open;
    if (!o) return;
    var s = window.MGradeAudio.sessionOf(o.box);
    if (!s) return;
    var list = s.comments.filter(function (c) {
      return c.id !== o!.id;
    });
    if (text) {
      var id = o.id || 'rc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      list.push({ id: id, at: o.at, crit: o.crit || null, text: text.slice(0, 1000) });
    }
    list.sort(function (a, b) {
      return a.at - b.at;
    });
    window.MComponents.dismissSheet();
    window.MGradeAudio.saved(o.box, list);
  }

  function move(dir: number) {
    if (!open) return;
    keepText();
    open.at = M.nudge(open.at, dir, open.total);
    paintMoment();
    window.MGradeAudio.hear(open.box, M.windowOf(open.at));
  }

  function pick(chip: HTMLElement) {
    keepText();
    open!.crit = chip.getAttribute('data-crit') || null;
    var box = document.querySelector('.m-ra-chips');
    if (box) box.innerHTML = chipsHtml(); // html-safe: chipsHtml escapes the names
  }

  function onClick(e: Event) {
    var el = e.target && (e.target as Element).closest && (e.target as Element).closest<HTMLElement>('[data-mga]');
    if (!el || !open || !el.closest('.m-ra-sheet')) return;
    var w = el.getAttribute('data-mga');
    if (w === 'cancel') return window.MComponents.dismissSheet();
    if (w === 'hear') return window.MGradeAudio.hear(open.box, M.windowOf(open.at));
    if (w === 'earlier') return move(-1);
    if (w === 'later') return move(1);
    if (w === 'about') return pick(el);
    if (w === 'delete') return save('');
    if (w === 'save') {
      var f = document.getElementById('m-ra-text') as HTMLTextAreaElement | null;
      var text = f ? String(f.value || '').trim() : '';
      // A new comment with no words is nothing to save; an old one emptied is taken away.
      return text || open.id ? save(text) : window.MComponents.dismissSheet();
    }
  }

  if (typeof document !== 'undefined') document.addEventListener('click', onClick);

  return { openSheet: openSheet, isOpen: () => !!open };
})();

window.MGradeAudioComment = MGradeAudioComment; // bridge until the classic files that read it import it
