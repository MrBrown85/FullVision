// @ts-check
/* Writes Later in a quiz's card (Quiz Answers Board, slice H2; the Hold and Corrections artboards' status row, without
   Hold for Other Classes: docs/decisions/2026-12-05-quiz-no-linked-blocks.md and 2026-12-08-quiz-writes-later.md).

   For a student who has not sent it, the status row is Missing | Excused | Writes Later. Writes Later gives the
   student a day (tomorrow, at first) and shows "On <day>" to change it; pressed again it takes the day off. A day and
   Missing or Excused do not stand together: Writes Later takes the status off, and Missing or Excused takes the day
   off. The list reads "Writes Dec 9" for that student, and while a classmate may still write it the card's bar says
   who the answers wait for. The day is kept by shared/data-quiz-later.js (QuizLater); a status through Grader, as the
   card's own buttons write it. Text reaches the HTML only through esc. Dark until the quizCard and quizBlocks build
   switches are on. */
import { esc } from '../shared/html.js';

export const QuizCardLater = (function () {
  'use strict';

  const G = /** @type {any} */ (window);
  const SVG = '<svg class="quiz-grade-icon" viewBox="0 0 16 16" aria-hidden="true">';
  const CALENDAR =
    SVG + '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/></svg>';
  const CLOCK = SVG + '<circle cx="8" cy="8" r="6"/><path d="M8 4.8V8l2.2 1.4"/></svg>';
  const CHEVRON = SVG + '<path d="M4 6l4 4 4-4"/></svg>';

  /** @param {any} v the card's view (QuizCardGrade.read) */
  const _on = v => !!G.QuizLater && G.QuizLater.on(v.m.cid) && !v.m.a.isDraft;

  /** The day after the class's today, 'YYYY-MM-DD'. @param {string} cid */
  function _tomorrow(cid) {
    const d = new Date(G.courseToday(cid) + 'T12:00:00');
    d.setDate(d.getDate() + 1);
    const p = (/** @type {number} */ n) => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /** The third segment of a not-sent student's status row. @param {any} v */
  function button(v) {
    if (!_on(v)) return '';
    const s = v.s;
    const on = !!G.QuizLater.day(v.m.cid, v.m.aid, s.sid) && s.status !== 'NS' && s.status !== 'EXC';
    return (
      '<span class="grader-status-sep" aria-hidden="true"></span><button type="button" class="grader-status-btn' +
      (on ? ' is-on is-later' : '') +
      '" data-ql="later" data-sid="' +
      esc(s.sid) +
      '" aria-pressed="' +
      on +
      '">' +
      CALENDAR +
      'Writes Later</button>'
    );
  }

  /** "On <day>" after the status row, while the student has a day. @param {any} v */
  function day(v) {
    if (!_on(v)) return '';
    const s = v.s;
    const d = G.QuizLater.day(v.m.cid, v.m.aid, s.sid);
    if (!d || s.status === 'NS' || s.status === 'EXC') return '';
    return (
      '<label class="quiz-grade-later"><span>On</span><input type="date" class="quiz-grade-date" data-ql="day" min="' +
      esc(G.courseToday(v.m.cid)) +
      '" data-sid="' +
      esc(s.sid) +
      '" value="' +
      esc(d) +
      '" aria-label="' +
      esc('Day ' + s.first + ' writes it') +
      '"></label>'
    );
  }

  /** "Writes Dec 9" for a student who has not sent it and has a day, else ''. @param {any} v @param {any} s */
  function word(v, s) {
    if (!_on(v) || s.sug.tries.length || s.status === 'NS' || s.status === 'EXC') return '';
    const d = G.QuizLater.day(v.m.cid, v.m.aid, s.sid);
    return d ? G.QuizLater.word(v.m.cid, d) : '';
  }

  /** The Results Screen's Sent figure for a student with a day, in the list's own ink as the card's list has it:
   * "Writes Dec 9", else ''. @param {any} m the results' model (QuizResults.model) @param {any} s its student */
  function sent(m, s) {
    const w = word({ m: m }, s);
    return w ? '<span class="quiz-later">' + esc(w) + '</span>' : '';
  }

  let _menu = ''; // the piece whose "Answers Wait For" menu is open

  /** One way to release the answers: a menu item. @param {string} how @param {any} s @param {string} icon @param {string} words */
  function _item(how, s, icon, words) {
    return (
      '<button type="button" class="assess-menu-item" role="menuitem" data-ql="release" data-how="' +
      how +
      '" data-sid="' +
      esc(s.sid) +
      '">' +
      icon +
      esc(words) +
      '</button>'
    );
  }

  /**
   * "Answers Wait for Ethan" on the card's bar, while a classmate is still writing it. It opens a menu with what
   * releases the answers, for each: Show Ethan's Answers (a try to confirm), or Mark Ethan Missing; Excuse Ethan; Take
   * Ethan's Day Off. @param {any} v
   */
  function chip(v) {
    if (!_on(v)) return '';
    const who = G.QuizLater.waiting(v.m.cid, v.m.aid)
      .map((/** @type {string} */ sid) => v.m.students.find((/** @type {any} */ x) => x.sid === sid))
      .filter(Boolean);
    if (!who.length) return '';
    const first = who.map((/** @type {any} */ x) => x.first);
    const names = first.length > 1 ? first.slice(0, -1).join(', ') + ' and ' + first[first.length - 1] : first[0];
    const words = esc('Answers Wait for ' + names);
    const open = _menu === v.m.aid;
    const menu = open
      ? '<div class="assess-menu quiz-grade-wait-menu" role="menu" aria-label="' +
        words +
        '">' +
        who
          .map(
            (/** @type {any} */ s, /** @type {number} */ i) =>
              (i ? '<div class="assess-menu-sep" role="separator"></div>' : '') +
              (s.sug.tries.length
                ? _item('show', s, LINE_ICONS.student, 'Show ' + s.first + '’s Answers')
                : _item('missing', s, LINE_ICONS.missing, 'Mark ' + s.first + ' Missing')) +
              _item('excused', s, LINE_ICONS.excused, 'Excuse ' + s.first) +
              _item('dayoff', s, CALENDAR, 'Take ' + s.first + '’s Day Off'),
          )
          .join('') +
        '</div>'
      : '';
    return (
      '<span class="quiz-grade-wait-wrap"><button type="button" class="quiz-grade-wait" data-ql="wait" title="' +
      words +
      '" aria-haspopup="menu" aria-expanded="' +
      open +
      '">' +
      CLOCK +
      '<span>' +
      words +
      '</span>' +
      CHEVRON +
      '</button>' +
      menu +
      '</span>'
    );
  }

  /* ── Acting ────────────────────────────────────────────────── */

  /** @param {HTMLElement} el */
  function _mine(el) {
    const mount = /** @type {HTMLElement | null} */ (el.closest('.quiz-grade'));
    return mount ? { cid: mount.dataset.cid || '', aid: mount.dataset.aid || '', sid: el.dataset.sid || '' } : null;
  }

  /** Writes Later pressed: a day (taking Missing or Excused off first), or, pressed again, none. @param {HTMLElement} el */
  function _toggle(el) {
    const at = _mine(el);
    if (!at) return;
    const status = G.getAssignmentStatus(at.cid, at.sid, at.aid);
    const has = !!G.QuizLater.day(at.cid, at.aid, at.sid) && status !== 'NS' && status !== 'EXC';
    if (!has && (status === 'NS' || status === 'EXC')) G.Grader.setStatus(at.cid, at.sid, at.aid, null);
    G.QuizLater.set(at.cid, at.aid, at.sid, has ? null : G.QuizLater.day(at.cid, at.aid, at.sid) || _tomorrow(at.cid));
    G.QuizCardGrade.redraw(at.aid, '[data-ql="later"][data-sid="' + G.CSS['escape'](at.sid) + '"]');
  }

  /** Missing or Excused turned on for a student with a day: the day comes off first (the card's own click sets the
   * status after this, in the bubble). @param {HTMLElement} el */
  function _status(el) {
    const at = _mine(el);
    const to = el.dataset.status;
    if (!at || (to !== 'NS' && to !== 'EXC') || G.getAssignmentStatus(at.cid, at.sid, at.aid) === to) return;
    if (G.QuizLater.day(at.cid, at.aid, at.sid)) G.QuizLater.set(at.cid, at.aid, at.sid, null);
  }

  /** A day picked. A cleared field, or a day before today (QuizLater.set refuses it), puts the day back. @param {HTMLInputElement} el */
  function _day(el) {
    const at = _mine(el);
    if (!at) return;
    if (/^\d{4}-\d{2}-\d{2}$/.test(el.value)) G.QuizLater.set(at.cid, at.aid, at.sid, el.value);
    G.QuizCardGrade.redraw(at.aid, '[data-ql="day"][data-sid="' + G.CSS['escape'](at.sid) + '"]');
  }

  /** The menu opened or shut, the focus on its first item or back on the chip. @param {string} aid @param {boolean} open */
  function _showMenu(aid, open) {
    _menu = open ? aid : '';
    G.QuizCardGrade.redraw(aid, open ? '.quiz-grade-wait-menu [data-ql="release"]' : '[data-ql="wait"]');
  }

  /** A way to release the answers, from the menu. @param {HTMLElement} el */
  function _release(el) {
    const at = _mine(el);
    if (!at) return;
    _menu = '';
    const how = el.dataset.how;
    if (how === 'show') {
      Object.assign(G.QuizCardGrade.state(at.aid) || {}, { sid: at.sid, view: 'student' });
      return G.QuizCardGrade.redraw(at.aid, '.quiz-grade-title');
    }
    // Missing or Excused wins over the day; the day comes off too, so it does not come back with the status taken off.
    G.QuizLater.set(at.cid, at.aid, at.sid, null);
    if (how === 'missing' || how === 'excused')
      G.Grader.setStatus(at.cid, at.sid, at.aid, how === 'missing' ? 'NS' : 'EXC');
    G.QuizCardGrade.redraw(at.aid, '[data-ql="wait"]');
  }

  document.addEventListener('click', e => {
    const t = /** @type {HTMLElement} */ (e.target);
    const el = t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('[data-ql]')) : null;
    const act = el && el.dataset.ql;
    if (act === 'later') return _toggle(/** @type {HTMLElement} */ (el));
    if (act === 'wait') {
      const at = _mine(/** @type {HTMLElement} */ (el));
      return void (at && _showMenu(at.aid, _menu !== at.aid));
    }
    if (act === 'release') return _release(/** @type {HTMLElement} */ (el));
    // A click anywhere else shuts an open menu.
    if (_menu && !(t && t.closest && t.closest('.quiz-grade-wait-wrap'))) {
      const aid = _menu;
      _menu = '';
      G.QuizCardGrade.redraw(aid);
    }
  });
  document.addEventListener('keydown', e => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (e.key !== 'Escape' || !_menu || !(t && t.closest && t.closest('.quiz-grade-wait-wrap'))) return;
    e.preventDefault();
    _showMenu(_menu, false);
  });
  document.addEventListener(
    'click',
    e => {
      const t = /** @type {HTMLElement} */ (e.target);
      const el =
        t && t.closest ? /** @type {HTMLElement | null} */ (t.closest('.quiz-grade [data-qg="status"]')) : null;
      if (el && G.QuizLater && G.QuizLater.on(_mine(el)?.cid || '')) _status(el);
    },
    true,
  );
  document.addEventListener('change', e => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el && el.dataset && el.dataset.ql === 'day' && el.closest('.quiz-grade')) _day(el);
  });

  return { button, day, word, sent, chip };
})();

window.QuizCardLater = QuizCardLater; // bridge until the classic files that read it import it
