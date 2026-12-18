// @ts-check
/* bulletins-format.js — the words and the focus keepers of Bulletins that
   have no page of their own: day headings, times, the kind label, the header's
   notes, a file's title, and putting keyboard focus back after a redraw. Moved out of
   page-bulletins.js unchanged; the Bulletins page and the Dashboard's tile
   (dash-bulletins.js) both read it. */
import type { Bulletin } from '../shared/data-bulletins.ts';
export const BulletinsFormat = (function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  /* ── Words ───────────────────────────────────────────────────── */

  function _pad(n: number) {
    return String(n).padStart(2, '0');
  }
  function _dayOf(ymd: string): Date | null {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ''));
    return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
  }
  /** "Thu, Nov 19"*/
  function dateLabel(ymd: string) {
    var d = _dayOf(ymd);
    return d ? DAYS[d.getDay()] + ', ' + MONTHS[d.getMonth()] + ' ' + d.getDate() : '';
  }
  function _timeOf(iso: string) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    var h = d.getHours();
    return (h % 12 || 12) + ':' + _pad(d.getMinutes()) + (h < 12 ? ' a.m.' : ' p.m.');
  }

  /**
   * The heading a bulletin sits under: Today, Yesterday, a weekday for the last
   * six days, else the date ("Fri, Dec 4"), as every phone and desktop list words a day.
   *
   */
  function dayHeading(iso: string, now?: Date) {
    var at = new Date(iso);
    if (isNaN(at.getTime())) return '';
    var today = now || new Date();
    var a = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
    var t = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    var back = Math.round((t - a) / 86400000);
    if (back === 0) return 'Today';
    if (back === 1) return 'Yesterday';
    if (back > 1 && back < 7) return DAY_NAMES[at.getDay()];
    return (
      DAYS[at.getDay()] +
      ', ' +
      MONTHS[at.getMonth()] +
      ' ' +
      at.getDate() +
      (at.getFullYear() !== today.getFullYear() ? ', ' + at.getFullYear() : '')
    );
  }

  /**
   * When a returned bulletin was written, for "Your bulletin from …": the time
   * today, else the day with it ("yesterday at 12:17 p.m.", "Monday at 12:17 p.m.").
   *
   */
  function returnedWhen(iso: string, now?: Date) {
    var day = dayHeading(iso, now);
    var t = _timeOf(iso);
    if (!day || day === 'Today') return t;
    return (day === 'Yesterday' ? 'yesterday' : day) + ' at ' + t;
  }

  /**
   * The time on a bulletin: the time today, else the weekday and time.
   *
   */
  function timeLabel(iso: string, now?: Date) {
    var h = dayHeading(iso, now);
    if (!h) return '';
    var t = _timeOf(iso);
    return h === 'Today' ? t : h === 'Yesterday' ? 'Yesterday ' + t : h + ' ' + t;
  }

  /**
   * The small grey label above a bulletin: Announcement, Reminder · Until
   * Thu, Nov 19, or Photo of the Board (an announcement that is only a
   * photo, with or without a caption).
   **/
  function kindLabel(b: Bulletin) {
    if (b.kind === 'reminder') return b.pinned_until ? 'Reminder · Until ' + dateLabel(b.pinned_until) : 'Reminder';
    var files = b.files || [];
    if (!b.link_url && files.length === 1 && files[0].kind === 'photo') return 'Photo of the Board';
    return 'Announcement';
  }

  /**
   * The header's notes: the Have No Card Yet
   * count, and the students not counted (names when one or two, else a count).
   **/
  function headerNotes(
    meta: { no_card: number; paused: number },
    pausedNames: string[],
  ): { noCard: string; paused: string } {
    var paused = Number(meta.paused) || 0;
    var text = '';
    if (paused > 0) {
      var names = (pausedNames || []).filter(Boolean);
      if (names.length === paused && paused <= 2) text = names.join(' and ') + ' Not Counted (Page Paused)';
      else text = paused + ' Not Counted (Page Paused)';
    }
    return { noCard: meta.no_card > 0 ? meta.no_card + ' Have No Card Yet' : '', paused: text };
  }

  /**
   * A file's name as students see it: without its ending, cleaned up.
   **/
  function fileTitle(name: string, isPdf: boolean) {
    var t = String(name || '')
      .replace(/\.[A-Za-z0-9]{1,5}$/, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return (t || (isPdf ? 'PDF' : 'Photo')).slice(0, BULLETIN_NAME_MAX);
  }

  /* ── Keeping focus across a redraw ───────────────────────────── */

  /**
   * What has keyboard focus inside `root`, as something that can be found again
   * after that markup is drawn anew (a redraw must not drop focus on the page).
   **/
  function _focusSpec(root: Element | null): Record<string, string> | null {
    var a = document.activeElement as HTMLElement | null;
    if (!a || a === document.body || !root || !root.contains(a)) return null;
    var art = a.closest ? a.closest('[data-bulletin-id]') : null;
    return {
      id: a.id || '',
      action: a.getAttribute('data-bulletin') || '',
      did: a.getAttribute('data-id') || '',
      kind: a.getAttribute('data-kind') || '',
      index: a.getAttribute('data-index') || '',
      art: art ? (art.getAttribute('data-bulletin-id') as string) : '',
    };
  }

  /**
   * The control of a bulletin, found by its action.
   **/
  function _controlOf(root: Element | null, bid: string, action: string): HTMLElement | null {
    if (!root) return null;
    var cards = root.querySelectorAll('[data-bulletin-id]');
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].getAttribute('data-bulletin-id') !== bid) continue;
      var all = cards[i].querySelectorAll('[data-bulletin]');
      for (var j = 0; j < all.length; j++)
        if (all[j].getAttribute('data-bulletin') === action) return all[j] as HTMLElement;
    }
    return null;
  }

  /**
   * Put focus back on what had it (see _focusSpec); when that control is gone,
   * on its bulletin's ⋯ button. true when something took focus.
   **/
  function _applyFocus(root: Element | null, spec: Record<string, string> | null) {
    if (!root || !spec) return false;
    var found: HTMLElement | null = null;
    if (spec.id) found = document.getElementById(spec.id);
    else {
      var all = root.querySelectorAll('[data-bulletin]');
      for (var i = 0; i < all.length && !found; i++) {
        var n = all[i] as HTMLButtonElement;
        if (
          n.getAttribute('data-bulletin') === spec.action &&
          (n.getAttribute('data-id') || '') === spec.did &&
          (n.getAttribute('data-kind') || '') === spec.kind &&
          (n.getAttribute('data-index') || '') === spec.index &&
          !n.disabled &&
          !n.closest('[hidden]')
        )
          found = n;
      }
    }
    if (!found && spec.art) found = _controlOf(root, spec.art, 'menu');
    if (found && typeof found.focus === 'function') {
      found.focus();
      return true;
    }
    return false;
  }

  /**
   * The menu item an arrow key moves to from the one with focus (ArrowDown and
   * ArrowUp wrap; Home and End go to the ends), or null when the key is not
   * one of those or focus is not in a menu.
   **/
  function menuStep(from: Element | null, key: string) {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(key) < 0) return null;
    var menu = from && from.closest ? from.closest('.bulletin-menu') : null;
    if (!menu) return null;
    var items: (HTMLElement | null)[] = [].slice.call(menu.querySelectorAll('[role="menuitem"]')).filter(function (
      n: HTMLButtonElement,
    ) {
      return !n.disabled;
    });
    if (!items.length) return null;
    var at = items.indexOf(from as HTMLElement | null);
    var to =
      key === 'Home'
        ? 0
        : key === 'End'
          ? items.length - 1
          : key === 'ArrowDown'
            ? (at + 1) % items.length
            : (at - 1 + items.length) % items.length;
    return items[to];
  }

  /**
   * True when focus has gone to somewhere that is not the ⋯ button or its menu
   * (so an open menu should close). Focus going to nothing (a redraw) is not
   * leaving.
   * @param to the element that took focus, or null
   */
  function leftMenu(to: EventTarget | null) {
    return !!to && !!(to as Element).closest && !(to as Element).closest('.bulletin-more');
  }

  /**
   * A bulletin's card on the page, by its id.
   **/
  function cardOf(id: string): HTMLElement | null {
    var cards = document.querySelectorAll('.bulletin-post');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i] as HTMLElement;
      if (c.dataset.bulletinId === id) return c;
    }
    return null;
  }

  return {
    cardOf: cardOf,
    menuStep: menuStep,
    leftMenu: leftMenu,
    dateLabel: dateLabel,
    dayHeading: dayHeading,
    returnedWhen: returnedWhen,
    timeLabel: timeLabel,
    kindLabel: kindLabel,
    headerNotes: headerNotes,
    fileTitle: fileTitle,
    focusSpec: _focusSpec,
    controlOf: _controlOf,
    applyFocus: _applyFocus,
  };
})();

window.BulletinsFormat = BulletinsFormat; // bridge until the classic files that read it import it
