// @ts-check
/* cm-keep-menu.js — Class Settings: what the teacher is in the middle of
   stays when Class Settings is drawn again.

   The class's data arriving from the server draws the page again, up to a
   second after a class is picked, and the Competencies tab draws once more
   when its level wording has loaded. That closed Class Actions or a
   student's menu under the teacher's pointer, threw away what the teacher
   was typing in a box, and took the focus off whatever had it, so the next
   key went nowhere (Nov 25, 2026). DashClassManager takes a mark before it
   draws and hands it back after.

   A menu is found again by its button's place among the menu buttons and
   what the button says, in the same class, tab and mode, and the focus goes
   back to the same item. A click or Escape closes menus before anything is
   drawn, so a menu the teacher closed is never opened again.

   The button, switch, menu or box with the focus is found again by its place
   among its kind and what it is (its id, name, hint and data), in the same
   class, tab and mode, and gets the focus back unless the draw put the focus
   somewhere itself. One that is gone, hidden or greyed out leaves the focus
   where the draw left it.

   A box also gets the cursor back. It gets the unsaved typing back only when
   the page still holds the value the typing began from: a draw that saved
   the box, cancelled it, or brought a newer value from the server shows that
   value. Typing put back this way is saved when the teacher leaves the box,
   as typing is. The only thing this file remembers is what each box held
   when the teacher went into it. */
export type CmMenuMark = { at: number; says: string; item: number };
export type CmBoxMark = { was: string; typed: string; from: number | null; to: number | null; scroll: number };
export type CmFocusMark = { tag: string; at: number; is: string; box: CmBoxMark | null };
export type CmMark = { where: string; menu: CmMenuMark | null; focus: CmFocusMark | null };
export type CmBox = HTMLInputElement | HTMLTextAreaElement;

