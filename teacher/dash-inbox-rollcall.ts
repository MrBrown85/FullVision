// @ts-check
/* dash-inbox-rollcall.js — the Inbox's Roll Call (slice I2 of
   docs/plans/inbox-redesign-plan.md; board Rev-RollCall). The whole class for
   one assessment, read down four columns in class-list order. The tile's header is DashInbox's.

   Row 1: arrows around a menu button that is the assessment's title (a
   listbox of every piece whose work the teacher's screens show, newest dated
   first, pieces with nothing in yet among them), and three toggle buttons
   that are also the legend: To Grade, Returned, Not In. Below: one button per
   student, 38 px tall, with the mark and the name.

   Every state is GraderWork's (workStateOf, workInIds) and the app's own
   Missing and Excused reading (getAssignmentStatus). Work that is in but
   neither to grade nor returned is drawn solid with no tick. This file
   writes no grade: its one write is Handed In on Paper, the existing
   markStudentWorkOnPaper, and Add a Scan or Photo opens the grader.

   What must outlast a Dashboard redraw (the open menu, the filter, the
   focused student, the grid's scroll) is kept in this module. */
import { esc } from '../shared/html.ts';
import type { InboxPieceCount } from './dash-inbox-queue.ts';

/** One student in the Roll Call's model of a piece. */
export interface RollCallRow {
  sid: string;
  name: string;
  full: string;
  in: boolean;
  mark: 'tograde' | 'returned' | 'notin' | 'in';
  state: string | null;
  status: string;
  word: string;
  paper: boolean;
  late: boolean;
  mates: string[];
  said: string;
}

/** The Roll Call host: the listener that closes its open menu. */
type MenuHost = HTMLElement & { _fvMenuOff?: ((e: Event) => void) | null };

