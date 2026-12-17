// @ts-check
/* Student cards: the list in Class Settings › Student Page, and the printed
   card (docs/plans/student-page-build-plan.md, S0-W1, S3-W1 and S3-F2;
   DECISIONS, "Student cards" and "Card codes the database cannot read").

   One card for each student for the course. Its code opens the student's
   page: scanned from the QR, or typed. The database cannot read a card's
   code, so neither can this screen: the list shows no code, ever. A lost
   card is replaced, never shown again.

   - The list: Student, Card ("Card 2 · Made Nov 12", or No Card Yet) and
     Status (Not Printed, Printed Nov 12, Last Opened Nov 14, Locked, Needs
     a New Card, Past Its Last Day), with Unlock and Print New Card on a
     student's row.
   - Make and Print N Cards: N is the students with no card plus those
     whose card was never printed and never opened. One press makes the
     cards (a new card replaces a never-printed one) and opens the
     browser's print dialog. A code exists only in that moment, so there is
     no making without printing and no preview.
   - Print New Card (one student): stops the student's card and prints a
     new one. For a card that was printed or opened it asks first; a card
     never printed and never opened is replaced without asking, since no
     student can be holding it.
   - New Codes for This Class: asks first, then stops every student's card
     and prints new ones, and makes a first card for a student with none.
     One request for the class, or one for each 250 students (the most the
     function takes). If some students keep their old card, a line names
     them.
   - Unlock, Unlock All: clear a card's lock (five wrong tries in a row, or
     15 in 7 days). Ordinary writes, through the outbox.
   - Print Again: the codes of the last press, held in `_held` below and
     nowhere else, until the teacher leaves this screen (Class Settings
     closes, another tab or class is shown, the teacher signs out, the tab
     closes) or ten minutes pass. After that, printing makes new codes.

   - Cards Work Until: the last day the class's cards open, chosen from a
     menu (DECISIONS, "Student page build answers" 9): End of the Course
     (the class's last reporting date, the default), End of Term (the end of
     the class's reporting period now under way) or Pick a Day…
     (set_cards_work_until, through the outbox).
   - Filters: All, Not Printed, Locked, Never Opened, each with its count,
     coloured by what they mean when they hold any (Not Printed amber,
     Locked red).

   The cards come from shared/data.js (listStudentCards, makeStudentCards,
   markStudentCardsPrinted, unlockStudentCard, unlockAllStudentCards): the
   server's for a signed-in teacher, made on this device in Demo Mode.
   They are read only when this list is on the page: Class Settings builds
   every tab's panel each time it draws, so render() reads nothing itself.
   It looks, a moment after the draw, for its own card on the page
   (_readIfShown), and reads then. After any answer that is not a clean
   success the list is read again, and the buttons stay off until that
   read lands.

   An answer is used only by the screen that asked. While cards are being
   made, a question is up, or codes are held, this file watches for its
   card leaving the page (_watch). If it leaves, even for a moment, a late
   answer draws nothing and prints nothing, a Yes to a question makes
   nothing, and held codes are let go.

   teacher/cm-student-page.js draws render(cid) under the Student Page
   card and summaryHtml(cid) beside it, only for a class whose student page
   is on, and hands over the spCards* actions.

   cardItems and cardHtml are pure and exposed for tests. */
import { CardShow } from './card-show.js';
import { QrSlips } from './qr-slips.js';
import { esc } from '../shared/html.js';

export function focusSelector(/** @type {string} */ selector) {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
  var el = /** @type {HTMLElement | null} */ (document.querySelector(selector));
  if (el && typeof el.focus === 'function') el.focus({ preventScroll: true });
}

