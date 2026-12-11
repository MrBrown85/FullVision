// @ts-check
/* team-dialog.js — the shell Groups Asking and Change Groups draw in: a dimmed page, a white dialog with a
   head, a body and a foot (artboards 58 and 71). It keeps the focus inside, closes on Esc and a click on the
   dimmed page, and gives the focus back to what opened it (FocusBack). The caller draws the three parts and
   wires its own buttons; this file knows no groups.

   TeamDialog.open({ id, width, labelledBy, html, onClose, onEscape }) → { el, close }
     html     the dialog's whole inside: .team-head, .team-body, .team-foot
     onEscape  asked first on Esc; true when it used the key (a menu closed), so the dialog stays
     close()  removes it and calls onClose once
   TeamDialog.current()   the open dialog's element, or null */
export const TeamDialog = (function () {
  'use strict';

  /** @type {{ el: HTMLElement, close: () => void } | null} */
  var _open = null;

  /** @param {HTMLElement} root @param {KeyboardEvent} e */
  function trap(root, e) {
    if (e.key !== 'Tab') return;
    var items = Array.prototype.slice.call(
      root.querySelectorAll('button:not([disabled]), [tabindex="0"], input, select'),
    );
    var list = /** @type {HTMLElement[]} */ (items).filter(function (el) {
      return el.offsetParent !== null || el === document.activeElement;
    });
    if (!list.length) return;
    var first = list[0];
    var last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /** @param {{ id: string, width: number, labelledBy: string, html: string, onClose?: () => void, onEscape?: () => boolean }} o */
  function open(o) {
    if (_open) _open.close();
    var back = window.FocusBack ? FocusBack.from(document.activeElement) : function () {};
    var overlay = document.createElement('div');
    overlay.className = 'team-overlay';
    overlay.id = o.id;
    // html-safe: the caller escapes every name and title it puts in
    overlay.innerHTML =
      '<section class="team-dialog" role="dialog" aria-modal="true" aria-labelledby="' +
      o.labelledBy +
      '" style="--team-w:' +
      o.width +
      'px">' +
      o.html +
      '</section>';
    document.body.appendChild(overlay);
    var done = false;
    /** @param {KeyboardEvent} e */
    function key(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        // A menu open inside the dialog takes the first Esc.
        if (!(o.onEscape && o.onEscape())) close();
      } else trap(overlay, e);
    }
    function close() {
      if (done) return;
      done = true;
      document.removeEventListener('keydown', key, true);
      overlay.remove();
      if (_open && _open.el === overlay) _open = null;
      back();
      if (o.onClose) o.onClose();
    }
    overlay.addEventListener('mousedown', function (e) {
      if (e.target === overlay) close();
    });
    document.addEventListener('keydown', key, true);
    _open = { el: overlay, close: close };
    var first = overlay.querySelector('[data-team-first]') || overlay.querySelector('button');
    if (first) /** @type {HTMLElement} */ (first).focus({ preventScroll: true });
    return _open;
  }

  return {
    open: open,
    current: function () {
      return _open ? _open.el : null;
    },
  };
})();

window.TeamDialog = TeamDialog; // bridge until the classic files that read it import it