export const CmKeepMenu = (function () {
  'use strict';

  function _buttons(): HTMLElement[] {
    return Array.prototype.slice.call(document.querySelectorAll('#main [data-action="cmStdMenu"]'));
  }

  function _says(btn: HTMLElement) {
    return [btn.textContent, btn.getAttribute('aria-label') || '', JSON.stringify(btn.dataset)].join('|');
  }

  function _markMenu(): CmMenuMark | null {
    var menu = document.querySelector('#main .cm-std-menu:not([hidden])') as HTMLElement | null;
    var wrap = menu && menu.parentElement;
    var btn = (wrap && wrap.querySelector('[data-action="cmStdMenu"]')) as HTMLElement | null;
    if (!menu || !btn) return null;
    var items = Array.prototype.slice.call(menu.querySelectorAll('.cm-std-menu-item'));
    return { at: _buttons().indexOf(btn), says: _says(btn), item: items.indexOf(document.activeElement) };
  }

  function _reopenMenu(m: CmMenuMark, place: (menu: HTMLElement, btn: HTMLElement) => void) {
    var btn = _buttons()[m.at];
    if (!btn || _says(btn) !== m.says) return;
    var menu = (btn.parentElement && btn.parentElement.querySelector('.cm-std-menu')) as HTMLElement | null;
    if (!menu || !menu.hidden) return;
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    place(menu, btn);
    var item = menu.querySelectorAll('.cm-std-menu-item')[m.item] as HTMLElement | undefined;
    if (item) item.focus({ preventScroll: true });
  }

  /**
   * A box the teacher types words or numbers into.
   **/
  function _isBox(el: Element | null): el is CmBox {
    if (!el) return false;
    if (el.tagName === 'TEXTAREA') return true;
    return el.tagName === 'INPUT' && /^(text|search|number|email|url|tel)$/.test((el as HTMLInputElement).type);
  }

  /* What each box held when the teacher went into it: the value the typing
     began from. A box saved in place, with no draw, still carries the value
     it was first drawn with, so that is only the fallback. */
  var _from: WeakMap<Element, string> = new WeakMap();
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function')
    document.addEventListener('focusin', function (e) {
      var el = e.target as Element | null;
      if (_isBox(el)) _from.set(el, el.value);
    });

  function _began(el: CmBox) {
    var from = _from.get(el);
    return from == null ? el.defaultValue : from;
  }

  /**
   * Every control of one kind in Class Settings and its class list.
   **/
  function _all(tag: string): HTMLElement[] {
    var t = tag.toLowerCase();
    return Array.prototype.slice.call(document.querySelectorAll('#main ' + t + ', #sidebar-mount ' + t));
  }

  /** What a control is, whatever it holds or shows.*/
  function _is(el: HTMLElement) {
    var a = function (n: string) {
      return el.getAttribute(n) || '';
    };
    var held = /^(radio|checkbox)$/.test(a('type')) ? a('value') : '';
    return [
      el.tagName,
      a('type'),
      el.id,
      a('name'),
      a('placeholder'),
      a('role'),
      a('href'),
      held,
      JSON.stringify(el.dataset),
    ].join('|');
  }

  function _markBox(el: CmBox): CmBoxMark {
    var from: number | null = null;
    var to: number | null = null;
    try {
      from = el.selectionStart;
      to = el.selectionEnd;
    } catch (e) {
      /* a number box has no cursor to read */
    }
    return { was: _began(el), typed: el.value, from: from, to: to, scroll: el.scrollTop };
  }

  function _markFocus(): CmFocusMark | null {
    var el = document.activeElement as HTMLElement | null;
    if (!el || el === document.body || !el.closest('#main, #sidebar-mount')) return null;
    return { tag: el.tagName, at: _all(el.tagName).indexOf(el), is: _is(el), box: _isBox(el) ? _markBox(el) : null };
  }

  function _again(m: CmFocusMark): HTMLElement | null {
    var all = _all(m.tag);
    if (all[m.at] && _is(all[m.at]) === m.is) return all[m.at];
    var same = all.filter(function (el) {
      return _is(el) === m.is;
    });
    return same.length === 1 ? same[0] : null;
  }

  /* The browser tells the page a box changed only after the teacher's own
     keys, so typing put back by the page is told here, once, when the
     teacher leaves the box without typing more. */
  function _saveOnLeave(el: CmBox) {
    var was = _began(el);
    var told = false;
    el.addEventListener('change', function () {
      told = true;
    });
    el.addEventListener(
      'blur',
      function () {
        if (!told && el.isConnected && el.value !== was) el.dispatchEvent(new Event('change', { bubbles: true }));
      },
      { once: true },
    );
  }

  function _typeAgain(el: CmBox, m: CmBoxMark) {
    _from.set(el, el.value);
    if (m.typed !== m.was && el.value === m.was) {
      el.value = m.typed;
      _saveOnLeave(el);
    }
    try {
      if (m.from != null && m.to != null) el.setSelectionRange(m.from, m.to);
    } catch (e) {
      /* a number box has no cursor to set */
    }
    el.scrollTop = m.scroll;
  }

  function _focusAgain(m: CmFocusMark) {
    var active = document.activeElement;
    if (active && active !== document.body) return; // the draw put the focus somewhere on purpose
    var el = _again(m);
    if (!el || (el as HTMLButtonElement).disabled) return;
    el.focus({ preventScroll: true });
    if (m.box && _isBox(el) && !el.readOnly && document.activeElement === el) _typeAgain(el, m.box);
  }

  /**
   * The open menu and what has the focus, if anything. `where` names the class, tab and mode on screen.
   **/
  function mark(where: string): CmMark {
    return { where: where, menu: _markMenu(), focus: _markFocus() };
  }

  /**
   * Puts back what was marked, after a draw. `place` puts a menu that floats over a scrolling list.
   **/
  function restore(m: CmMark | null, where: string, place: (menu: HTMLElement, btn: HTMLElement) => void) {
    if (!m || m.where !== where) return;
    if (m.menu) _reopenMenu(m.menu, place);
    if (m.focus) _focusAgain(m.focus);
  }

  return { mark: mark, restore: restore, began: _began };
})();

window.CmKeepMenu = CmKeepMenu; // bridge until the classic files that read it import it
