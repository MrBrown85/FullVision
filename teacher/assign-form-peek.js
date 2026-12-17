// @ts-check
/* assign-form-peek.js: the ways in on "<First Name> Sees", the student's card beside the Student Work card
   (docs/plans/student-work-card-plan.md, slice F1; board "Student Work on the Assessment Form", Main). The buttons
   follow the ticks of What Can They Send?; the first is filled. Pointing at or focusing a tick lights its button.
   Work Together shows when students make their own groups. Nothing here is saved. */
import { esc } from '../shared/html.js';

export const AssignFormPeek = (function () {
  'use strict';
  var win = /** @type {any} */ (window);

  /** @type {Record<string, string>} */
  var ICON = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0"></path><path d="M12 18v3"></path>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"></path><path d="M14 3v5h5"></path>',
    camera:
      '<rect x="3" y="7" width="18" height="13" rx="2"></rect><path d="M8 7l2-3h4l2 3"></path><circle cx="12" cy="13.5" r="3.5"></circle>',
    write: '<path d="M17 3l4 4L8 20H4v-4z"></path>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"></path><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"></path>',
    people:
      '<circle cx="9" cy="8" r="3.5"></circle><path d="M2.5 20a6.5 6.5 0 0 1 13 0"></path><path d="M16 4.5a3.5 3.5 0 0 1 0 7"></path><path d="M18 14a6.5 6.5 0 0 1 3.5 6"></path>',
  };
  // Each button: its icon, its words, and the tick that lights it.
  /** @type {Record<string, string[]>} */
  var BTN = {
    mic: ['mic', 'Record Here', 'recording'],
    cam: ['camera', 'Use the Camera', 'photos'],
    file: ['file', 'Choose a File', 'files'],
    write: ['write', 'Write It Here', 'writing'],
    link: ['link', 'Paste a Link', 'link'],
  };

  /** @param {string} name */
  function icon(name) {
    return (
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      ICON[name] +
      '</svg>'
    );
  }

  /* The order the student page draws them in: a recording first; else the camera; Choose a File for what is already
     made (a saved photo, a file, a recording); the camera after it on a recording piece; then writing and a link. */
  /** @param {any} k */
  function order(k) {
    var out = [];
    if (k.recording) out.push('mic');
    if (k.photos && !k.recording) out.push('cam');
    if (k.photos || k.files || k.writing || k.recording) out.push('file');
    if (k.photos && k.recording) out.push('cam');
    if (k.writing) out.push('write');
    if (k.link) out.push('link');
    return out;
  }

  /** The send block for a piece that takes work, as the form stands. @param {any} w */
  function sendHtml(w) {
    if (!w || w.students_send === 'nothing' || !win.AssignFormCard) return '';
    var k = win.AssignFormCard.kinds(w);
    var list = order(k);
    // Photos alone: the line the student page shows under the camera.
    var only = k.photos && !k.files && !k.writing && !k.recording && !k.link;
    return (
      '<div class="af-peek-send">' +
      list
        .map(function (name, i) {
          var b = BTN[name];
          return (
            '<span class="af-peek-btn' +
            (i === 0 ? '' : ' is-tint') +
            '" data-peek="' +
            b[2] +
            '">' +
            icon(b[0]) +
            esc(b[1]) +
            '</span>'
          );
        })
        .join('') +
      (only ? '<span class="af-peek-hint">Take a photo of each page.</span>' : '') +
      '</div>'
    );
  }

  /** Work Together, when students make their own groups. @param {any} w @param {boolean} on */
  function togetherHtml(w, on) {
    if (!on || !w || w.students_send === 'nothing') return '';
    return (
      '<div class="af-peek-send"><span class="af-peek-sub">Work Together</span>' +
      '<span class="af-peek-btn is-line">' +
      icon('people') +
      'Start or Join a Group</span></div>'
    );
  }

  /** @param {Event} e @param {boolean} on */
  function light(e, on) {
    var t = /** @type {any} */ (e.target);
    var kind = t && t.closest ? t.closest('.af-sw-kind') : null;
    if (!kind) return;
    var btn = document.querySelector('.af-work-peek [data-peek="' + kind.dataset.value + '"]');
    if (btn) btn.classList.toggle('is-hot', on);
  }
  ['mouseover', 'focusin'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      light(e, true);
    });
  });
  ['mouseout', 'focusout'].forEach(function (type) {
    document.addEventListener(type, function (e) {
      light(e, false);
    });
  });

  return { sendHtml: sendHtml, togetherHtml: togetherHtml };
})();

window.AssignFormPeek = AssignFormPeek; // bridge until the classic files that read it import it