export const DashInboxRollCall = (function () {
  'use strict';

  var PIECE_KEY = 'fv-dash-inbox-rollpiece:';
  // A column is never narrower than this, so no name is cut to nothing.
  var COL_MIN = 132;
  var COL_GAP = 10;
  var ROW_H = 38;
  var ROW_GAP = 3;

  /** What is open over the tile: the piece list, or one student's menu.
   **/
  var _open: { kind: 'list' } | { kind: 'menu'; sid: string; aid: string } | null = null;
  /** The filter: one of the three states, kept for one piece of one class.
   **/
  var _filter: { key: string; state: 'tograde' | 'returned' | 'notin' } | null = null;
  /** The grid's scroll; what to focus once a draw or the grader is over; the one Tab stop.
   **/
  var _st: { key: string; scroll: number; refocus: string | null; cur: string | null } = {
    key: '',
    scroll: 0,
    refocus: null,
    cur: null,
  };
  var _undo: (() => void) | null = null;
  var _watch: ResizeObserver | null = null;
  var _off: ((e: Event) => void) | null = null;

  /** The grader is over the tile: what happens under it is not ours.
   **/
  function _graderOpen(): boolean {
    return !!document.getElementById('grader-overlay');
  }

  /* ── The choice of piece, kept per class ───────────────── */
  function _kept(cid: string): string | null {
    try {
      return localStorage.getItem(PIECE_KEY + cid);
    } catch (e) {
      return null;
    }
  }
  function _keep(cid: string, aid: string) {
    try {
      localStorage.setItem(PIECE_KEY + cid, aid);
    } catch (e) {
      /* blocked storage: the choice lasts this visit */
    }
  }

  /* ── The model ─────────────────────────────────────────── */
  function _students(cid: string) {
    var all = getStudents(cid) || [];
    var I = window.DashInsights;
    return I && I.sortStudents ? I.sortStudents(cid, all, 'last-asc', {}) : sortStudents(all, 'lastName');
  }

  /** Every piece whose work the teacher's screens show, newest dated first,
   * each with the students waiting on the teacher.
   **/
  function pieces(cid: string): { aid: string; title: string; toGrade: number; when: string }[] {
    var GW = _gw();
    if (!cid || !GW || typeof getAssessments !== 'function') return [];
    var ids = (getStudents(cid) || []).map(function (s: FvStudent) {
      return s.id;
    });
    var cc =
      window.DashOverview && DashOverview.classWorkCounts
        ? DashOverview.classWorkCounts(cid, ids)
        : GW.classWorkCounts(cid, ids);
    var waiting: Record<string, number> = {};
    ((cc && cc.pieces) || []).forEach(function (c: InboxPieceCount) {
      waiting[c.aid] = c.tograde || 0;
    });
    var out: { aid: string; title: string; toGrade: number; when: string }[] = [];
    (getAssessments(cid) || []).forEach(function (a: FvAssessment) {
      if (!a || !a.id || !GW.workShown(cid, a)) return;
      out.push({
        aid: String(a.id),
        title: String(a.title || 'Untitled'),
        toGrade: waiting[a.id] || 0,
        when: String(a.date || a.dueDate || ''),
      });
    });
    out.sort(function (x, y) {
      return x.when < y.when ? 1 : x.when > y.when ? -1 : x.title < y.title ? -1 : x.title > y.title ? 1 : 0;
    });
    return out;
  }

  /** The chosen piece: the one kept for this class, else the first with work
   * to grade, else the newest.
   **/
  function current(cid: string, list: { aid: string; toGrade: number }[]): string | null {
    var all = list || pieces(cid);
    if (!all.length) return null;
    var kept = _kept(cid);
    var found = all.filter(function (p) {
      return p.aid === kept;
    })[0];
    if (found) return found.aid;
    return (
      all.filter(function (p) {
        return p.toGrade > 0;
      })[0] || all[0]
    ).aid;
  }

  /** One student's words, as the old Roll Call words them.
   **/
  function _said(c: RollCallRow) {
    var bits = [c.word];
    if (c.state === 'returned' && c.status !== 'excused' && c.in) bits[0] += ', returned';
    if (c.paper) bits.push('On Paper');
    if (c.late) bits.push('Late');
    if (c.mates.length) bits.push('with ' + c.mates.join(' and '));
    return c.full + ': ' + bits.join(', ');
  }

  /** The class for one piece, in class-list order. Each student's `mark` is
   * 'tograde', 'returned', 'notin', or 'in' (work in, or assessed, or
   * excused: solid, no tick).
   **/
  function model(
    cid: string,
    aid: string,
  ): {
    aid: string;
    title: string;
    students: RollCallRow[];
    counts: { tograde: number; returned: number; notin: number; all: number };
    order: string[];
    notIn: string[];
  } {
    var GW = _gw();
    var out = {
      aid: aid,
      title: '',
      students: [] as RollCallRow[],
      counts: { tograde: 0, returned: 0, notin: 0, all: 0 },
      order: [] as string[],
      notIn: [] as string[],
    };
    var a = (getAssessments(cid) || []).filter(function (x: FvAssessment) {
      return x && x.id === aid;
    })[0];
    if (!GW || !a) return out;
    out.title = String(a.title || 'Untitled');
    var roster = _students(cid);
    var ids = roster.map(function (s: FvStudent) {
      return s.id;
    });
    var inSet: Record<string, boolean> = {};
    GW.workInIds(cid, aid, ids).forEach(function (id: string) {
      inSet[id] = true;
    });
    var byId: Record<string, FvStudent> = {};
    roster.forEach(function (s: FvStudent) {
      byId[s.id] = s;
    });
    roster.forEach(function (s: FvStudent) {
      var isIn = !!inSet[s.id];
      var state = GW.workStateOf(cid, aid, s.id);
      var st = typeof getAssignmentStatus === 'function' ? getAssignmentStatus(cid, s.id, aid) : '';
      var status = st === 'EXC' ? 'excused' : st === 'NS' && !isIn ? 'missing' : '';
      var subs = isIn && typeof getGroupSubmissions === 'function' ? getGroupSubmissions(cid, s.id, aid) : [];
      var own = subs.filter(function (x: FvWorkSubmission) {
        return x.enrollment_id === s.id;
      })[0];
      var mine = own || subs[0] || null;
      var group =
        isIn && !own && typeof getStudentWorkGroup === 'function' ? getStudentWorkGroup(cid, s.id, aid) : null;
      var mates = group
        ? group.members
            .filter(function (m: string) {
              return m !== s.id && byId[m];
            })
            .map(function (m: string) {
              return displayName(byId[m]);
            })
        : [];
      var solid = isIn || state === 'toreturn' || state === 'returned';
      var excused = status === 'excused';
      var mark: 'tograde' | 'returned' | 'notin' | 'in' = 'in';
      if (!solid && !excused) mark = 'notin';
      else if (!excused && state === 'tograde') mark = 'tograde';
      else if (!excused && state === 'returned') mark = 'returned';
      var word = excused
        ? 'Excused'
        : solid
          ? state === 'tograde'
            ? 'To Grade'
            : 'Assessed'
          : status === 'missing'
            ? 'Missing'
            : 'Not In Yet';
      var c: RollCallRow = {
        sid: s.id,
        name: displayNameWithLast(s) || displayName(s),
        full: displayName(s),
        in: isIn,
        mark: mark,
        state: state,
        status: status,
        word: word,
        paper: !!(mine && mine.on_paper),
        late: !!(mine && mine.is_late),
        mates: mates,
        said: '',
      };
      c.said = _said(c);
      out.students.push(c);
    });
    out.counts = {
      tograde: out.students.filter(function (c) {
        return c.mark === 'tograde';
      }).length,
      returned: out.students.filter(function (c) {
        return c.mark === 'returned';
      }).length,
      notin: out.students.filter(function (c) {
        return c.mark === 'notin';
      }).length,
      all: out.students.length,
    };
    out.order = out.students
      .filter(function (c) {
        return c.mark !== 'notin' && c.status !== 'excused';
      })
      .map(function (c) {
        return c.sid;
      });
    out.notIn = out.students
      .filter(function (c) {
        return c.mark === 'notin';
      })
      .map(function (c) {
        return c.sid;
      });
    return out;
  }

  /** The columns a tile this wide holds, at least COL_MIN each.
   **/
  function colsFor(w: number): number {
    for (var c = 4; c > 2; c--) {
      if ((w - (c - 1) * COL_GAP) / c >= COL_MIN) return c;
    }
    return 2;
  }

  /* ── Drawing ───────────────────────────────────────────── */
  var TICK =
    '<svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2.5 6.3 5 8.6 9.5 3.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARROW_L =
    '<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M9 2 4 7l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARROW_R =
    '<svg width="13" height="13" viewBox="0 0 14 14" aria-hidden="true" focusable="false"><path d="M5 2l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CARET =
    '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function _glyph(mark: 'tograde' | 'returned' | 'notin' | 'in') {
    return (
      '<span class="dash-inbox-rc-g is-' +
      mark +
      '" aria-hidden="true">' +
      (mark === 'returned' ? TICK : '') +
      '</span>'
    );
  }

  function _filterOf(cid: string, aid: string) {
    return _filter && _filter.key === cid + '|' + aid ? _filter.state : null;
  }

  function html(cid: string) {
    var list = pieces(cid);
    var aid = current(cid, list);
    if (!aid) {
      return '<div class="dash-inbox-rollcall"><p class="dash-inbox-rc-empty">Nothing is taking work yet.</p></div>';
    }
    var key = cid + '|' + aid;
    if (_st.key !== key) _st = { key: key, scroll: 0, refocus: null, cur: null };
    var m = model(cid, aid);
    var at = list.findIndex(function (p) {
      return p.aid === aid;
    });
    var want = _filterOf(cid, aid);
    if (want && !m.counts[want]) {
      _filter = null;
      want = null;
    }
    var cur = m.students.some(function (c) {
      return c.sid === _st.cur;
    })
      ? _st.cur
      : m.students.length
        ? m.students[0].sid
        : null;
    var cols = 4;
    var rows = Math.max(1, Math.ceil(m.students.length / cols));
    var keyBtn = function (k: 'tograde' | 'returned' | 'notin', label: string) {
      if (!m.counts[k]) return '';
      return (
        '<button type="button" class="dash-inbox-rc-key" data-dash-rc="key" data-state="' +
        k +
        '" aria-pressed="' +
        (want === k ? 'true' : 'false') +
        '">' +
        _glyph(k) +
        m.counts[k] +
        ' ' +
        label +
        '</button>'
      );
    };
    var rowOne =
      '<div class="dash-inbox-rc-bar">' +
      '<button type="button" class="dash-inbox-rc-nav" data-dash-rc="prev" aria-label="Previous assessment"' +
      (at <= 0 ? ' aria-disabled="true"' : '') +
      '>' +
      ARROW_L +
      '</button>' +
      '<button type="button" class="dash-inbox-rc-title" data-dash-rc="title" aria-haspopup="listbox" aria-expanded="' +
      (_open && _open.kind === 'list' ? 'true' : 'false') +
      '"><span class="dash-inbox-rc-title-text">' +
      esc(m.title) +
      '</span>' +
      CARET +
      '</button>' +
      '<button type="button" class="dash-inbox-rc-nav" data-dash-rc="next" aria-label="Next assessment"' +
      (at >= list.length - 1 ? ' aria-disabled="true"' : '') +
      '>' +
      ARROW_R +
      '</button>' +
      '<div class="dash-inbox-rc-keys" role="group" aria-label="Pick out students">' +
      keyBtn('tograde', 'To Grade') +
      keyBtn('returned', 'Returned') +
      keyBtn('notin', 'Not In') +
      '</div></div>';
    var students = m.students
      .map(function (c) {
        var plain = want && c.mark !== want ? ' is-plain' : '';
        return (
          '<li class="dash-inbox-rc-li"><button type="button" class="dash-inbox-rc-st is-' +
          c.mark +
          plain +
          '" data-dash-rc="st" data-sid="' +
          esc(c.sid) +
          '" data-mark="' +
          c.mark +
          '" aria-label="' +
          esc(c.said) +
          '" title="' +
          esc(c.said) +
          '" tabindex="' +
          (c.sid === cur ? '0' : '-1') +
          '">' +
          _glyph(c.mark) +
          '<span class="dash-inbox-rc-nm">' +
          esc(c.name) +
          '</span></button></li>'
        );
      })
      .join('');
    return (
      '<div class="dash-inbox-rollcall" data-aid="' +
      esc(aid) +
      '">' +
      rowOne +
      '<ul class="dash-inbox-rc-grid" id="dash-inbox-rc-grid" aria-label="' +
      esc(m.title + ': the class, in class-list order') +
      '" style="--dash-inbox-rc-cols:' +
      cols +
      ';--dash-inbox-rc-rows:' +
      rows +
      '">' +
      students +
      '</ul></div>'
    );
  }

  /* ── Popups: the piece list and the not-in menu ───────── */
  function _closePop(root: HTMLElement) {
    root.querySelectorAll('.dash-inbox-rc-pop').forEach(function (p) {
      p.remove();
    });
    root.querySelectorAll('.dash-inbox-rc-st.is-open').forEach(function (c) {
      c.classList.remove('is-open');
      c.removeAttribute('aria-expanded');
    });
    var t = root.querySelector('.dash-inbox-rc-title');
    if (t) t.setAttribute('aria-expanded', 'false');
    if (_off) {
      document.removeEventListener('click', _off, true);
      document.removeEventListener('keydown', _off, true);
      _off = null;
    }
  }

  /** Puts a popup under `anchor` (above when there is no room).
   **/
  function _place(root: HTMLElement, pop: HTMLElement, anchor: HTMLElement, left: boolean) {
    var o = root.getBoundingClientRect();
    var r = anchor.getBoundingClientRect();
    var top = r.bottom - o.top + 4;
    if (top + pop.offsetHeight > o.height && r.top - o.top - pop.offsetHeight - 4 >= 0) {
      top = r.top - o.top - pop.offsetHeight - 4;
    }
    var x = left ? r.left - o.left : r.left - o.left + Math.min(24, r.width / 2);
    x = Math.min(Math.max(0, x), Math.max(0, o.width - pop.offsetWidth));
    pop.style.top = Math.max(0, top) + 'px';
    pop.style.left = x + 'px';
  }

  /** Escape and a click outside close the popup; the focus goes back to its opener.
   **/
  function _listenOff(root: HTMLElement, opener: HTMLElement) {
    _off = function (e: Event) {
      if (_graderOpen()) return;
      if (e.type === 'keydown') {
        if ((e as KeyboardEvent).key !== 'Escape') return;
        e.stopPropagation();
        _open = null;
        _closePop(root);
        opener.focus();
        return;
      }
      var t = e.target as HTMLElement;
      if (t && t.closest && (t.closest('.dash-inbox-rc-pop') || opener.contains(t))) return;
      _open = null;
      _closePop(root);
    };
    document.addEventListener('click', _off, true);
    document.addEventListener('keydown', _off, true);
  }

  function _showList(root: HTMLElement, cid: string, focus: boolean) {
    _closePop(root);
    var btn = root.querySelector('.dash-inbox-rc-title') as HTMLElement | null;
    if (!btn || !_open || _open.kind !== 'list') return;
    var list = pieces(cid);
    var now = current(cid, list);
    var pop = document.createElement('div');
    pop.className = 'dash-inbox-rc-pop is-list';
    pop.setAttribute('role', 'listbox');
    pop.setAttribute('aria-label', 'Assessment');
    // html-safe: each title goes through esc
    pop.innerHTML = list
      .map(function (p) {
        return (
          '<button type="button" role="option" class="dash-inbox-rc-opt" data-dash-rc="opt" data-aid="' +
          esc(p.aid) +
          '" aria-selected="' +
          (p.aid === now ? 'true' : 'false') +
          '" tabindex="-1"><span class="dash-inbox-rc-opt-t">' +
          esc(p.title) +
          '</span>' +
          (p.toGrade ? '<span class="dash-inbox-rc-opt-n">' + p.toGrade + ' To Grade</span>' : '') +
          '</button>'
        );
      })
      .join('');
    root.appendChild(pop);
    btn.setAttribute('aria-expanded', 'true');
    _place(root, pop, btn, true);
    var sel = pop.querySelector('[aria-selected="true"]') as HTMLElement | null;
    if (focus && sel) sel.focus({ preventScroll: true });
    if (sel) pop.scrollTop = Math.max(0, sel.offsetTop - 40);
    _listenOff(root, btn);
  }

  /** A not-in student's two choices. Roll Call and the To Grade stack's Not
   * In list both show them.
   **/
  function _menuItems(sid: string) {
    return (
      '<button type="button" role="menuitem" class="dash-inbox-rc-item" data-dash-rc="paper" data-sid="' +
      esc(sid) +
      '">Handed In on Paper</button>' +
      '<button type="button" role="menuitem" class="dash-inbox-rc-item" data-dash-rc="scan" data-sid="' +
      esc(sid) +
      '">Add a Scan or Photo</button>'
    );
  }

  /** The same menu on a name in the To Grade stack's Not In list
   * (dash-inbox-stacks.js), placed in `host` under the name. Handed In on
   * Paper and Add a Scan or Photo do what they do in Roll Call; Escape or a
   * click outside closes it. Another name's click opens that one instead.
   *@param notIn the not-in students, class-list order
   **/
  function menuOn(
    host: HTMLElement,
    chip: HTMLElement,
    cid: string,
    aid: string,
    sid: string,
    notIn: string[],
    redraw: () => void,
  ) {
    var was = host.querySelector('.dash-inbox-rc-pop');
    var same = chip.classList.contains('is-open');
    _menuOff(host);
    if (was && same) return;
    chip.classList.add('is-open');
    chip.setAttribute('aria-expanded', 'true');
    var pop = document.createElement('div');
    pop.className = 'dash-inbox-rc-pop is-menu';
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-label', chip.getAttribute('title') || 'Not in');
    // html-safe: _menuItems escapes the id
    pop.innerHTML = _menuItems(sid);
    host.appendChild(pop);
    _place(host, pop, chip, false);
    var items = Array.prototype.slice.call(pop.querySelectorAll('.dash-inbox-rc-item'));
    if (items[0]) items[0].focus({ preventScroll: true });
    var off = function (e: Event) {
      if (_graderOpen()) return;
      if (e.type === 'keydown') {
        var k = (e as KeyboardEvent).key;
        if (k === 'Escape') {
          e.stopPropagation();
          e.preventDefault();
          _menuOff(host);
          chip.focus();
          return;
        }
        var at = items.indexOf(document.activeElement);
        if (at < 0) return;
        if (k === 'Tab') {
          _menuOff(host);
          return;
        }
        var to = k === 'ArrowDown' ? Math.min(items.length - 1, at + 1) : k === 'ArrowUp' ? Math.max(0, at - 1) : -1;
        if (to < 0) return;
        e.preventDefault();
        items[to].focus({ preventScroll: true });
        return;
      }
      var t = e.target as HTMLElement;
      var item = t && t.closest && t.closest('.dash-inbox-rc-item');
      if (item && pop.contains(item)) {
        e.stopPropagation();
        e.preventDefault();
        _menuOff(host);
        if (item.getAttribute('data-dash-rc') === 'paper') paper(cid, aid, sid);
        else if (window.PageAssignments && PageAssignments.openGrader)
          PageAssignments.openGrader(cid, aid, sid, {
            studentIds: notIn.indexOf(sid) >= 0 ? notIn : [sid],
            onClose: redraw,
          });
        return;
      }
      if (t && t.closest && (t.closest('.dash-inbox-rc-pop') || chip.contains(t))) return;
      _menuOff(host);
    };
    (host as MenuHost)._fvMenuOff = off;
    document.addEventListener('click', off, true);
    document.addEventListener('keydown', off, true);
  }

  /** Closes menuOn's menu in `host`, if open.*/
  function _menuOff(host: HTMLElement) {
    var off = (host as MenuHost)._fvMenuOff;
    if (off) {
      document.removeEventListener('click', off, true);
      document.removeEventListener('keydown', off, true);
      (host as MenuHost)._fvMenuOff = null;
    }
    host.querySelectorAll('.dash-inbox-rc-pop').forEach(function (p) {
      p.remove();
    });
    host.querySelectorAll('.is-open[aria-expanded]').forEach(function (c) {
      c.classList.remove('is-open');
      c.removeAttribute('aria-expanded');
    });
  }

  function _showMenu(root: HTMLElement, focus: boolean) {
    _closePop(root);
    if (!_open || _open.kind !== 'menu') return;
    var chip = root.querySelector('.dash-inbox-rc-st[data-sid="' + CSS.escape(_open.sid) + '"]') as HTMLElement | null;
    if (!chip || chip.getAttribute('data-mark') !== 'notin') {
      _open = null;
      return;
    }
    chip.classList.add('is-open');
    chip.setAttribute('aria-expanded', 'true');
    var pop = document.createElement('div');
    pop.className = 'dash-inbox-rc-pop is-menu';
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-label', chip.getAttribute('title') || 'Not in');
    // html-safe: _menuItems escapes the id
    pop.innerHTML = _menuItems(_open.sid);
    root.appendChild(pop);
    _place(root, pop, chip, false);
    if (focus) {
      var first = pop.querySelector('.dash-inbox-rc-item') as HTMLElement | null;
      if (first) first.focus({ preventScroll: true });
    }
    _listenOff(root, chip);
  }

  /* ── Acting ────────────────────────────────────────────── */
  function _redraw() {
    // Draw again only if the Dashboard is what is shown.
    var D = window.PageDashboard;
    if (document.querySelector('#main .dash-glance') && D && D.render) D.render();
  }

  /** Draws this view again where it stands, without the rest of the page.
   **/
  function _here(cid: string, focus: string | null): boolean {
    var root = document.querySelector('#dash-inbox .dash-inbox-rollcall[data-aid]') as HTMLElement | null;
    var tile = document.getElementById('dash-inbox');
    if (!root || !tile) return false;
    if (_undo) _undo();
    _undo = null;
    _closePop(root);
    var fresh = document.createElement('div');
    // html-safe: html() builds the view; every name and title goes through esc
    fresh.innerHTML = html(cid);
    var next = fresh.querySelector('.dash-inbox-rollcall') as HTMLElement | null;
    if (!next) return false;
    root.replaceWith(next);
    if (focus) _st.refocus = focus;
    _attach(next, cid);
    return true;
  }

  function _choose(cid: string, aid: string, focus: string | null) {
    _keep(cid, aid);
    _filter = null;
    _open = null;
    if (!_here(cid, focus)) _redraw();
  }

  function _step(cid: string, by: number, focus: string) {
    var list = pieces(cid);
    var at = list.findIndex(function (p) {
      return p.aid === current(cid, list);
    });
    var to = list[at + by];
    if (to) _choose(cid, to.aid, focus);
  }

  /** Handed In on Paper: the existing write, then the Dashboard draws again. A
   * failed write shows on the sync dot alone.
   **/
  function paper(cid: string, aid: string, sid: string) {
    var done = function () {
      _redraw();
    };
    var p = Promise.resolve(markStudentWorkOnPaper(cid, aid, [sid]));
    p.then(done, done);
    return p.catch(function () {
      return null;
    });
  }

  /** The students a state picks out.
   **/
  function picked(cid: string, aid: string, state: string): string[] {
    return model(cid, aid)
      .students.filter(function (c) {
        return c.mark === state;
      })
      .map(function (c) {
        return c.sid;
      });
  }

  function _grader(cid: string, aid: string, sid: string, order: string[]) {
    if (!window.PageAssignments || !PageAssignments.openGrader) return;
    _st.refocus = 'sid:' + sid;
    PageAssignments.openGrader(cid, aid, sid, { studentIds: order, onClose: _redraw });
  }

  function _rove(root: HTMLElement, chip: Element | null) {
    root.querySelectorAll('.dash-inbox-rc-st').forEach(function (c) {
      c.setAttribute('tabindex', c === chip ? '0' : '-1');
    });
    if (chip) _st.cur = chip.getAttribute('data-sid');
  }

  /** Picks out one state's students, or clears the pick. No redraw.
   **/
  function _toggle(root: HTMLElement, cid: string, aid: string, state: 'tograde' | 'returned' | 'notin') {
    var on = _filterOf(cid, aid) === state;
    _filter = on ? null : { key: cid + '|' + aid, state: state };
    var want = on ? null : state;
    root.querySelectorAll('.dash-inbox-rc-key').forEach(function (b) {
      b.setAttribute('aria-pressed', want && b.getAttribute('data-state') === want ? 'true' : 'false');
    });
    root.querySelectorAll('.dash-inbox-rc-st').forEach(function (c) {
      c.classList.toggle('is-plain', !!want && c.getAttribute('data-mark') !== want);
    });
  }

  function _bind(root: HTMLElement, cid: string) {
    var aid = root.getAttribute('data-aid') || '';
    root.addEventListener('focusin', function (e) {
      var t = e.target as HTMLElement;
      if (t && t.matches && t.matches('.dash-inbox-rc-st')) _rove(root, t);
    });
    root.addEventListener('click', function (e) {
      var t = e.target as HTMLElement;
      var el = t && t.closest && t.closest('[data-dash-rc]');
      if (!el || !root.contains(el) || _graderOpen()) return;
      var what = el.getAttribute('data-dash-rc');
      var sid = el.getAttribute('data-sid') || '';
      if (what === 'prev' || what === 'next') {
        if (el.getAttribute('aria-disabled') !== 'true') _step(cid, what === 'next' ? 1 : -1, what);
        return;
      }
      if (what === 'title') {
        if (_open && _open.kind === 'list') {
          _open = null;
          _closePop(root);
        } else {
          _open = { kind: 'list' };
          _showList(root, cid, true);
        }
        return;
      }
      if (what === 'opt') {
        _choose(cid, el.getAttribute('data-aid') || '', 'title');
        return;
      }
      if (what === 'key') {
        _toggle(root, cid, aid, el.getAttribute('data-state') as 'tograde' | 'returned' | 'notin');
        return;
      }
      if (what === 'st') {
        if (el.getAttribute('data-mark') !== 'notin') {
          _open = null;
          _closePop(root);
          var order = model(cid, aid).order;
          _grader(cid, aid, sid, order.indexOf(sid) >= 0 ? order : [sid]);
        } else if (_open && _open.kind === 'menu' && _open.sid === sid) {
          _open = null;
          _closePop(root);
        } else {
          _open = { kind: 'menu', sid: sid, aid: aid };
          _showMenu(root, true);
        }
        return;
      }
      if (what === 'scan') {
        var notIn = model(cid, aid).notIn;
        _open = null;
        _closePop(root);
        _grader(cid, aid, sid, notIn.indexOf(sid) >= 0 ? notIn : [sid]);
        return;
      }
      if (what === 'paper') {
        _open = null;
        _closePop(root);
        _st.refocus = 'sid:' + sid;
        paper(cid, aid, sid);
      }
    });
    root.addEventListener('keydown', function (e) {
      if (_graderOpen()) return;
      var k = e.key;
      var t = e.target as HTMLElement;
      if (!t || !t.closest) return;
      // The piece button opens its list on Down; inside a popup the arrows move between its items.
      var pop = t.closest('.dash-inbox-rc-pop');
      if (pop) {
        var items = Array.prototype.slice.call(pop.querySelectorAll('[role="option"], [role="menuitem"]'));
        var at = items.indexOf(t);
        var to = -1;
        if (k === 'ArrowDown') to = Math.min(items.length - 1, at + 1);
        else if (k === 'ArrowUp') to = Math.max(0, at - 1);
        else if (k === 'Home') to = 0;
        else if (k === 'End') to = items.length - 1;
        else if (k === 'Tab') {
          var op = _open;
          _open = null;
          _closePop(root);
          if (op && op.kind === 'menu') {
            var back = root.querySelector('.dash-inbox-rc-st[data-sid="' + CSS.escape(op.sid) + '"]');
            if (back) (back as HTMLElement).focus();
          }
          return;
        }
        if (to < 0) return;
        e.preventDefault();
        if (items[to]) items[to].focus({ preventScroll: true });
        return;
      }
      if (t.matches('.dash-inbox-rc-title') && (k === 'ArrowDown' || k === 'ArrowUp')) {
        e.preventDefault();
        _open = { kind: 'list' };
        _showList(root, cid, true);
        return;
      }
      if (!t.matches('.dash-inbox-rc-st')) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].indexOf(k) < 0) return;
      var chips = Array.prototype.slice.call(root.querySelectorAll('.dash-inbox-rc-st'));
      var here = chips.indexOf(t);
      var grid = root.querySelector('.dash-inbox-rc-grid') as HTMLElement | null;
      var rows = grid ? parseInt(grid.style.getPropertyValue('--dash-inbox-rc-rows'), 10) || 1 : 1;
      // The grid is read down its columns: Down is the next student, Right is a column over.
      var go = here;
      if (k === 'ArrowDown') go = here + 1;
      else if (k === 'ArrowUp') go = here - 1;
      else if (k === 'ArrowRight') go = here + rows;
      else if (k === 'ArrowLeft') go = here - rows;
      else if (k === 'Home') go = 0;
      else go = chips.length - 1;
      if (go < 0 || go >= chips.length || go === here) return;
      e.preventDefault();
      _rove(root, chips[go]);
      chips[go].focus();
    });
  }

  /* ── Mount ─────────────────────────────────────────────── */
  /** Sets the columns the tile's width holds, and the rows the class needs.
   **/
  function _layout(root: HTMLElement) {
    var grid = root.querySelector('.dash-inbox-rc-grid') as HTMLElement | null;
    if (!grid) return;
    var w = grid.clientWidth || root.clientWidth;
    if (!w) return;
    var n = grid.querySelectorAll('.dash-inbox-rc-st').length;
    var cols = colsFor(w);
    grid.style.setProperty('--dash-inbox-rc-cols', String(cols));
    grid.style.setProperty('--dash-inbox-rc-rows', String(Math.max(1, Math.ceil(n / cols))));
  }

  function _attach(root: HTMLElement, cid: string) {
    _bind(root, cid);
    _layout(root);
    var grid = root.querySelector('.dash-inbox-rc-grid') as HTMLElement | null;
    if (grid) grid.scrollTop = _st.scroll;
    if (_open && _open.kind === 'menu' && _open.aid === root.getAttribute('data-aid')) _showMenu(root, false);
    else if (_open && _open.kind === 'list') _showList(root, cid, false);
    else _open = null;
    var want = _st.refocus;
    _st.refocus = null;
    if (want) {
      var back: HTMLElement | null = null;
      if (want.indexOf('sid:') === 0) {
        back = root.querySelector('.dash-inbox-rc-st[data-sid="' + CSS.escape(want.slice(4)) + '"]');
        if (back) _rove(root, back);
      } else back = root.querySelector('[data-dash-rc="' + want + '"]');
      if (back) back.focus({ preventScroll: true });
    }
    var mine = _st.key;
    _undo = function () {
      if (grid && grid.isConnected && _st.key === mine) _st.scroll = grid.scrollTop;
    };
  }

  function mount(tile: HTMLElement, cid: string) {
    unmount();
    var found = tile.querySelector('.dash-inbox-rollcall[data-aid]') as HTMLElement | null;
    if (!found) return;
    _attach(found, cid);
    if (window.ResizeObserver) {
      var tick = 0;
      _watch = new ResizeObserver(function () {
        clearTimeout(tick);
        tick = window.setTimeout(function () {
          var root = tile.querySelector('.dash-inbox-rollcall[data-aid]') as HTMLElement | null;
          if (root && document.getElementById('dash-inbox') === tile) _layout(root);
        }, 60);
      });
      _watch.observe(tile);
    }
  }

  function unmount() {
    if (_undo) _undo();
    _undo = null;
    if (_watch) {
      _watch.disconnect();
      _watch = null;
    }
    if (_off) {
      document.removeEventListener('click', _off, true);
      document.removeEventListener('keydown', _off, true);
      _off = null;
    }
  }

  /** Roll Call on this piece: kept for the class, the tile switched to this
   * view, and drawn.
   **/
  function show(cid: string, aid: string) {
    _keep(cid, aid);
    _filter = null;
    _open = null;
    var inbox = window.DashInbox;
    if (inbox && inbox.setView) inbox.setView(cid, 'rollcall');
    _redraw();
  }

  var inbox = window.DashInbox;
  if (inbox) inbox.addView({ key: 'rollcall', label: 'Roll Call', html: html, mount: mount, unmount: unmount });

  return {
    model: model,
    pieces: pieces,
    current: current,
    colsFor: colsFor,
    html: html,
    show: show,
    paper: paper,
    picked: picked,
    menuOn: menuOn,
    mount: mount,
    unmount: unmount,
    PIECE_KEY: PIECE_KEY,
    ROW_H: ROW_H,
    ROW_GAP: ROW_GAP,
    /** Test hook: forget the module's state. */
    reset: function () {
      _open = null;
      _filter = null;
      _st = { key: '', scroll: 0, refocus: null, cur: null };
    },
  };
})();

window.DashInboxRollCall = DashInboxRollCall; // bridge until the classic files that read it import it