export var StudentCards = (function () {
  'use strict';

  var STALE_MS = 60000; // the list is read again when it is drawn after this long
  var HOLD_MS = 10 * 60 * 1000; // Print Again works this long at most
  var BATCH = 250; // the most students teacher-cards takes in one request
  var MAKING = 'Making cards…'; // said while a press is out, or while a Yes waits on the list read before it
  /* cid → { cards, at, loading, looking, making, failed, msg, replaced,
     reads, landed, pressed, again }.

     Reads are numbered: `reads` is the number of the last read begun,
     `landed` the last that came back with a list, `pressed` the number of
     the last read begun before the last press finished. An answer to a read
     numbered `pressed` or lower is older than what the press did, so it is
     dropped and the list is read again. `again`: a read was asked for
     while one was out; it starts when that one lands.

     replaced: after Print New Card or New Codes for This Class, what became
     of each student whose card was named: { cards: enrollment id → { id,
     seq } of the card named, after: the read number that must land before
     anything is said (0: the answer was clean, and the list is already
     right), single: the first name when one student was asked, failed:
     true when nothing was printed }. Each student is then decided from the
     list alone: the card named still there is "still has their old card";
     an unprinted card numbered one more than it is "old card stopped, new
     one not printed". A student is dropped once neither is true. */
  /** @type {Record<string, StudentCardsState>} */
  var _state = {};

  /* The codes of the last press, for Print Again: { cid, items, count,
     until, timer }. Only here, in this variable: never saved, logged or put
     on the page outside the print dialog. `until` is the clock time they
     go; the timer only hurries that along, since a closed lid, a tab in the
     background or an open print dialog can hold a timer back for hours.
     Every use looks at the clock (_heldFor). */
  /** @typedef {{ cid: string, items: StudentCardItem[], count: number, shown: boolean, until: number, timer: number }} StudentCardsHeld */
  /** @type {StudentCardsHeld | null} */
  var _held = null;
  /* The screen that asked: { cid, gen, observer, interval }. gen changes
     whenever that screen goes away. */
  /** @typedef {{ cid: string, gen: number, observer: MutationObserver | null, interval: number | null }} StudentCardsWatch */
  /** @type {StudentCardsWatch | null} */
  var _watch = null;
  var _gen = 0;

  function _st(/** @type {string} */ cid) {
    return (
      _state[cid] ||
      (_state[cid] = {
        cards: null,
        at: 0,
        loading: null,
        looking: false,
        making: null,
        failed: false,
        msg: '',
        // A Yes waiting on the list read: the screen (its watch number) that asked, else null.
        waiting: null,
        replaced: null,
        reads: 0,
        landed: 0,
        pressed: 0,
        again: false,
        filter: 'all',
        // Pick a Day… chosen in the Cards Work Until menu, with no day typed yet.
        picking: false,
      })
    );
  }

  function _rerender() {
    if (typeof DashClassManager === 'undefined' || !DashClassManager.renderClassManager) return;
    // An answer that comes after Class Settings has closed draws nothing.
    if (DashClassManager.classManagerOpen) DashClassManager.renderClassManager();
  }

  function _fmtDay(/** @type {string} */ iso) {
    var t = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso + 'T12:00:00' : iso);
    return isNaN(t.getTime()) ? '' : t.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }

  function _first(/** @type {FvStudent} */ st) {
    return (st.preferred || st.firstName || '').trim();
  }

  function _name(/** @type {FvStudent} */ st) {
    return (_first(st) + ' ' + (st.lastName || '')).trim();
  }

  /** @returns {FvStudent[]} */
  function _roster(/** @type {string} */ cid) {
    return sortStudents(getStudents(cid), 'lastName');
  }

  /* ── The screen that asked ─────────────────────────────────── */

  // True when this class's Student Cards card is on the page now.
  function _onPage(/** @type {string} */ cid) {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return false;
    var el = document.querySelector('.sc-card');
    return !!el && !!(/** @type {HTMLElement} */ (el).dataset) && /** @type {HTMLElement} */ (el).dataset.cid === cid;
  }

  function _shown(/** @type {string} */ cid) {
    if (typeof DashClassManager !== 'undefined' && !DashClassManager.classManagerOpen) return false;
    return _onPage(cid);
  }

  function _unwatch() {
    if (!_watch) return;
    if (_watch.observer) _watch.observer.disconnect();
    if (_watch.interval) clearInterval(_watch.interval);
    _watch = null;
  }

  // Let go of the held codes.
  function _drop() {
    if (!_held) return;
    if (_held.timer) clearTimeout(_held.timer);
    _held = null;
  }

  // The held codes for this class, if their ten minutes have not run out by the clock; else none, and they go.
  function _heldFor(/** @type {string} */ cid) {
    if (_held && Date.now() >= _held.until) _drop();
    return _held && _held.cid === cid ? _held : null;
  }

  // The screen that asked has gone: nothing it asked for is drawn, printed or made, and its codes go.
  function _left() {
    _gen += 1;
    _drop();
    _unwatch();
  }

  function _check() {
    if (_held && Date.now() >= _held.until) {
      _drop();
      if (_watch && !_st(_watch.cid).making) _unwatch();
      _rerender();
    }
    if (_watch && !_shown(_watch.cid)) _left();
  }

  /* Start watching the screen for this class (a press, a question, or
     codes held). Every change to the page is checked, so the card leaving
     the page is seen even if it comes straight back; a timer checks too,
     where the page cannot be watched. */
  function _watchScreen(/** @type {string} */ cid) {
    if (_watch && _watch.cid === cid) return _watch.gen;
    _left();
    _watch = { cid: cid, gen: _gen, observer: null, interval: null };
    if (typeof MutationObserver === 'function' && typeof document !== 'undefined' && document.body) {
      try {
        _watch.observer = new MutationObserver(_check);
        _watch.observer.observe(document.body, { childList: true, subtree: true });
      } catch (e) {
        _watch.observer = null;
      }
    }
    _watch.interval = setInterval(_check, 1000);
    return _watch.gen;
  }

  // True when the answer to a press or a question made under `gen` may still be used.
  function _stillAsking(/** @type {string} */ cid, /** @type {number} */ gen) {
    _check();
    return !!_watch && _watch.cid === cid && _watch.gen === gen && _shown(cid);
  }

  /* ── Reading the cards ─────────────────────────────────────── */

  // Read the class's cards. One read at a time for a class.
  function load(/** @type {string} */ cid) {
    var st = _st(cid);
    if (st.loading) {
      // One read at a time: this one starts when the one out lands, so it begins after whatever asked for it.
      st.again = true;
      return st.loading;
    }
    var mine = ++st.reads;
    st.loading = listStudentCards(cid).then(function (res) {
      st.loading = null;
      // Asked before the last press finished: older than what the press did. Dropped, and read again.
      var stale = mine <= st.pressed;
      if (!stale) {
        st.at = Date.now();
        if (res && Array.isArray(res.data)) {
          st.cards = res.data;
          st.failed = false;
          st.landed = mine;
        } else {
          st.failed = true;
        }
      }
      if (stale || st.again) {
        st.again = false;
        if (_onPage(cid)) load(cid);
        else st.at = 0;
      }
      _rerender();
    });
    return st.loading;
  }

  // A press has finished: any read begun before now is older than what it did.
  function _pressDone(/** @type {StudentCardsState} */ st) {
    st.pressed = st.reads;
  }

  /* After an answer that is not a clean success: read the list again, now
     if it is on the page (its buttons stay off until the read lands), else
     the next time it is drawn. */
  function _readAgain(/** @type {string} */ cid) {
    var st = _st(cid);
    st.at = 0;
    if (_shown(cid)) load(cid);
  }

  /* After a draw: if the card is on the page (the Student Page tab is the
     open one, for this class) and its cards have not been read, or were
     read a minute or more ago, read them. Never in a loop, whether the
     last read worked or not: a failed one waits for Try Again. */
  function _readIfShown(/** @type {string} */ cid) {
    var st = _st(cid);
    if (st.looking || st.loading || st.making) return;
    if (st.at && (st.failed || Date.now() - st.at <= STALE_MS)) return;
    st.looking = true;
    setTimeout(function () {
      st.looking = false;
      if (_onPage(cid) && !st.loading && !st.making) {
        load(cid);
        // Drawn again at once: every button that acts on the list is off, visibly, until the read lands.
        _rerender();
      }
    }, 0);
  }

  /**
   * @template {{ enrollment_id: string }} T
   * @param {T[] | null} cards
   * @returns {Record<string, T>}
   */
  function _byStudent(cards) {
    /** @type {Record<string, T>} */
    var out = {};
    (cards || []).forEach(function (c) {
      if (c && c.enrollment_id) out[c.enrollment_id] = c;
    });
    return out;
  }

  // A card a student may be holding: it was printed (here or anywhere) or opened.
  function _handedOut(/** @type {StudentCardRow | null | undefined} */ card) {
    return !!card && !!(card.printed_at || card.last_opened_at);
  }

  // The students Make and Print is for: no card, or a card never printed and never opened.
  function _toMake(/** @type {FvStudent[]} */ students, /** @type {Record<string, StudentCardRow>} */ byStudent) {
    return students.filter(function (s) {
      return !_handedOut(byStudent[s.id]);
    });
  }

  /* ── The printed card ──────────────────────────────────────── */

  function _className(/** @type {string} */ cid) {
    var c = typeof COURSES !== 'undefined' ? COURSES[cid] : null;
    if (!c) return '';
    var block = typeof courseBlockLabel === 'function' ? courseBlockLabel(c) : '';
    return (c.name || '') + (block ? ' · ' + block : '');
  }

  /* The address a card's QR opens: <site>/s/#<code>, as a slip's is (the
     code sits after # so it never reaches a server log). Demo Mode's cards
     open no real page, so theirs is the student page's own demo. */
  function cardUrl(
    /** @type {StudentCardMade} */ card,
    /** @type {string | null} */ origin,
    /** @type {boolean} */ demo,
  ) {
    if (!demo) return QrSlips.slipUrl(String(card.code), origin || undefined);
    var base = origin || (typeof location !== 'undefined' && location.origin) || 'https://fullvision.ca';
    return base.replace(/\/$/, '') + '/s/#demo-card' + (card.password ? '-password' : '');
  }

  /* One item to print for each card just made, A to Z by last name:
     { id, name, code, url, password, seq }. `made` is makeStudentCards'
     results; only a made card whose code came back is printed. */
  function cardItems(
    /** @type {FvStudent[]} */ students,
    /** @type {StudentCardMade[]} */ made,
    /** @type {string | null} */ origin,
    /** @type {boolean} */ demo,
  ) {
    /** @type {Record<string, StudentCardMade>} */
    var byStudent = {};
    (made || []).forEach(function (r) {
      if (r && r.result === 'made' && r.code && r.card_id) byStudent[r.enrollment_id] = r;
    });
    return (students || [])
      .filter(function (st) {
        return st && byStudent[st.id];
      })
      .map(function (st) {
        var r = byStudent[st.id];
        return {
          id: /** @type {string} */ (r.card_id),
          name: _name(st),
          sortName: ((st.lastName || '') + ' ' + (st.preferred || st.firstName || '')).toLowerCase(),
          code: String(r.code),
          url: cardUrl(r, origin, demo),
          password: r.password ? String(r.password) : '',
          seq: Number(r.seq) > 0 ? Number(r.seq) : null,
        };
      })
      .sort(function (a, b) {
        return a.sortName.localeCompare(b.sortName);
      });
  }

  /* What goes inside one card's cell on the sheet: the student, the class,
     the card number, the QR, and the code to type, with the card's
     password when the student has no birthday or student number on file.
     The cell and its words are the slip's (teacher/qr-slips.css). */
  // html-safe: name, class, card number, address, code and password all esc()'d; svg is vendor qrcode's own rect markup
  function cardHtml(/** @type {StudentCardItem} */ item, /** @type {string} */ className, /** @type {string} */ svg) {
    return (
      '<div class="qs-head"><div class="qs-who"><div class="qs-name">' +
      esc(item.name) +
      '</div><div class="qs-class">' +
      esc(className) +
      '</div></div><div class="qs-what"><div class="qs-title">Student Card</div>' +
      (item.seq ? '<div class="qs-dates">' + esc('Card ' + item.seq) + '</div>' : '') +
      '</div></div>' +
      '<div class="qs-body"><div class="qs-qr" role="img" aria-label="QR code for ' +
      esc(item.name) +
      '">' +
      svg +
      '</div><div class="qs-how"><div class="qs-scan">Scan with your phone camera.</div>' +
      '<div class="qs-type"><span>No camera? Go to ' +
      esc(
        item.url
          .replace(/^https?:\/\//, '')
          .replace(/#.*$/, '')
          .replace(/\/$/, ''),
      ) +
      ' and type</span><strong>' +
      esc(item.code) +
      '</strong></div>' +
      (item.password
        ? '<div class="qs-type qs-pass"><span>Password</span><strong>' + esc(item.password) + '</strong></div>'
        : '') +
      '</div></div>'
    );
  }

  function _print(/** @type {string} */ cid, /** @type {StudentCardItem[]} */ items) {
    var className = _className(cid);
    var course = typeof COURSES !== 'undefined' ? COURSES[cid] : null;
    QrSlips.printSheet(
      items,
      function (/** @type {StudentCardItem} */ item) {
        return cardHtml(item, className, QrSlips.qrSvg(item.url));
      },
      QrSlips.sheetTitle('Student Card', items, '', printClassName(course)),
    );
  }

  // Show on Screen: the cards just made, up on this screen (teacher/card-show.js).
  function _showOnScreen(/** @type {string} */ cid, /** @type {StudentCardItem[]} */ items) {
    if (typeof CardShow === 'undefined') return;
    var className = _className(cid);
    CardShow.open(items, function (/** @type {StudentCardItem} */ item) {
      return cardHtml(item, className, QrSlips.qrSvg(item.url));
    });
  }

  /* ── Making cards: one path for every button ───────────────── */

  /* The list, as it is after a press: each made card in place of the
     student's old one. No code goes into it. */
  function _putMade(/** @type {StudentCardsState} */ st, /** @type {StudentCardMade[]} */ results) {
    var cards = (st.cards || []).slice();
    var now = new Date().toISOString();
    results.forEach(function (r) {
      if (!r || r.result !== 'made' || !r.card_id) return;
      /** @type {StudentCardRow} */
      var card = {
        id: r.card_id,
        enrollment_id: r.enrollment_id,
        created_at: now,
        printed_at: null,
        last_opened_at: null,
        locked_at: null,
        wrong_tries: 0,
        wrong_tries_7d: 0,
        works_until: r.works_until || null,
        needs_new: false,
      };
      if (Number(r.seq) > 0) card.seq = Number(r.seq);
      var at = -1;
      cards.forEach(function (c, i) {
        if (c && c.enrollment_id === r.enrollment_id) at = i;
      });
      if (at >= 0) cards[at] = card;
      else cards.push(card);
    });
    st.cards = cards;
  }

  /* Ask teacher-cards for `asked`, at most BATCH students to a request,
     one request after another. Before each request after the first, the
     screen must still be the one that asked; once one request gets no
     answer, the rest are not sent. Answers every student's result, in the
     order asked: a student whose request was not answered, or not sent, is
     { result: 'unanswered' } (a word of this file's, not the function's). */
  /** @returns {Promise<StudentCardMade[]>} */
  function _askInBatches(/** @type {string} */ cid, /** @type {StudentCardAsk[]} */ asked, /** @type {number} */ gen) {
    /** @type {StudentCardMade[]} */
    var results = [];
    var unanswered = function (/** @type {StudentCardAsk[]} */ items) {
      items.forEach(function (it) {
        results.push({ enrollment_id: it.enrollment_id, result: 'unanswered' });
      });
    };
    var next = function (/** @type {number} */ from) {
      if (from >= asked.length) return Promise.resolve(results);
      if (from > 0 && !_stillAsking(cid, gen)) {
        unanswered(asked.slice(from));
        return Promise.resolve(results);
      }
      var chunk = asked.slice(from, from + BATCH);
      return makeStudentCards(cid, chunk).then(
        function (/** @type {{ data?: { results?: StudentCardMade[] } } | null} */ res) {
          var got = res && res.data && Array.isArray(res.data.results) ? res.data.results : null;
          if (!got) {
            unanswered(asked.slice(from));
            return results;
          }
          var byStudent = _byStudent(got);
          chunk.forEach(function (it) {
            results.push(byStudent[it.enrollment_id] || { enrollment_id: it.enrollment_id, result: 'unanswered' });
          });
          return next(from + BATCH);
        },
      );
    };
    return next(0);
  }

  /* One press: make a card for each of `asked` ([{ enrollment_id,
     replaces }]), then print the ones whose code came back. `replacing` is
     true for Print New Card and New Codes for This Class: a student left
     with the card they had is named afterwards. `show`: the cards go up on
     this screen (Show on Screen) instead of to the printer. Answers how
     many cards were printed or shown. */
  /**
   * @param {string} cid
   * @param {StudentCardAsk[]} asked
   * @param {boolean} replacing
   * @param {boolean} [show]
   */
  function _makeAndPrint(cid, asked, replacing, show) {
    var st = _st(cid);
    if (st.making) return st.making;
    if (!asked.length) return Promise.resolve(0);
    var students = _roster(cid);
    // A new press lets go of the last one's codes. A student an earlier press left without a working new
    // card stays named until the list shows otherwise.
    _drop();
    var gen = _watchScreen(cid);
    if (replacing) {
      var now = _byStudent(st.cards);
      /** @type {StudentCardsReplaced['cards']} */
      var named = st.replaced ? st.replaced.cards : {};
      asked.forEach(function (it) {
        if (!it.replaces) return;
        var c = now[it.enrollment_id];
        named[it.enrollment_id] = {
          id: it.replaces,
          seq: c && c.id === it.replaces && Number(c.seq) > 0 ? Number(c.seq) : null,
        };
      });
      var one =
        asked.length === 1
          ? _roster(cid).filter(function (s) {
              return s.id === asked[0].enrollment_id;
            })[0]
          : null;
      st.replaced = {
        cards: named,
        after: Infinity, // nothing is said while the press is out
        single: one ? _first(one) || _name(one) : null,
        count: asked.length,
        failed: false,
      };
    }
    st.msg = MAKING;
    var couldNot =
      (asked.length === 1 ? 'Could not make the card.' : 'Could not make the cards.') +
      ' Check the connection and try again.';
    st.making = _askInBatches(cid, asked, gen).then(function (results) {
      st.making = null;
      // Any read begun before now is older than this press: its answer is dropped and the list read again.
      _pressDone(st);
      var any = results.some(function (r) {
        return r.result !== 'unanswered';
      });
      if (any) _putMade(st, results);
      // Anything short of every card made with its code (a refusal, no connection, another tab's change,
      // a lost reply not made good): the list this screen holds may be wrong, so it is read again and the
      // next press names the right cards. What became of each student whose card was named is said only
      // once that read has landed: the read that begins next is numbered one more than the last begun.
      var clean = results.every(function (r) {
        return r && r.result === 'made' && r.code;
      });
      if (st.replaced) st.replaced.after = clean ? 0 : st.reads + 1;
      if (!_stillAsking(cid, gen)) {
        // Late: the screen that asked has gone. Nothing is drawn or printed, and the codes go with this
        // answer. The screen there now is drawn as it is, and if it is this class's list, read again:
        // any card that was made shows Not Printed.
        st.msg = '';
        if (st.replaced) st.replaced.after = st.reads + 1;
        _readAgain(cid);
        _rerender();
        return 0;
      }
      var items = any ? cardItems(students, results, null, _demo()) : [];
      if (!items.length) {
        // Replacing: whether the old card is still live is for the list read again to say.
        st.msg = replacing ? '' : couldNot;
        if (st.replaced) st.replaced.failed = true;
        _unwatch();
        _readAgain(cid);
        _rerender();
        return 0;
      }
      st.failed = false;
      st.msg = '';
      _held = {
        cid: cid,
        items: items,
        count: items.length,
        shown: !!show,
        until: Date.now() + HOLD_MS,
        // The timer, when it does fire on time, ends them then.
        timer: setTimeout(function () {
          if (_held) _held.until = 0;
          _check();
        }, HOLD_MS),
      };
      if (show) _showOnScreen(cid, items);
      else _print(cid, items);
      // A card shown on screen is handed out as a printed one is: it leaves Not Printed.
      var ids = items.map(function (item) {
        return item.id;
      });
      markStudentCardsPrinted(cid, ids).then(function (out) {
        var at = out && out.data && out.data.printed_at;
        if (!at) return;
        (st.cards || []).forEach(function (c) {
          if (ids.indexOf(c.id) >= 0) c.printed_at = at;
        });
        if (_shown(cid)) _rerender();
      });
      if (!clean) _readAgain(cid);
      _rerender();
      return items.length;
    });
    _rerender();
    return st.making;
  }

  /* Make and Print N Cards: a card for each student with none, and in
     place of each card never printed and never opened. A second press
     while it is out is the first. */
  function makeAndPrint(/** @type {string} */ cid) {
    var st = _st(cid);
    if (st.making) return st.making;
    // Not while the list is being read: the press would name the cards of a list about to change.
    if (st.loading) return Promise.resolve(0);
    var byStudent = _byStudent(st.cards);
    var asked = _toMake(_roster(cid), byStudent).map(function (s) {
      var c = byStudent[s.id];
      return { enrollment_id: s.id, replaces: c ? c.id : null };
    });
    return _makeAndPrint(cid, asked, false);
  }

  /* Put a question up over the screen. A Yes makes cards only if the
     screen that asked is still there and nothing else is being made; a Yes
     while the list is being read waits for the read to land, so the press
     finishes after it and no older answer lands on top of it. Cancel
     changes nothing. */
  function _ask(/** @type {string} */ cid, /** @type {StudentCardsQuestion} */ q, /** @type {() => void} */ then) {
    var gen = _watchScreen(cid);
    var st = _st(cid);
    var yes = function () {
      var waited = st.waiting === gen;
      if (waited) st.waiting = null;
      if (!_stillAsking(cid, gen) || st.making) {
        if (waited) _rerender();
        return;
      }
      if (st.loading) {
        // A Yes waiting on the read says so (see render), for as long as the screen that asked is showing.
        st.waiting = gen;
        if (!waited) _rerender();
        st.loading.then(yes);
        return;
      }
      then();
    };
    showConfirm(q.title, q.message, q.ok, 'danger', yes);
  }

  // The question Replace Card asks (design section 4; renamed Nov 24 2026: "Print New Card" hid that the old card stops).
  function newCardQuestion(/** @type {string} */ first, /** @type {boolean | undefined} */ show) {
    return {
      title: 'Replace ' + first + '\u2019s Card?',
      message:
        first + '\u2019s card stops working as soon as the new one is made. Everything ' + first + ' has sent stays.',
      ok: show ? 'Replace and Show' : 'Replace and Print',
    };
  }

  // The question New Codes for This Class asks (design section 4): `stop` cards stop, `first` students get their first.
  function newCodesQuestion(/** @type {number} */ stop, /** @type {number} */ first) {
    var all = stop + first;
    return {
      title: all === 1 ? 'New Code for 1 Student?' : 'New Codes for All ' + all + ' Students?',
      message:
        (stop === 1 ? '1 card stops working now. ' : stop + ' cards stop working now. ') +
        (first
          ? first === 1
            ? '1 student gets their first card. '
            : first + ' students get their first card. '
          : '') +
        "Print the new cards and hand them out. Students can't open their page until they have their new card. " +
        'Everything they have sent stays.',
      ok: all === 1 ? 'Make 1 New Card' : 'Make ' + all + ' New Cards',
    };
  }

  /* Print New Card for one student. Answers a promise of how many were
     printed, or null when a question went up instead (its Yes makes it). */
  function printNewCard(
    /** @type {string} */ cid,
    /** @type {string} */ enrollmentId,
    /** @type {boolean | undefined} */ show,
  ) {
    var st = _st(cid);
    if (st.making || st.loading || st.cards === null) return Promise.resolve(0);
    var student = _roster(cid).filter(function (s) {
      return s.id === enrollmentId;
    })[0];
    if (!student) return Promise.resolve(0);
    var card = _byStudent(st.cards)[enrollmentId] || null;
    var asked = [{ enrollment_id: enrollmentId, replaces: card ? card.id : null }];
    if (!_handedOut(card)) return _makeAndPrint(cid, asked, true, show);
    _ask(cid, newCardQuestion(_first(student) || _name(student), show), function () {
      _makeAndPrint(cid, asked, true, show);
    });
    return Promise.resolve(null);
  }

  /* New Codes for This Class: asks first, then a new card for every
     student, each in place of the card the list shows for them. */
  function newCodes(/** @type {string} */ cid) {
    var st = _st(cid);
    if (st.making || st.loading || st.cards === null) return;
    var byStudent = _byStudent(st.cards);
    var students = _roster(cid);
    if (!students.length) return;
    var asked = students.map(function (s) {
      var c = byStudent[s.id];
      return { enrollment_id: s.id, replaces: c ? c.id : null };
    });
    var stop = asked.filter(function (it) {
      return !!it.replaces;
    }).length;
    _ask(cid, newCodesQuestion(stop, asked.length - stop), function () {
      _makeAndPrint(cid, asked, true);
    });
  }

  // The question Print New Cards asks for ticked students: `stop` cards stop, `first` students get their first.
  function newCardsQuestion(
    /** @type {number} */ stop,
    /** @type {number} */ first,
    /** @type {boolean | undefined} */ show,
  ) {
    var all = stop + first;
    return {
      title: stop
        ? all === 1
          ? 'Replace 1 Student\u2019s Card?'
          : 'Replace Cards for ' + all + ' Students?'
        : all === 1
          ? 'Make a Card for 1 Student?'
          : 'Make Cards for ' + all + ' Students?',
      message:
        (stop ? (stop === 1 ? '1 card stops working now. ' : stop + ' cards stop working now. ') : '') +
        (first
          ? first === 1
            ? '1 student gets their first card. '
            : first + ' students get their first card. '
          : '') +
        'Everything they have sent stays.',
      ok: (stop ? 'Replace and ' : 'Make and ') + (show ? 'Show' : 'Print'),
    };
  }

  /* Print New Cards for the students ticked on the list (the Students
     list's bar): asks first, then one press for just those students, each
     card in place of the one the list shows for them. */
  function printNewCards(
    /** @type {string} */ cid,
    /** @type {string[]} */ ids,
    /** @type {(() => void) | undefined} */ onYes,
    /** @type {boolean | undefined} */ show,
  ) {
    var st = _st(cid);
    if (st.making || st.loading || st.cards === null) return;
    var byStudent = _byStudent(st.cards);
    /** @type {Record<string, boolean>} */
    var want = {};
    (ids || []).forEach(function (id) {
      want[id] = true;
    });
    var asked = _roster(cid)
      .filter(function (s) {
        return want[s.id];
      })
      .map(function (s) {
        var c = byStudent[s.id];
        return { enrollment_id: s.id, replaces: c ? c.id : null };
      });
    if (!asked.length) return;
    var stop = asked.filter(function (it) {
      return !!it.replaces;
    }).length;
    _ask(cid, newCardsQuestion(stop, asked.length - stop, show), function () {
      if (onYes) onYes();
      _makeAndPrint(cid, asked, true, show);
    });
  }

  /* Show one filter (the line under Show Overall Grade shows Exceptions).
     A different filter clears the Students list's ticks, so its bar acts only
     on students the teacher can see. */
  function setFilter(/** @type {string} */ cid, /** @type {string} */ value) {
    var st = _st(cid);
    if (st.filter !== value && _sps()) /** @type {NonNullable<ReturnType<typeof _sps>>} */ (_sps()).clearPicked(cid);
    st.filter = value;
  }

  // Print the held codes again. Returns how many were printed.
  function printAgain(/** @type {string} */ cid) {
    _check();
    var held = _heldFor(cid);
    if (!held) return 0;
    _print(cid, held.items);
    held.shown = false; // printed now: the note says so
    return held.count;
  }

  /* ── Unlock ────────────────────────────────────────────────── */

  function _unlocked(/** @type {StudentCardRow} */ card) {
    card.locked_at = null;
    card.wrong_tries = 0;
    card.wrong_tries_7d = 0;
  }

  // Unlock one card. Answers how many were unlocked here.
  function unlock(/** @type {string} */ cid, /** @type {string} */ cardId) {
    var st = _st(cid);
    if (st.making || st.loading) return 0;
    var card = (st.cards || []).filter(function (c) {
      return c && c.id === cardId;
    })[0];
    if (!card || !card.locked_at) return 0;
    _pressDone(st);
    unlockStudentCard(cid, cardId, function () {
      // Refused for good: the list shows what the server has.
      _readAgain(cid);
    }).then(function (out) {
      if (!out || !out.data) return;
      _unlocked(card);
      if (_shown(cid)) _rerender();
    });
    return 1;
  }

  // Unlock every locked card in the class. Answers how many the list showed locked.
  function unlockAll(/** @type {string} */ cid) {
    var st = _st(cid);
    if (st.making || st.loading) return 0;
    var locked = (st.cards || []).filter(function (c) {
      return c && c.locked_at;
    });
    if (!locked.length) return 0;
    _pressDone(st);
    unlockAllStudentCards(cid, function () {
      _readAgain(cid);
    }).then(function (out) {
      if (!out || !out.data) return;
      locked.forEach(_unlocked);
      if (_shown(cid)) _rerender();
    });
    return locked.length;
  }

  /* ── The list ──────────────────────────────────────────────── */

  function _today(/** @type {string} */ cid) {
    return typeof courseToday === 'function' ? courseToday(cid) : new Date().toISOString().slice(0, 10);
  }

  // A card after the first was made to replace one: Reissued.
  function _reissued(/** @type {StudentCardRow | null} */ card) {
    return !!card && Number(card.seq) > 1;
  }

  function _cardText(/** @type {StudentCardRow | null} */ card) {
    if (!card) return 'No Card Yet';
    var made = card.created_at ? (_reissued(card) ? 'Reissued ' : 'Made ') + _fmtDay(card.created_at) : '';
    var seq = Number(card.seq) > 0 ? 'Card ' + Number(card.seq) : '';
    return [seq, made].filter(Boolean).join(' · ');
  }

  // "Locked: 5 wrong tries": the tries that locked it, five in a row or the week's.
  function _lockedText(/** @type {StudentCardRow} */ card) {
    var tries = Number(card.wrong_tries) >= 5 ? Number(card.wrong_tries) : Number(card.wrong_tries_7d) || 0;
    return tries > 0 ? 'Locked: ' + tries + ' wrong tries' : 'Locked';
  }

  function _status(/** @type {string} */ cid, /** @type {StudentCardRow | null} */ card) {
    if (!card) return '';
    if (card.needs_new === true) return 'Needs a New Card';
    if (card.works_until && String(card.works_until).slice(0, 10) < _today(cid)) return 'Past Its Last Day';
    if (card.locked_at) return _lockedText(card);
    if (card.last_opened_at) return 'Last Opened ' + _fmtDay(card.last_opened_at);
    if (card.printed_at) return 'Printed ' + _fmtDay(card.printed_at);
    return 'Not Printed';
  }

  /* One student's row: the box to tick, their name (the button that opens
     their panel, teacher/student-page-students.js), Card and Status, what
     they have done and their Overall Grade, and Unlock on a locked card.
     Print New Card is in the student's panel. */
  function _rowHtml(
    /** @type {string} */ cid,
    /** @type {FvStudent} */ st,
    /** @type {StudentCardRow | null} */ card,
    /** @type {boolean} */ off,
    /** @type {import('../types/strict/L2-24').SpsFacts | null | undefined} */ facts,
  ) {
    var status = _status(cid, card);
    var name = _name(st);
    var dis = off ? ' disabled' : '';
    var sps = _sps();
    var open = !!sps && sps.openStudent(cid) === st.id;
    return (
      '<tr class="sc-row' +
      (card ? '' : ' sc-none') +
      (sps && sps.picked(cid).indexOf(st.id) >= 0 ? ' sps-picked' : '') +
      (open ? ' sps-open-row' : '') +
      '">' +
      (sps ? sps.pickHtml(cid, st) : '') +
      '<th scope="row" class="sc-name">' +
      (sps ? sps.nameHtml(cid, st) : esc(name)) +
      '</th><td class="sc-which' +
      (_reissued(card) ? ' sc-reissued' : '') +
      '">' +
      esc(_cardText(card)) +
      '</td><td class="sc-status">' +
      // Coloured by meaning: locked red, not printed amber.
      (card && card.locked_at && status.indexOf('Locked') === 0
        ? '<span class="sc-lock">' + esc(status) + '</span>'
        : status === 'Not Printed'
          ? '<span class="sc-unprinted">' + esc(status) + '</span>'
          : esc(status)) +
      '</td>' +
      (sps && facts ? sps.cellsHtml(cid, st, facts) : '') +
      '<td class="sc-do">' +
      (card && card.locked_at
        ? '<button type="button" class="cm-action-btn sc-row-btn" data-action="spCardsUnlock" data-card="' +
          esc(card.id) +
          '" aria-label="' +
          esc('Unlock ' + name + '’s Card') +
          '"' +
          dis +
          '>Unlock</button>'
        : '') +
      // Without the Students panel (it is not loaded), Print New Card stays on the row.
      (card && !sps
        ? '<button type="button" class="cm-action-btn sc-row-btn" data-action="spCardsNewCard" data-student="' +
          esc(st.id) +
          '" aria-label="' +
          esc('Replace ' + name + '\u2019s Card') +
          '"' +
          dis +
          '>Replace Card</button>'
        : '') +
      '</td></tr>'
    );
  }

  // The Students list's additions (teacher/student-page-students.js), when that file is loaded.
  function _sps() {
    return typeof StudentPageStudents !== 'undefined' ? StudentPageStudents : null;
  }
  /* ── Filters ───────────────────────────────────────────────── */

  /* Which students each filter shows, and what it says when it shows none.
     Not Printed is the students Make and Print is for (no card, or a card
     never printed and never opened); Never Opened is a card that was
     printed and has not been opened. */
  /** @typedef {{ value: string, label: string, tone?: string, empty: string, shows?: (card: StudentCardRow | null | undefined, student: FvStudent, facts?: import("../types/strict/L2-24.js").SpsFacts) => boolean }} StudentCardsFilter */
  /** @type {StudentCardsFilter[]} */
  var FILTERS = [
    { value: 'all', label: 'All', empty: '' },
    {
      value: 'not_printed',
      label: 'Not Printed',
      tone: 'warn',
      empty: 'Every student has a printed card.',
      shows: function (card) {
        return !_handedOut(card);
      },
    },
    {
      value: 'locked',
      label: 'Locked',
      tone: 'alert',
      empty: 'No cards are locked.',
      shows: function (card) {
        return !!card && !!card.locked_at;
      },
    },
    {
      value: 'never_opened',
      label: 'Never Opened',
      empty: 'Every student with a printed card has opened it.',
      shows: function (card) {
        return !!card && !!card.printed_at && !card.last_opened_at;
      },
    },
  ];

  /* The class's filters: All, then the Students list's own (Feedback Not
     Opened, Questions, Exceptions; teacher/student-page-students.js), then
     the cards'. Each `shows(card, student, facts)`. */
  function _filters(/** @type {string} */ cid) {
    var sps = _sps();
    return [FILTERS[0]].concat(sps ? sps.filters(cid) : [], FILTERS.slice(1));
  }

  function _filter(/** @type {StudentCardsState} */ st, /** @type {string} */ cid) {
    var all = cid ? _filters(cid) : FILTERS;
    return (
      all.filter(function (f) {
        return f.value === st.filter;
      })[0] || all[0]
    );
  }

  function _filterHtml(
    /** @type {StudentCardsState} */ st,
    /** @type {FvStudent[]} */ students,
    /** @type {Record<string, StudentCardRow>} */ byStudent,
    /** @type {string} */ cid,
    /** @type {Record<string, import('../types/strict/L2-24').SpsFacts>} */ facts,
  ) {
    var on = _filter(st, cid).value;
    return (
      '<div class="sc-filters" role="radiogroup" aria-label="Show">' +
      _filters(cid)
        .map(function (f) {
          var n = f.shows
            ? students.filter(function (s) {
                return /** @type {NonNullable<StudentCardsFilter['shows']>} */ (f.shows)(
                  byStudent[s.id],
                  s,
                  facts[s.id],
                );
              }).length
            : students.length;
          var chosen = f.value === on;
          return (
            '<button type="button" class="sc-chip' +
            // The colour says what it means only when there is something in it.
            (f.tone && n ? ' sc-chip-' + f.tone : '') +
            (chosen ? ' active' : '') +
            '" role="radio" aria-checked="' +
            chosen +
            '" data-action="spCardsFilter" data-value="' +
            f.value +
            '">' +
            esc(f.label) +
            ' <span class="sc-count">' +
            n +
            '</span></button>'
          );
        })
        .join('') +
      '</div>'
    );
  }

  /* ── Cards Work Until ──────────────────────────────────────── */

  /* The days the menu offers, from the class's own reporting periods: the
     end of the course (the default: the class's last reporting date, or
     June 30 with none ahead, shared/data.js's rule) and the end of the
     reporting period under way, when that is another day. */
  function _untilDays(/** @type {string} */ cid) {
    var today = _today(cid);
    var course = typeof _demoCardsWorkUntil === 'function' ? _demoCardsWorkUntil(cid) : '';
    var term = '';
    (getReportingTerms(cid) || []).forEach(function (/** @type {{ ends_on: string } | null} */ t) {
      var end = t && /^\d{4}-\d{2}-\d{2}$/.test(t.ends_on) ? t.ends_on : '';
      if (end && end >= today && (!term || end < term)) term = end;
    });
    return { course: course, term: term && term !== course ? term : '' };
  }

  // Which choice the class's day is: 'course', 'term' or 'day'.
  function _untilKind(
    /** @type {string} */ cid,
    /** @type {StudentCardsUntil} */ until,
    /** @type {StudentCardsUntilDays} */ days,
  ) {
    if (!until.chosen || until.chosen === days.course) return 'course';
    if (days.term && until.chosen === days.term) return 'term';
    return 'day';
  }

  /* Cards Work Until, a menu: End of the Course <day>, End of Term <day>
     (when the period under way ends before the course), and Pick a Day…,
     which shows a day box beside it. A day picked before shows in the menu
     by its date. */
  function _untilHtml(/** @type {string} */ cid, /** @type {boolean} */ off) {
    var st = _st(cid);
    var until = getCardsWorkUntil(cid);
    var days = _untilDays(cid);
    var kind = st.picking ? 'day' : _untilKind(cid, until, days);
    var hints = ['A card stops opening after this day.'];
    if (until.date && until.date < _today(cid)) hints.push('That day has passed, so no card opens now.');
    var choices = [
      {
        value: 'course',
        label:
          (until.reporting ? 'End of the Course, ' : 'End of the School Year, ') + _fmtDay(days.course || until.date),
      },
    ];
    if (days.term) choices.push({ value: 'term', label: 'End of Term, ' + _fmtDay(days.term) });
    choices.push({ value: 'day', label: 'Pick a Day…' });
    var dis = off ? ' disabled' : '';
    return (
      '<div class="sc-until">' +
      '<label class="sp-row-title" for="sc-until-pick">Cards Work Until</label>' +
      '<div class="sc-until-row"><select class="cm-input sc-until-pick" id="sc-until-pick"' +
      ' data-action-change="spCardsWorkUntilPick" aria-describedby="sc-until-hint"' +
      dis +
      '>' +
      choices
        .map(function (c) {
          return (
            '<option value="' + c.value + '"' + (c.value === kind ? ' selected' : '') + '>' + esc(c.label) + '</option>'
          );
        })
        .join('') +
      '</select>' +
      (kind === 'day'
        ? '<input type="date" class="cm-input sc-until-date" id="sc-until-date" aria-label="Day"' +
          ' data-action-change="spCardsWorkUntil" aria-describedby="sc-until-hint" value="' +
          esc(until.chosen ? until.date : '') +
          '"' +
          dis +
          '>'
        : '') +
      '</div>' +
      '<div class="cm-hint" id="sc-until-hint">' +
      esc(hints.join(' ')) +
      '</div></div>'
    );
  }

  /* A choice in the Cards Work Until menu: End of the Course goes back to
     the default; End of Term sets that day; Pick a Day… shows the day box,
     and nothing changes until a day is put in it. */
  function pickUntil(/** @type {string} */ cid, /** @type {string} */ choice) {
    var st = _st(cid);
    if (st.making || st.loading) return null;
    if (choice === 'day') {
      st.picking = true;
      _rerender();
      focusSelector('#sc-until-date');
      return null;
    }
    st.picking = false;
    var days = _untilDays(cid);
    /** @type {true | null} */
    var out = null;
    if (choice === 'term' && days.term) out = workUntil(cid, days.term);
    else if (choice === 'course') out = workUntil(cid, null);
    // Nothing to change (it is that day already): the menu is drawn again as it is.
    if (!out) {
      _rerender();
      focusSelector('#sc-until-pick');
    }
    return out;
  }

  /* Set the class's Cards Work Until (null: back to the default). The list
     shows the new day on every card at once; if the server refuses it, the
     list is read again and the day goes back to what the server has. */
  function workUntil(/** @type {string} */ cid, /** @type {string | null} */ date) {
    var st = _st(cid);
    if (st.making || st.loading) return null;
    var now = getCardsWorkUntil(cid);
    if ((now.chosen || null) === (date || null)) return null;
    st.picking = false;
    // A read begun before this change is older than it.
    _pressDone(st);
    /** @type {string | null} */
    var out = null;
    setCardsWorkUntil(cid, date || null, function () {
      _readAgain(cid);
      if (_shown(cid)) _rerender();
    }).then(function (res) {
      if (!res || !res.data) return;
      out = res.data.works_until;
      (st.cards || []).forEach(function (c) {
        c.works_until = out;
      });
      if (_shown(cid)) {
        _rerender();
        focusSelector(
          _untilKind(cid, getCardsWorkUntil(cid), _untilDays(cid)) === 'day' ? '#sc-until-date' : '#sc-until-pick',
        );
      }
    });
    return true;
  }

  // True when the change was one of this card's: the Cards Work Until menu, or its day.
  function handleChange(/** @type {HTMLInputElement} */ el) {
    var act = el && el.dataset ? el.dataset.actionChange : '';
    if (act !== 'spCardsWorkUntil' && act !== 'spCardsWorkUntilPick') return false;
    var box = /** @type {HTMLElement | null} */ (el.closest ? el.closest('[data-cid]') : null);
    var cid = box ? box.dataset.cid : null;
    var value = String(el.value || '');
    if (!cid) return true;
    if (act === 'spCardsWorkUntilPick') {
      if (value === 'course' || value === 'term' || value === 'day') pickUntil(cid, value);
      return true;
    }
    if (!value) workUntil(cid, null);
    else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) workUntil(cid, value);
    return true;
  }

  function _heldLine(/** @type {number} */ n, /** @type {boolean} */ shown) {
    return (
      (n === 1 ? '1 card ' : n + ' cards ') +
      (shown ? (n === 1 ? 'was' : 'were') + ' shown on screen.' : 'went to the printer.') +
      ' Print Again works until you leave this screen. After that, printing makes new codes.'
    );
  }

  function _stillOldLine(/** @type {string[]} */ names) {
    // With the Students panel, Print New Card is in the panel a name opens.
    var how = _sps()
      ? names.length === 1
        ? '. Choose their name, then Replace Card, to try again.'
        : '. Choose each name, then Replace Card, to try again.'
      : names.length === 1
        ? '. Use Replace Card on their row to try again.'
        : '. Use Replace Card on their rows to try again.';
    return names.length === 1
      ? '1 student still has their old card: ' + names[0] + how
      : names.length + ' students still have their old card: ' + names.join(', ') + how;
  }

  // `n` is the number on the Make and Print button.
  function _stoppedLine(/** @type {string[]} */ names, /** @type {string | null} */ single, /** @type {number} */ n) {
    var press = 'Press Make and Print ' + n + (n === 1 ? ' Card' : ' Cards');
    if (single && names.length === 1) {
      return single + "'s old card has stopped, but the new one didn't print. " + press + ' to print it.';
    }
    return names.length === 1
      ? "1 student's old card has stopped and the new one didn't print: " + names[0] + '. ' + press + ' to print it.'
      : names.length +
          " students' old cards have stopped and the new ones didn't print: " +
          names.join(', ') +
          '. ' +
          press +
          ' to print them.';
  }

  /* What became of the students whose card the last Print New Card or New
     Codes for This Class named, decided from the list alone (see `replaced`
     at the top): null while the list read after the press has not landed;
     else the lines to show, A to Z. */
  function _replacedLines(
    /** @type {StudentCardsState} */ st,
    /** @type {FvStudent[]} */ students,
    /** @type {Record<string, StudentCardRow>} */ byStudent,
    /** @type {number} */ n,
  ) {
    var r = st.replaced;
    if (!r) return [];
    if (st.making || (r.after && st.landed < r.after)) return null;
    /** @type {string[]} */
    var old = [];
    /** @type {string[]} */
    var stopped = [];
    students.forEach(function (s) {
      var named = /** @type {StudentCardsReplaced} */ (r).cards[s.id];
      if (!named) return;
      var c = byStudent[s.id];
      if (c && c.id === named.id) old.push(_name(s));
      else if (c && !_handedOut(c) && (named.seq === null || Number(c.seq) === named.seq + 1)) stopped.push(_name(s));
      else delete (/** @type {StudentCardsReplaced} */ (r).cards[s.id]);
    });
    if (!old.length && !stopped.length) {
      st.replaced = null;
      return [];
    }
    var lines = [];
    // Nothing printed, and the list shows the old card still live.
    if (r.failed && old.length) {
      lines.push(
        (r.count === 1 ? 'Could not make the card.' : 'Could not make the cards.') +
          ' Check the connection and try again.',
      );
    }
    if (old.length) lines.push(_stillOldLine(old));
    if (stopped.length) lines.push(_stoppedLine(stopped, r.count === 1 ? r.single : null, n));
    return lines;
  }

  // True while a Yes on this class waits on the list read, and the screen that asked it is this one.
  function _waitingHere(/** @type {StudentCardsState} */ st, /** @type {string} */ cid) {
    return st.waiting !== null && !!_watch && _watch.cid === cid && _watch.gen === st.waiting;
  }

  /* Print Sticker Sheets, the row with its line: under the cards' buttons
     with the student page on, and on its own in Class Settings with it off
     (teacher/cm-student-page.js), since Add Work for the Class is in every
     class. '' with no students, or no sticker sheets on this page. */
  // html-safe: fixed words only
  function stickersHtml(/** @type {string} */ cid) {
    if (!_roster(cid).length || typeof ScanLabels === 'undefined') return '';
    return (
      '<div class="sc-stickers"><span class="cm-hint">Sticker sheets name scanned paper work. They don’t open the student page.</span>' +
      '<button type="button" class="cm-action-btn" data-action="spCardsStickers">Print Sticker Sheets</button></div>'
    );
  }

  // The Student Cards card for a class whose student page is on.
  function render(/** @type {string} */ cid) {
    var st = _st(cid);
    // Another class's card is drawn: the codes held for this screen's class go.
    if (_watch && _watch.cid !== cid) _left();
    _readIfShown(cid);
    var students = _roster(cid);
    var byStudent = _byStudent(st.cards);
    var known = st.cards !== null;
    var n = known ? _toMake(students, byStudent).length : 0;
    var held = !st.making ? _heldFor(cid) : null;
    var failed = st.failed && !st.loading;
    // Nothing that makes or changes a card while one press is out or the list is being read.
    var off = !!st.making || !!st.loading;
    var handedOut =
      known &&
      students.some(function (s) {
        return _handedOut(byStudent[s.id]);
      });
    var locked = known
      ? students.filter(function (s) {
          return byStudent[s.id] && byStudent[s.id].locked_at;
        }).length
      : 0;
    var replaced = known ? _replacedLines(st, students, byStudent, n) : null;
    var notes = [];
    if (st.msg) notes.push(st.msg);
    else if (_waitingHere(st, cid)) notes.push(MAKING);
    else if (held) notes.push(_heldLine(held.count, held.shown));
    if (replaced) notes = notes.concat(replaced);
    else if (known && !st.making && !failed) notes.push('Checking which cards were made…');
    if (!notes.length) {
      if (failed) notes.push('Could not load the cards. Check the connection and try again.');
      else if (!known) notes.push('Loading cards…');
      else if (!students.length) notes.push('No students to make cards for.');
    }
    var dis = off ? ' disabled' : '';
    var sps = _sps();
    if (sps) sps.leave(cid);
    /** @type {Record<string, import('../types/strict/L2-24').SpsFacts>} */
    var facts = known && sps ? sps.classFacts(cid, students) : {};
    var filter = _filter(st, cid);
    var shown = students.filter(function (s) {
      return !filter.shows || filter.shows(byStudent[s.id], s, facts[s.id]);
    });
    var head = sps
      ? sps.headHtml(
          cid,
          shown.map(function (s) {
            return s.id;
          }),
        )
      : { pick: '', rest: '' };
    var panelFor = sps ? sps.openStudent(cid) : null;
    var panelCard = panelFor ? byStudent[panelFor] || null : null;
    return (
      '<div class="cm-section sc-card" data-cid="' +
      esc(cid) +
      '">' +
      '<div class="sc-head"><div class="sc-titles"><h2 class="cm-grade-title" id="sc-title" tabindex="-1">Students</h2>' +
      '<div class="cm-hint">' +
      esc(
        sps
          ? 'Each student’s card, the work they’ve sent, and what their page shows. They scan their card, or type its code, to open their page.'
          : 'One card for each student. They scan it, or type its code, to open their page.',
      ) +
      '</div></div>' +
      '<div class="sc-actions">' +
      (failed ? '<button type="button" class="cm-action-btn" data-action="spCardsRetry">Try Again</button>' : '') +
      (held ? '<button type="button" class="cm-action-btn" data-action="spCardsPrintAgain">Print Again</button>' : '') +
      (locked >= 2
        ? '<button type="button" class="cm-action-btn" data-action="spCardsUnlockAll"' + dis + '>Unlock All</button>'
        : '') +
      (handedOut && students.length
        ? '<button type="button" class="cm-action-btn" data-action="spCardsNewCodes"' +
          dis +
          '>New Codes for This Class</button>'
        : '') +
      (known && n
        ? '<button type="button" class="btn btn-primary" data-action="spCardsMake"' +
          dis +
          '>' +
          esc('Make and Print ' + n + (n === 1 ? ' Card' : ' Cards')) +
          '</button>'
        : '') +
      '</div></div>' +
      (notes.length
        ? '<div class="cm-hint sc-note" role="status">' +
          notes
            .map(function (line) {
              return '<div class="sc-note-line">' + esc(line) + '</div>';
            })
            .join('') +
          '</div>'
        : '') +
      _untilHtml(cid, off) +
      // Sticker Sheets for Scanning (teacher/scan-labels.js): a row of its own
      // under the cards' own buttons, since a sticker is not a card.
      stickersHtml(cid) +
      (known && students.length ? _filterHtml(st, students, byStudent, cid, facts) : '') +
      (known && sps ? sps.barHtml(cid, off) : '') +
      (known && students.length && !shown.length
        ? '<div class="cm-hint sc-empty" role="status">' + esc(filter.empty) + '</div>'
        : '') +
      (known && shown.length
        ? '<div class="sps-table-wrap"><table class="sc-table"><thead><tr>' +
          head.pick +
          '<th scope="col">Student</th><th scope="col">Card</th>' +
          '<th scope="col">Status</th>' +
          head.rest +
          '<th scope="col" class="sc-do" aria-label="Actions"></th></tr></thead><tbody>' +
          shown
            .map(function (s) {
              return _rowHtml(cid, s, byStudent[s.id], off, facts[s.id]);
            })
            .join('') +
          '</tbody></table></div>'
        : '') +
      // The student's panel, beside the list (teacher/student-page-students.js).
      (sps && known
        ? sps.panelHtml(cid, {
            card: panelCard,
            cardText: _cardText(panelCard),
            status: _status(cid, panelCard),
            until: panelCard && panelCard.works_until ? _fmtDay(String(panelCard.works_until).slice(0, 10)) : '',
            off: off,
          })
        : '') +
      '</div>'
    );
  }

  /* ── The summary, beside the Student Page card ──────────────── */

  /* "Cards work until Jan 26, the end of the course.": the class's Cards
     Work Until, named as the end of the course when it is the default (the
     class's last reporting date). */
  function _untilLine(/** @type {string} */ cid) {
    var until = getCardsWorkUntil(cid);
    if (!until.date) return '';
    var day = _fmtDay(until.date);
    if (until.date < _today(cid)) return 'Cards stopped working after ' + day + '.';
    var kind = _untilKind(cid, until, _untilDays(cid));
    if (kind === 'course' && until.reporting) return 'Cards work until ' + day + ', the end of the course.';
    return 'Cards work until ' + day + (kind === 'term' ? ', the end of the term.' : '.');
  }

  /* The Student Cards summary (board "Teacher: Class Settings, Student
     Page"): how many cards are printed and locked, the last day they work,
     and Manage Cards, which goes to the full list (render). It reads the
     same list render does and asks for nothing itself. */
  function summaryHtml(/** @type {string} */ cid) {
    var st = _st(cid);
    var students = _roster(cid);
    var byStudent = _byStudent(st.cards);
    var line;
    if (st.cards === null) line = st.failed && !st.loading ? 'Could not load the cards.' : 'Loading cards…';
    else if (!students.length) line = 'No students yet.';
    else {
      var printed = students.filter(function (s) {
        return _handedOut(byStudent[s.id]);
      }).length;
      var locked = students.filter(function (s) {
        return byStudent[s.id] && byStudent[s.id].locked_at;
      }).length;
      line = printed + ' of ' + students.length + ' printed' + (locked ? ' · ' + locked + ' locked' : '');
    }
    var until = _untilLine(cid);
    return (
      '<div class="cm-section sc-summary" data-cid="' +
      esc(cid) +
      '">' +
      '<h2 class="cm-grade-title">Student Cards</h2>' +
      '<div class="sc-summary-count">' +
      esc(line) +
      '</div>' +
      (until ? '<div class="cm-hint">' + esc(until) + '</div>' : '') +
      '<button type="button" class="btn btn-primary sc-summary-btn" data-action="spCardsManage">Manage Cards</button>' +
      '</div>'
    );
  }

  // Manage Cards: the full list comes into view, with the focus on its heading.
  function _manage() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    var title = document.getElementById('sc-title');
    if (!title) return;
    if (typeof title.scrollIntoView === 'function') title.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (typeof title.focus === 'function') title.focus({ preventScroll: true });
  }

  // True when the click was one of this card's.
  function handleAction(/** @type {string} */ action, /** @type {HTMLElement | null} */ el) {
    var box = /** @type {HTMLElement | null} */ (el && el.closest ? el.closest('[data-cid]') : null);
    var cid = box ? box.dataset.cid : null;
    var data = (el && el.dataset) || {};
    if (action === 'spCardsManage') {
      _manage();
      return true;
    }
    if (action === 'spCardsStickers') {
      if (cid && typeof ScanLabels !== 'undefined') ScanLabels.open(cid);
      return true;
    }
    if (action === 'spCardsMake') {
      if (cid) makeAndPrint(cid);
      return true;
    }
    if (action === 'spCardsPrintAgain') {
      if (cid) printAgain(cid);
      return true;
    }
    if (action === 'spCardsNewCard') {
      if (cid && data.student) printNewCard(cid, data.student, data.show === '1');
      return true;
    }
    if (action === 'spCardsNewCodes') {
      if (cid) newCodes(cid);
      return true;
    }
    if (action === 'spCardsUnlock') {
      if (cid && data.card) unlock(cid, data.card);
      return true;
    }
    if (action === 'spCardsUnlockAll') {
      if (cid) unlockAll(cid);
      return true;
    }
    if (action === 'spCardsFilter') {
      if (cid && data.value) {
        setFilter(cid, data.value);
        _rerender();
        // The redraw makes the chosen filter a new button: the focus goes back to it.
        focusSelector('.sc-filters [data-value="' + data.value + '"]');
      }
      return true;
    }
    if (action === 'spCardsRetry') {
      if (cid) {
        // At once: it does not wait for the list to be a minute old.
        load(cid);
        _rerender();
      }
      return true;
    }
    return false;
  }

  // True while codes are held for Print Again (tests). Looks at the clock, as every use does.
  function _holding(/** @type {string | undefined} */ cid) {
    if (_held && Date.now() >= _held.until) _drop();
    return !!_held && (!cid || _held.cid === cid);
  }

  // The page is going (closed, reloaded, or left for another site): the codes go now.
  function _pagehide() {
    _left();
  }
  // The page came back from the browser's Back cache: what is on screen was drawn before it went, with a
  // Print Again whose codes are gone. It is drawn again.
  function _pageshow(/** @type {PageTransitionEvent} */ e) {
    if (!e || !e.persisted) return;
    _left();
    _rerender();
  }
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('pagehide', _pagehide);
    window.addEventListener('pageshow', _pageshow);
  }

  // Forget every class's cards and any held codes (tests). Signing out leaves the app, and with it these.
  function _reset() {
    _left();
    _state = {};
    if (_sps()) /** @type {NonNullable<ReturnType<typeof _sps>>} */ (_sps())._reset();
  }

  return {
    render: render,
    stickersHtml: stickersHtml,
    summaryHtml: summaryHtml,
    handleAction: handleAction,
    handleChange: handleChange,
    workUntil: workUntil,
    pickUntil: pickUntil,
    load: load,
    makeAndPrint: makeAndPrint,
    printNewCard: printNewCard,
    newCodes: newCodes,
    printNewCards: printNewCards,
    newCardsQuestion: newCardsQuestion,
    setFilter: setFilter,
    unlock: unlock,
    unlockAll: unlockAll,
    printAgain: printAgain,
    cardItems: cardItems,
    cardHtml: cardHtml,
    cardUrl: cardUrl,
    newCardQuestion: newCardQuestion,
    newCodesQuestion: newCodesQuestion,
    _holding: _holding,
    _reset: _reset,
    // The press out for a class, or a promise of 0 with none (tests wait on the press itself, not the clock).
    _making: function (/** @type {string} */ cid) {
      return _st(cid).making || Promise.resolve(0);
    },
    /* What is still to come for the class (every class, with no cid):
       { read } a read waiting to start or out, { press } a press out.
       Tests wait on these, never for a fixed time: a press signs its
       request with WebCrypto, off the event loop, so no fixed number of
       turns outlasts it. */
    _busy: function (/** @type {string | undefined} */ cid) {
      var out = { read: false, press: false };
      (cid ? [cid] : Object.keys(_state)).forEach(function (id) {
        var st = _state[id];
        if (!st) return;
        out.read = out.read || !!(st.looking || st.loading);
        out.press = out.press || !!st.making;
      });
      return out;
    },
    _stoppedLine: _stoppedLine,
    _pagehide: _pagehide,
    _pageshow: _pageshow,
    _setBatch: function (/** @type {number} */ n) {
      BATCH = n > 0 ? n : 250;
    },
  };
})();
if (typeof window !== 'undefined') window.StudentCards = StudentCards;
