// @ts-check
/* ── work-wall.js — seeing everyone's work (S14-F1 to F2) ──────────────
   The Work Wall: one assessment's work side by side, a card per student with the first page's thumbnail, sorted
   by Name, To Grade First or Level, filtered by level, To Grade or Not In. A card, like Grade in This Order,
   opens the grader (PageAssignments.openGrader) on the students shown, in the order shown, from that card
   (Colin, Nov 14: no page view first).

   The Work tab: one student's work in one place on the teacher's student page (teacher/page-student.js draws
   the tab and calls tabHtml / mountTab here), filtered by competency, by where it stands (To Grade, To Return,
   Returned) and by category, newest or oldest first, each piece with its level. A filter redraws only the
   cards, which slide to their new places.

   Both are teacher views, so they read all work, drafts included (Colin, "Keep all grades", DECISIONS
   2026-11-10 night 3); a draft is marked. Every level and grade is shown through calc.js (assessmentCellValue,
   formatLevel, rubricCriterionLevel, nearestScoreLevel, tagMarksByAssessment) in the class's grading style.
   Every count of To Grade and Not In comes from GraderWork (shared/grader.js). Every picture comes through
   WorkThumbs (shared/work-thumbs.js): the wall and the tab ask for thumbnails only; a whole page is asked for
   only once it is opened.

   Only in a class whose student page (the build switch) and Send Work are on, on a piece whose Students Send is
   not Nothing (GraderWork.workOn). Demo Mode only for now: nothing here calls the server.

   WorkWall.open(cid, aid, opts)  the wall over the page; false when work is off for that piece. opts.onClose();
                                  and opts.onGrade(sid, studentIds) for a screen with its own grader (the phone),
                                  in place of PageAssignments.openGrader. The wall's Add Work opens Add Work for
                                  the Class (teacher/add-work-class.js) where that is loaded (the computer).
   WorkWall.close(), WorkWall.isOpen()
   WorkWall.tabOn(cid)            whether the student page shows a Work tab.
   WorkWall.tabSummary(cid, sid)  { stat } or { badge, tone } for the tab.
   WorkWall.tabHtml(cid, sid)     the tab's panel.
   WorkWall.mountTab(panel, cid, sid, { onChange })  pictures and clicks.
   WorkWall.unmountTab()          lets the tab's pictures go. */
import { WorkGlance } from './work-glance.js';
import { WorkThumbs } from './work-thumbs.js';
import { WritingWork } from './writing-work.js';
import { esc } from './html.js';

export const WorkWall = (function () {
  'use strict';
  /* In work-glance.js (moved 2026-11-30). */
  var _glanceWire = WorkGlance._glanceWire;
  WorkGlance.configure({ _pages: _pages });

  var LEVELS = [4, 3, 2, 1];
  var SORTS = [
    { id: 'name', label: 'Name' },
    { id: 'tograde', label: 'To Grade First' },
    { id: 'level', label: 'Level' },
  ];

  /* ── Shared reads ─────────────────────────────────────────── */
  function _focus(/** @type {HTMLElement | null | undefined} */ el) {
    if (el && typeof el.focus === 'function') el.focus();
  }

  /** @returns {FvStudent[]} */
  function _roster(/** @type {string} */ cid) {
    return sortStudents(getStudents(cid) || [], 'lastName');
  }

  function _day(/** @type {string | null | undefined} */ iso) {
    if (!iso) return '';
    var d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00' : iso);
    return isNaN(/** @type {number} */ (/** @type {unknown} */ (d)))
      ? ''
      : d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  }

  function _pages(/** @type {FvWorkSubmission | null | undefined} */ sub) {
    return ((sub && sub.files) || []).slice().sort(function (x, y) {
      return (x.page || 0) - (y.page || 0);
    });
  }

  /* What one student's piece shows on a card: { text, level, value, draft }.
     `by` is null for the whole piece, or { kind: 'criterion' | 'competency',
     id, obj }. level is the 1–4 band (0 for none), value the 0–4 level to
     sort by. */
  function _mark(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {FvAssessment} */ a,
    /** @type {WorkWallBy | null} */ by,
  ) {
    var cell = assessmentCellValue(cid, sid, a);
    var draft = typeof GradeState !== 'undefined' && GradeState.stateOf(cid, sid, a.id) === GradeState.DRAFT;
    var out = { text: '', level: 0, value: 0, draft: draft, toGrade: false };
    if (GraderWork.workStateOf(cid, a.id, sid) === 'tograde') {
      out.text = 'To Grade';
      out.toGrade = true;
      out.draft = false;
      return out;
    }
    if (cell.kind === 'status') {
      out.text = cell.text;
      return out;
    }
    if (by) {
      var v = /** @type {number | null} */ (null);
      if (by.kind === 'criterion') v = rubricCriterionLevel(cid, sid, a, /** @type {FvCriterion} */ (by.obj));
      else {
        var m = (tagMarksByAssessment(cid, sid, by.id) || []).find(function (e) {
          return e.assessmentId === a.id;
        });
        v = m && m.score > 0 ? m.score : null;
      }
      if (!(/** @type {number} */ (v) > 0)) return out;
      out.text = formatLevel(cid, v, '');
      out.level = nearestScoreLevel(v).level;
      out.value = /** @type {number} */ (v);
      return out;
    }
    if (cell.kind === 'points') {
      var max = cell.outOf || pieceTotal(a) || 100;
      out.text = formatPoints(cell.value) + '/' + formatPoints(max);
      out.level = cell.level || 0;
      out.value = (Number(cell.value) / max) * 4;
    } else if (cell.kind === 'level' || cell.kind === 'complete') {
      out.text = cell.text;
      out.level = cell.kind === 'level' ? cell.level || 0 : 0;
      out.value = cell.kind === 'level' ? cell.value : 0;
    }
    return out;
  }

  function _chipHtml(/** @type {WorkWallMark} */ mark) {
    if (!mark.text) return '';
    var cls = 'ww-chip' + (mark.toGrade ? ' is-tograde' : ' ww-lv-' + mark.level) + (mark.draft ? ' is-draft' : '');
    return (
      '<span class="' +
      cls +
      '"' +
      (mark.draft ? ' title="Draft: graded, not returned"' : '') +
      '>' +
      esc(mark.text) +
      (mark.draft ? '<span class="ww-sr">, Draft: graded, not returned</span>' : '') +
      '</span>'
    );
  }

  /* The criteria (rubric work) or competencies a piece can be looked at by. */
  /** @returns {WorkWallViews} */
  function _views(/** @type {string} */ cid, /** @type {FvAssessment} */ a) {
    if (a.rubricId && !isPointsScored(a)) {
      var rubric = getRubricById(cid, a.rubricId);
      var crits = (rubric && rubric.criteria) || [];
      return {
        label: 'Criterion',
        list: crits.map(function (/** @type {FvCriterion} */ c) {
          return { kind: 'criterion', id: c.id, name: c.name || c.label || 'Criterion', obj: c };
        }),
      };
    }
    if (isPointsScored(a) || isCompletionScored(a)) return { label: '', list: [] };
    var tags = scoreTagIds(a, cid).filter(function (/** @type {string} */ t) {
      return !isUnlinkedTag(t);
    });
    if (tags.length < 2) return { label: '', list: [] };
    return {
      label: 'Competency',
      list: tags.map(function (/** @type {string} */ t) {
        var sec = getSectionForTag(cid, t);
        var tag =
          sec &&
          (sec.tags || []).find(function (/** @type {FvTag} */ x) {
            return x.id === t;
          });
        return { kind: 'competency', id: t, name: (tag && tag.label) || (sec && sec.name) || t };
      }),
    };
  }

  /* ── The Work Wall ────────────────────────────────────────── */
  /**
   * @typedef {object} WorkWallState
   * @property {string} cid
   * @property {string} aid
   * @property {string} sort
   * @property {string} filter
   * @property {string} by
   * @property {HTMLElement} overlay
   * @property {ReturnType<typeof WorkThumbs.holder>} pics
   * @property {string[]} shown
   * @property {(() => void) | null} onClose
   * @property {((sid: string, studentIds: string[]) => void) | null} onGrade
   * @property {Element | null} opener
   */
  /** @type {WorkWallState | null} */
  var _wall = null;

  /** @returns {WorkWallModel} */
  function _wallModel(/** @type {WorkWallState} */ w) {
    var cid = w.cid;
    var a = _piece(cid, w.aid);
    var roster = _roster(cid);
    var ids = roster.map(function (s) {
      return s.id;
    });
    var counts = GraderWork.workCounts(cid, a.id, ids);
    var views = _views(cid, a);
    var by =
      views.list.find(function (x) {
        return x.id === w.by;
      }) || null;
    // A pair or group still graded together is one piece of work to grade
    // (GraderWork counts it once): its members share a unit key.
    /** @type {Record<string, string>} */
    var unitOf = {};
    (groupGradingUnits(cid, a, ids) || []).forEach(function (u, n) {
      (u.linked || []).forEach(function (/** @type {string} */ sid) {
        unitOf[sid] = 'u' + n;
      });
    });
    var rows = roster.map(function (st, i) {
      var sub = getStudentSubmission(cid, st.id, a.id);
      return {
        st: st,
        order: i,
        sub: sub,
        pages: _pages(sub),
        state: GraderWork.workStateOf(cid, a.id, st.id),
        mark: _mark(cid, st.id, a, by),
        unit: unitOf[st.id] || null,
      };
    });
    /** @type {Record<number, number>} */
    var byLevel = {};
    LEVELS.forEach(function (n) {
      byLevel[n] = rows.filter(function (r) {
        return r.mark.level === n;
      }).length;
    });
    return {
      a: a,
      rows: rows,
      views: views,
      by: by,
      counts: { all: rows.length, tograde: counts.tograde, notin: counts.notin, level: byLevel },
    };
  }

  function _shownRows(/** @type {WorkWallState} */ w, /** @type {WorkWallModel} */ m) {
    var f = w.filter;
    var rows = m.rows.filter(function (r) {
      if (f === 'all') return true;
      if (f === 'tograde') return r.state === 'tograde';
      if (f === 'notin') return r.state === 'notin';
      return r.mark.level === Number(f);
    });
    // To Grade shows a card per piece of work, as it counts: one card for a
    // pair or group, the member whose work is in (or the first) standing
    // for it.
    if (f === 'tograde') rows = _onePerUnit(rows);
    var rank = function (/** @type {WorkWallRow} */ r) {
      if (w.sort === 'tograde') return r.state === 'tograde' ? 0 : r.state === 'notin' ? 2 : 1;
      if (w.sort === 'level') return r.state === 'notin' ? 2 : r.mark.level ? 0 : 1;
      return 0;
    };
    return rows.slice().sort(function (x, y) {
      var d = rank(x) - rank(y);
      if (d) return d;
      if (w.sort === 'level' && x.mark.value !== y.mark.value) return y.mark.value - x.mark.value;
      return x.order - y.order;
    });
  }

  function _onePerUnit(/** @type {WorkWallRow[]} */ rows) {
    /** @type {Record<string, WorkWallRow>} */
    var pick = {};
    rows.forEach(function (r) {
      if (!r.unit) return;
      var had = pick[r.unit];
      if (!had || (!had.pages.length && r.pages.length)) pick[r.unit] = r;
    });
    return rows.filter(function (r) {
      return !r.unit || pick[r.unit] === r;
    });
  }

  /* Cards in groups: one per level when sorted by Level or filtered to a
     level, else one group with no heading. */
  /** @returns {WorkWallGroup[]} */
  function _groups(/** @type {WorkWallState} */ w, /** @type {WorkWallRow[]} */ rows) {
    var byLevel = w.sort === 'level' || LEVELS.indexOf(Number(w.filter)) >= 0;
    if (!byLevel) return [{ key: 'all', rows: rows }];
    /** @type {WorkWallGroup[]} */
    var out = [];
    LEVELS.forEach(function (n) {
      var list = rows.filter(function (r) {
        return r.mark.level === n;
      });
      if (list.length) out.push({ key: 'lv' + n, level: n, title: scoreLevelText(n, 0), rows: list });
    });
    var none = rows.filter(function (r) {
      return !r.mark.level && r.state !== 'notin';
    });
    if (none.length) out.push({ key: 'none', title: 'No Level Yet', rows: none });
    var notin = rows.filter(function (r) {
      return !r.mark.level && r.state === 'notin';
    });
    if (notin.length) out.push({ key: 'notin', title: 'Not In', rows: notin });
    return out;
  }

  function _cardHtml(/** @type {WorkWallState} */ w, /** @type {WorkWallRow} */ r) {
    var name = displayName(r.st);
    var first = r.pages[0];
    // Writing shows its first lines on a sheet (shared/writing-work.js); else the first page, or why there is none.
    var pic = WritingWork.has(r.sub)
      ? WritingWork.thumbHtml(r.sub, name + '’s writing')
      : first
        ? '<img class="ww-img" data-work-pic data-sid="' +
          esc(r.st.id) +
          '" alt="' +
          esc(name + "'s first page") +
          '" loading="lazy">'
        : '<span class="ww-nopic">' +
          esc(r.sub && r.sub.on_paper ? 'Handed in on paper' : r.state === 'notin' ? 'Not In' : 'No work sent') +
          '</span>';
    return (
      '<button type="button" class="ww-card' +
      (first || WritingWork.has(r.sub) ? '' : ' is-empty') +
      '" data-ww="open" data-sid="' +
      esc(r.st.id) +
      '" data-cid="' +
      esc(w.cid) +
      '" data-aid="' +
      esc(w.aid) +
      '"><span class="ww-pic">' +
      pic +
      (r.pages.length > 1 ? '<span class="ww-count">' + esc(r.pages.length + ' pages') + '</span>' : '') +
      '</span><span class="ww-foot"><span class="ww-name">' +
      esc(name) +
      '</span>' +
      _chipHtml(r.mark) +
      '</span></button>'
    );
  }

  /**
   * @param {WorkWallState} w
   * @param {string | number} id
   * @param {string} label
   * @param {number} n
   * @param {boolean} [dot]
   */
  function _pill(w, id, label, n, dot) {
    var on = String(w.filter) === String(id);
    return (
      '<button type="button" class="ww-pill' +
      (dot ? ' ww-pill-lv ww-lv-' + id : ' ww-pill-work') +
      (id === 'all' ? ' ww-pill-all' : '') +
      (on ? ' is-on' : '') +
      '" data-ww="filter" data-filter="' +
      esc(String(id)) +
      '" aria-pressed="' +
      on +
      '">' +
      (dot ? '<span class="ww-dot" aria-hidden="true"></span>' : '') +
      esc(label + ' ' + n) +
      '</button>'
    );
  }

  function _byHtml(/** @type {WorkWallModel} */ m) {
    if (!m.views.list.length) return '';
    var phone = document.body.classList.contains('mobile-mode'); // a form row there
    return (
      '<div class="ww-by-row' +
      (phone ? ' m-form-row m-form-pick' : '') +
      '"><label class="ww-label" for="ww-by">' +
      esc(m.views.label) +
      '</label><select id="ww-by" class="ww-by" data-ww="by"><option value=""' +
      (m.by ? '' : ' selected') +
      '>Whole Piece</option>' +
      m.views.list
        .map(function (x) {
          var on = m.by && m.by.id === x.id;
          return '<option value="' + esc(x.id) + '"' + (on ? ' selected' : '') + '>' + esc(x.name) + '</option>';
        })
        .join('') +
      '</select></div>'
    );
  }

  function _wallHtml(/** @type {WorkWallState} */ w, /** @type {WorkWallModel} */ m, /** @type {boolean} */ canGrade) {
    var rows = _shownRows(w, m);
    var course = (typeof COURSES !== 'undefined' && COURSES[w.cid]) || {};
    var html =
      '<div class="ww-page" role="dialog" aria-modal="true" aria-labelledby="ww-title">' +
      '<div class="ww-bar">' +
      '<button type="button" class="ww-back" data-ww="close" aria-label="Back to Assignments">' +
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg></button>' +
      '<div class="ww-titles"><h2 class="ww-title" id="ww-title">Work Wall</h2><span class="ww-sub">' +
      esc((m.a.title || '') + (course.name ? ' · ' + course.name : '')) +
      '</span></div><span class="ww-gap"></span>' +
      '<span class="ww-label" id="ww-sort-label">Sort</span>' +
      '<div class="ww-seg" role="group" aria-labelledby="ww-sort-label">' +
      SORTS.map(function (s) {
        var on = w.sort === s.id;
        return (
          '<button type="button" class="ww-seg-btn' +
          (on ? ' is-on' : '') +
          '" data-ww="sort" data-sort="' +
          s.id +
          '" aria-pressed="' +
          on +
          '">' +
          esc(s.label) +
          '</button>'
        );
      }).join('') +
      '</div>' +
      // Add Work for the Class (teacher/add-work-class.js), on the computer only.
      (window.AddWorkClass && !w.onGrade && AddWorkClass.offered(w.cid, m.a)
        ? '<button type="button" class="ww-add-work" data-ww="addWork">Add Work</button>'
        : '') +
      (canGrade
        ? '<button type="button" class="ww-grade" data-ww="grade"' +
          (rows.length ? '' : ' disabled') +
          '><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4l13 8-13 8z"></path></svg>Grade in This Order</button>'
        : '') +
      '</div>' +
      '<div class="ww-filters"><div class="ww-pills">' +
      _pill(w, 'all', 'All', m.counts.all) +
      LEVELS.map(function (n) {
        return _pill(w, n, scoreLevelText(n, 0), m.counts.level[n], true);
      }).join('') +
      _pill(w, 'tograde', 'To Grade', m.counts.tograde) +
      _pill(w, 'notin', 'Not In', m.counts.notin) +
      '</div><span class="ww-gap"></span>' +
      _byHtml(m) +
      '</div>' +
      '<div class="ww-scroll">';
    if (!rows.length) {
      html += '<p class="ww-empty">No students match this filter.</p>';
    } else {
      _groups(w, rows).forEach(function (g) {
        html += '<section class="ww-group">';
        if (g.title)
          html +=
            '<h3 class="ww-group-head">' +
            (g.level ? '<span class="ww-dot ww-lv-' + g.level + '" aria-hidden="true"></span>' : '') +
            esc(g.title) +
            '<span class="ww-group-n">' +
            esc(g.rows.length + (g.rows.length === 1 ? ' student' : ' students')) +
            '</span></h3>';
        html +=
          '<div class="ww-grid">' +
          g.rows
            .map(function (r) {
              return _cardHtml(w, r);
            })
            .join('') +
          '</div></section>';
      });
    }
    html += '</div></div>';
    return { html: html, rows: rows };
  }

  function _drawWall() {
    var w = _wall;
    if (!w) return;
    var a = _piece(w.cid, w.aid);
    if (!a || !GraderWork.workShown(w.cid, a)) return close();
    if (window.WorkRubricCard) WorkRubricCard.hide();
    var m = _wallModel(w);
    var drawn = _wallHtml(w, m, !!(w.onGrade || (window.PageAssignments && PageAssignments.openGrader)));
    var focus = document.activeElement;
    var keep =
      focus && w.overlay.contains(focus) && focus.getAttribute
        ? {
            ww: focus.getAttribute('data-ww'),
            key: focus.getAttribute('data-sort') || focus.getAttribute('data-filter') || focus.getAttribute('data-sid'),
          }
        : null;
    var scroller = w.overlay.querySelector('.ww-scroll');
    var top = scroller ? scroller.scrollTop : 0;
    // html-safe: _wallHtml escapes every name, title, label and count; the rest is fixed markup
    w.overlay.innerHTML = drawn.html;
    w.shown = drawn.rows.map(function (r) {
      return r.st.id;
    });
    var nowScroll = w.overlay.querySelector('.ww-scroll');
    if (nowScroll) nowScroll.scrollTop = top;
    var cid = w.cid;
    var aid = w.aid;
    w.pics.fill(w.overlay, cid, function (/** @type {HTMLElement} */ img) {
      if (_wall !== w) return null;
      return _pages(getStudentSubmission(cid, /** @type {string} */ (img.getAttribute('data-sid')), aid))[0] || null;
    });
    // Each address is kept until the wall closes, so a sort or a filter
    // asks for nothing again.
    if (keep && keep.ww) {
      var again = Array.prototype.find.call(w.overlay.querySelectorAll('[data-ww="' + keep.ww + '"]'), function (el) {
        var k = el.getAttribute('data-sort') || el.getAttribute('data-filter') || el.getAttribute('data-sid');
        return k === /** @type {{ ww: string, key: string }} */ (keep).key;
      });
      _focus(again);
    }
  }

  function _wallClick(/** @type {MouseEvent} */ e) {
    var w = /** @type {WorkWallState} */ (_wall);
    var btn = /** @type {HTMLButtonElement | null} */ (
      /** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest('[data-ww]')
    );
    if (!w || !btn || btn.disabled || btn.tagName === 'SELECT') return;
    var what = btn.getAttribute('data-ww');
    if (what === 'close') return close();
    if (what === 'sort') {
      w.sort = /** @type {string} */ (btn.getAttribute('data-sort'));
      return _drawWall();
    }
    if (what === 'filter') {
      var f = /** @type {string} */ (btn.getAttribute('data-filter'));
      w.filter = String(w.filter) === f && f !== 'all' ? 'all' : f;
      return _drawWall();
    }
    if (what === 'grade') return _gradeInOrder(w, w.shown[0]);
    if (what === 'addWork')
      return AddWorkClass.open(w.cid, w.aid, {
        onClose: function () {
          if (_wall === w) _drawWall();
        },
      });
    if (what === 'open') {
      var sid = btn.getAttribute('data-sid');
      // With no grader at all, the pages open full size.
      if (w.onGrade || /** @type {any} */ (window.PageAssignments && /** @type {any} */ (PageAssignments).openGrader))
        return _gradeInOrder(w, sid);
      var withPages = w.shown.filter(function (id) {
        return _pages(getStudentSubmission(w.cid, id, w.aid)).length > 0;
      });
      var at = withPages.indexOf(/** @type {string} */ (sid));
      if (at < 0) return;
      var items = withPages.map(function (id) {
        return { cid: w.cid, sid: id, aid: w.aid };
      });
      WorkViewer.open(items, at, { step: 'Student' });
    }
  }

  function _wallChange(/** @type {Event} */ e) {
    var w = _wall;
    if (!w || !e.target || /** @type {HTMLSelectElement} */ (e.target).getAttribute('data-ww') !== 'by') return;
    w.by = /** @type {HTMLSelectElement} */ (e.target).value || '';
    _drawWall();
  }

  /* The grader (unchanged) on the students shown, in the order shown,
     starting at `sid`. The wall draws again when it closes. */
  function _gradeInOrder(/** @type {WorkWallState} */ w, /** @type {string | null} */ sid) {
    if (!sid) return;
    var ids = w.shown.slice();
    if (ids.indexOf(sid) < 0) ids.unshift(sid);
    // A screen with its own grader (the phone) passes its way in.
    if (w.onGrade) return w.onGrade(sid, ids);
    if (!window.PageAssignments || !PageAssignments.openGrader) return;
    var over = !!(window.Router && Router.getCurrentPage && Router.getCurrentPage() === window.PageAssignments);
    PageAssignments.openGrader(w.cid, w.aid, sid, {
      studentIds: ids,
      overPage: over,
      onClose: function () {
        if (_wall !== w) return;
        if (typeof clearProfCache === 'function') clearProfCache();
        _drawWall();
        var back = /** @type {HTMLElement | null} */ (w.overlay.querySelector('.ww-grade'));
        _focus(back);
      },
    });
  }

  function _keydown(/** @type {KeyboardEvent} */ e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    // The page view over the wall takes its own keys (shared/work-viewer.js).
    if (WorkViewer.isOpen()) return;
    if (window.PageAssignments && PageAssignments.graderOpen && PageAssignments.graderOpen()) return;
    if (document.querySelector('.confirm-overlay')) return;
    if (_wall) {
      e.preventDefault();
      close();
    }
  }
  var _keysOn = false;
  function _keys(/** @type {boolean} */ on) {
    if (on === _keysOn) return;
    _keysOn = on;
    if (on) document.addEventListener('keydown', _keydown);
    else document.removeEventListener('keydown', _keydown);
  }

  /**
   * @param {string} cid
   * @param {string} aid
   * @param {WorkWallOpenOpts} [opts]
   */
  function open(cid, aid, opts) {
    var a = _piece(cid, aid);
    if (!a || !GraderWork.workShown(cid, a)) return false;
    close(true);
    opts = opts || {};
    var counts = GraderWork.workCounts(cid, aid);
    var overlay = document.createElement('div');
    overlay.id = 'work-wall-overlay';
    overlay.className = 'ww-overlay';
    document.body.appendChild(overlay);
    _wall = {
      cid: cid,
      aid: aid,
      // To Grade First while work waits; Level once it is all graded.
      sort: counts.ids.tograde.length ? 'tograde' : 'level',
      filter: 'all',
      by: '',
      overlay: overlay,
      pics: WorkThumbs.holder(),
      shown: [],
      onClose: opts.onClose || null,
      onGrade: typeof opts.onGrade === 'function' ? opts.onGrade : null,
      opener: document.activeElement,
    };
    overlay.addEventListener('click', _wallClick);
    overlay.addEventListener('change', _wallChange);
    _keys(true);
    if (window.WorkRubricCard) WorkRubricCard.wire();
    _drawWall();
    var back = /** @type {HTMLElement | null} */ (overlay.querySelector('.ww-back'));
    _focus(back);
    // A signed-in class's work, read again: the wall is drawn again if it changed (S6-W1).
    var mine = _wall;
    if (typeof refreshStudentWork === 'function') {
      refreshStudentWork(cid, { force: true }).then(
        function (/** @type {{ changed?: boolean } | null | undefined} */ res) {
          if (_wall === mine && res && res.changed) _drawWall();
        },
      );
    }
    return true;
  }

  /**
   * @param {boolean} [quiet]
   */
  function close(quiet) {
    WorkViewer.close(true);
    var w = _wall;
    if (!w) return;
    _wall = null;
    if (window.WorkRubricCard) WorkRubricCard.hide();
    w.pics.releaseAll();
    w.overlay.remove();
    if (!_tab) _keys(false);
    if (!quiet && w.opener && w.opener.isConnected) _focus(/** @type {HTMLElement} */ (w.opener));
    if (!quiet && w.onClose) w.onClose();
  }

  /* ── The Work tab on the teacher's student page ──────────────── */
  /**
   * @typedef {object} WorkTabState
   * @property {string} cid
   * @property {string} sid
   * @property {HTMLElement} panel
   * @property {ReturnType<typeof WorkThumbs.holder>} pics
   * @property {number} gen
   * @property {(() => void) | null} onChange
   * @property {(img: HTMLElement) => FvWorkFile | null} lookup
   */
  /** @type {WorkTabState | null} */
  var _tab = null;
  // What the teacher picked, kept while the same student is shown: the
  // competency, where the work stands, the category and the order.
  // Only `key` is set until the first draw, which fills the rest.
  var _tabPick = /** @type {WorkTabPick} */ ({ key: '' });
  // Where a piece stands, as the Assignments page's Show names it.
  var TAB_STATES = [
    { id: 'all', label: 'All' },
    { id: 'tograde', label: 'To Grade' },
    { id: 'toreturn', label: 'To Return' },
    { id: 'returned', label: 'Returned' },
  ];
  var TAB_SORTS = [
    { id: 'new', label: 'Newest First' },
    { id: 'old', label: 'Oldest First' },
  ];
  var SLIDE_MS = 250; // the class dashboard's cards slide this long (dashboard.css .is-sliding)

  function tabOn(/** @type {string} */ cid) {
    return !!cid && GraderWork.workShownInClass(cid);
  }

  /* The pieces this student has work in for, newest first. */
  function _tabPieces(/** @type {string} */ cid, /** @type {string} */ sid) {
    return /** @type {FvAssessment[]} */ (getAssessments(cid) || [])
      .filter(function (a) {
        return a && GraderWork.workShown(cid, a) && !!getStudentSubmission(cid, sid, a.id);
      })
      .map(function (a) {
        var sub = getStudentSubmission(cid, sid, a.id);
        return /** @type {WorkTabPiece} */ ({
          a: a,
          sub: sub,
          pages: _pages(sub),
          at: sub.sent_at || sub.created_at || a.date || '',
        });
      })
      .sort(function (x, y) {
        return String(y.at).localeCompare(String(x.at));
      });
  }

  /* The competencies a piece measures, as the class's sections. */
  function _pieceSections(/** @type {string} */ cid, /** @type {FvAssessment} */ a) {
    var tags = a.rubricId && !isPointsScored(a) ? rubricCompetencyIds(cid, a) : scoreTagIds(a, cid);
    /** @type {string[]} */
    var out = [];
    (tags || []).forEach(function (/** @type {string} */ t) {
      if (isUnlinkedTag(t)) return;
      var sec = getSectionForTag(cid, t);
      if (sec && out.indexOf(sec.id) < 0) out.push(sec.id);
    });
    return out;
  }

  /* To Grade, To Return or Returned. Work that takes nothing new (Send Work
     off) and has no grade yet is still to grade. */
  function _tabState(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {FvAssessment} */ a) {
    var s = GraderWork.workStateOf(cid, a.id, sid);
    if (s === 'tograde' || s === 'toreturn' || s === 'returned') return s;
    return assessmentCellValue(cid, sid, a).kind === 'none' ? 'tograde' : 'returned';
  }

  function tabSummary(/** @type {string} */ cid, /** @type {string} */ sid) {
    var list = _tabPieces(cid, sid);
    var waiting = list.filter(function (p) {
      return GraderWork.workStateOf(cid, p.a.id, sid) === 'tograde';
    }).length;
    // Work to grade takes the figure's place as a blue badge.
    if (waiting) return { badge: waiting + ' to Grade', tone: 'todo' };
    return { stat: _piecesText(list.length) };
  }

  function _piecesText(/** @type {number} */ n) {
    return n + (n === 1 ? ' Piece' : ' Pieces');
  }

  function _hasId(/** @type {{ id: string }[]} */ list, /** @type {string} */ id) {
    return list.some(x => x.id === id);
  }
  // The Work tab's first screen in its order (18 tiles at 1366 by 900), fetched ahead in mountPiece.
  const FIRST_SCREEN = 18;
  function _firstFiles(/** @type {string} */ cid, /** @type {string} */ sid) {
    const shown = _tabModel(cid, sid).shown.slice(0, FIRST_SCREEN);
    return shown.map(p => (WritingWork.has(p.sub) ? null : p.pages[0]));
  }

  /** @returns {WorkTabModel} */
  function _tabModel(/** @type {string} */ cid, /** @type {string} */ sid) {
    var key = cid + '|' + sid;
    if (_tabPick.key !== key) _tabPick = { key: key, comp: '', state: 'all', cat: '', sort: 'new' };
    var pick = _tabPick;
    var pieces = _tabPieces(cid, sid);
    /** @type {string[]} */
    var secIds = [];
    /** @type {string[]} */
    var catIds = [];
    pieces.forEach(function (p) {
      p.secs = _pieceSections(cid, p.a);
      p.secs.forEach(function (id) {
        if (secIds.indexOf(id) < 0) secIds.push(id);
      });
      p.state = _tabState(cid, sid, p.a);
      p.cat = p.a.categoryId || p.a.category_id || '';
      if (p.cat && catIds.indexOf(p.cat) < 0) catIds.push(p.cat);
    });
    var sections = /** @type {FvSection[]} */ (getSections(cid) || []).filter(function (s) {
      return secIds.indexOf(s.id) >= 0;
    });
    if (pick.comp && !_hasId(sections, pick.comp)) pick.comp = '';
    // A category list only when the work spans two or more.
    var cats =
      typeof getCategories === 'function'
        ? /** @type {{ id: string, name?: string }[]} */ (getCategories(cid) || []).filter(function (c) {
            return c && catIds.indexOf(c.id) >= 0;
          })
        : [];
    if (cats.length < 2) cats = [];
    if (pick.cat && !_hasId(cats, pick.cat)) pick.cat = '';
    var inView = pieces.filter(function (p) {
      return (!pick.comp || p.secs.indexOf(pick.comp) >= 0) && (!pick.cat || p.cat === pick.cat);
    });
    /** @type {Record<string, number>} */
    var counts = { all: inView.length, tograde: 0, toreturn: 0, returned: 0 };
    inView.forEach(function (p) {
      counts[p.state]++;
    });
    var shown = inView.filter(function (p) {
      return pick.state === 'all' || p.state === pick.state;
    });
    if (pick.sort === 'old') shown.reverse();
    return { pieces: pieces, sections: sections, cats: cats, counts: counts, shown: shown, pick: pick };
  }

  function _secName(/** @type {FvSection} */ sec) {
    var tag = (sec.tags || [])[0];
    return (tag && tag.label) || sec.name || '';
  }

  function _tabCountText(/** @type {WorkTabModel} */ m) {
    var all = _piecesText(m.pieces.length);
    return m.shown.length === m.pieces.length ? all : m.shown.length + ' of ' + all;
  }

  // html-safe: ids are ours or through esc; labels through esc
  function _tabControlsHtml(/** @type {WorkTabModel} */ m) {
    var pick = m.pick;
    var chip = function (/** @type {string} */ id, /** @type {string} */ label) {
      var on = pick.comp === id;
      return (
        '<button type="button" class="sw-chip' +
        (on ? ' is-on' : '') +
        '" data-sw="comp" data-comp="' +
        esc(id) +
        '" aria-pressed="' +
        on +
        '">' +
        esc(label) +
        '</button>'
      );
    };
    var seg = function (
      /** @type {string} */ what,
      /** @type {{ id: string, label: string }[]} */ list,
      /** @type {string} */ now,
      /** @type {string} */ labelId,
      /** @type {Record<string, number> | null} */ counts,
    ) {
      return (
        '<div class="ww-seg sw-seg" role="group" aria-labelledby="' +
        labelId +
        '">' +
        list
          .map(function (s) {
            var on = now === s.id;
            return (
              '<button type="button" class="ww-seg-btn' +
              (on ? ' is-on' : '') +
              '" data-sw="' +
              what +
              '" data-key="' +
              s.id +
              '" aria-pressed="' +
              on +
              '">' +
              esc(s.label) +
              (counts ? ' <span class="sw-n">' + esc(String(counts[s.id])) + '</span>' : '') +
              '</button>'
            );
          })
          .join('') +
        '</div>'
      );
    };
    var anyPages = m.shown.some(function (p) {
      return p.pages.length > 0;
    });
    return (
      '<div class="sw-bar">' +
      (m.sections.length > 1
        ? chip('', 'All Competencies') +
          m.sections
            .map(function (s) {
              return chip(s.id, _secName(s));
            })
            .join('')
        : '') +
      '<span class="ww-gap"></span>' +
      '<button type="button" class="tb-action-btn tb-action-secondary" data-sw="full"' +
      (anyPages ? '' : ' disabled') +
      '>Flip Through Work</button>' +
      '</div>' +
      '<div class="sw-tools">' +
      '<span class="ww-label" id="sw-state-label">Show</span>' +
      seg('state', TAB_STATES, pick.state, 'sw-state-label', m.counts) +
      (m.cats.length
        ? '<label class="ww-label sw-cat-label" for="sw-cat">Category</label><select id="sw-cat" class="ww-by" data-sw="cat">' +
          '<option value=""' +
          (pick.cat ? '' : ' selected') +
          '>All Categories</option>' +
          m.cats
            .map(function (c) {
              return (
                '<option value="' +
                esc(c.id) +
                '"' +
                (pick.cat === c.id ? ' selected' : '') +
                '>' +
                esc(c.name || '') +
                '</option>'
              );
            })
            .join('') +
          '</select>'
        : '') +
      '<span class="ww-gap"></span>' +
      '<span class="ww-label" id="sw-sort-label">Sort</span>' +
      seg('sort', TAB_SORTS, pick.sort, 'sw-sort-label', null) +
      '</div>'
    );
  }

  // html-safe: ids are ours, the title and words through esc
  function _tabCardHtml(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {WorkTabPiece} */ p) {
    var first = p.pages[0];
    var title = p.a.title || '';
    return (
      '<button type="button" class="sw-card' +
      (first || WritingWork.has(p.sub) ? '' : ' is-empty') +
      '" data-sw="open" data-aid="' +
      esc(p.a.id) +
      '" data-cid="' +
      esc(cid) +
      '" data-sid="' +
      esc(sid) +
      '"><span class="sw-pic">' +
      (WritingWork.has(p.sub)
        ? WritingWork.thumbHtml(p.sub, title + ', writing')
        : first
          ? '<img class="ww-img" data-work-pic data-aid="' + esc(p.a.id) + '" alt="' + esc(title) + '" loading="lazy">'
          : '<span class="ww-nopic">' +
            esc(p.sub.on_paper ? 'Handed in on paper' : _links(p.sub).length ? 'A link' : 'No pages') +
            '</span>') +
      '</span><span class="sw-foot"><span class="sw-title">' +
      esc(title) +
      '</span><span class="sw-row"><span class="sw-date">' +
      esc(_day(p.at)) +
      '</span><span class="ww-gap"></span>' +
      _chipHtml(_mark(cid, sid, p.a, null)) +
      '</span></span></button>'
    );
  }

  function tabHtml(/** @type {string} */ cid, /** @type {string} */ sid) {
    var m = _tabModel(cid, sid);
    var st = /** @type {FvStudent[]} */ (getStudents(cid) || []).find(s => s.id === sid);
    if (!m.pieces.length) {
      return (
        '<div class="sw-tab"><p class="ww-empty">' +
        esc('No work has come in from ' + (st ? displayNameFirst(st) : 'this student') + ' yet.') +
        '</p></div>'
      );
    }
    return (
      '<div class="sw-tab"><div class="sw-controls">' +
      _tabControlsHtml(m) +
      '</div>' +
      '<div class="sw-headrow"><h3 class="sw-head">All Work</h3><span class="sw-count" aria-live="polite">' +
      esc(_tabCountText(m)) +
      '</span></div><div class="sw-grid">' +
      m.shown
        .map(function (p) {
          return _tabCardHtml(cid, sid, p);
        })
        .join('') +
      '</div><p class="ww-empty sw-none"' +
      (m.shown.length ? ' hidden' : '') +
      '>No work matches these filters.</p></div>'
    );
  }

  function _tabMoves(/** @type {Element | null} */ el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    // Nothing laid out (a hidden panel, or no layout at all): nothing to slide.
    if (!(el.getBoundingClientRect().width > 0)) return false;
    return true;
  }

  // A card that stays starts where it was (dx, dy away); with Reduce Motion it is in its place and fades up.
  /** @param {HTMLElement} el @param {number} dx @param {number} dy */
  function _tabFrom(el, dx, dy) {
    var mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    if (mq && mq.matches) el.style.opacity = dx || dy ? '0.45' : '';
    else el.style.transform = dx || dy ? 'translate(' + dx + 'px, ' + dy + 'px)' : '';
  }

  function _swKey(/** @type {Element} */ el) {
    return el.getAttribute('data-comp') != null ? el.getAttribute('data-comp') : el.getAttribute('data-key') || '';
  }

  /* A filter or the order changed: the controls and the count are drawn
     again, and the cards rearrange, not the page. */
  function _tabRedraw(/** @type {WorkTabState} */ t) {
    var root = t.panel.querySelector('.sw-tab');
    var controls = root && root.querySelector('.sw-controls');
    var grid = /** @type {HTMLElement | null} */ (root && root.querySelector('.sw-grid'));
    if (!controls || !grid) {
      if (t.onChange) t.onChange();
      return;
    }
    var move = _tabMoves(grid);
    // Where each card is now, before anything above it changes height.
    /** @type {Record<string, DOMRect>} */
    var before = {};
    Array.prototype.forEach.call(grid.querySelectorAll('.sw-card.is-leaving'), function (el) {
      el.remove();
    });
    if (move) {
      Array.prototype.forEach.call(grid.querySelectorAll('.sw-card[data-aid]'), function (el) {
        before[/** @type {string} */ (el.getAttribute('data-aid'))] = el.getBoundingClientRect();
      });
    }
    var m = _tabModel(t.cid, t.sid);
    var focus = document.activeElement;
    var keep =
      focus && controls.contains(focus) && focus.getAttribute('data-sw')
        ? { sw: focus.getAttribute('data-sw'), key: _swKey(focus) }
        : null;
    // html-safe: _tabControlsHtml escapes every label and id
    controls.innerHTML = _tabControlsHtml(m);
    if (keep) {
      _focus(
        Array.prototype.find.call(controls.querySelectorAll('[data-sw="' + keep.sw + '"]'), function (el) {
          return (
            /** @type {{ sw: string, key: string }} */ (keep).sw === 'cat' ||
            _swKey(el) === /** @type {{ sw: string, key: string }} */ (keep).key
          );
        }),
      );
    }
    var count = /** @type {Element} */ (root).querySelector('.sw-count');
    if (count) count.textContent = _tabCountText(m);
    var none = /** @type {Element} */ (root).querySelector('.sw-none');
    if (none) {
      if (m.shown.length) none.setAttribute('hidden', '');
      else none.removeAttribute('hidden');
    }
    _tabRearrange(t, grid, m, move ? before : null);
  }

  /* FLIP, as the class dashboard's student cards (dash-student-cards.js
     slideFrom): each card that stays starts where it was and slides to its
     new place; a card that comes in fades and grows in; one that goes fades
     out where it was. Cards that stay are moved, not drawn again, so their
     pictures stay. With Reduce Motion on, a card that stays is in its new
     place at once and fades up; one that comes in or goes still fades. */
  function _tabRearrange(
    /** @type {WorkTabState} */ t,
    /** @type {HTMLElement} */ grid,
    /** @type {WorkTabModel} */ m,
    /** @type {Record<string, DOMRect> | null} */ before,
  ) {
    /** @type {Record<string, HTMLElement>} */
    var old = {};
    Array.prototype.forEach.call(grid.querySelectorAll('.sw-card[data-aid]'), function (el) {
      old[el.getAttribute('data-aid')] = el;
    });
    var made = document.createElement('div');
    /** @type {HTMLElement[]} */
    var fresh = [];
    var cards = m.shown.map(function (p) {
      var el = old[p.a.id];
      if (el) {
        delete old[p.a.id];
        return el;
      }
      // html-safe: _tabCardHtml escapes the title; ids are ours
      made.innerHTML = _tabCardHtml(t.cid, t.sid, p);
      el = /** @type {HTMLElement} */ (made.firstElementChild);
      fresh.push(el);
      return el;
    });
    var leaving = Object.keys(old).map(function (k) {
      return old[k];
    });
    leaving.forEach(function (el) {
      if (!before || !before[/** @type {string} */ (el.getAttribute('data-aid'))]) return el.remove();
      var r = before[/** @type {string} */ (el.getAttribute('data-aid'))];
      // Out of the grid's flow, the size it was, until it has faded.
      el.classList.add('is-leaving', 'is-placing');
      el.removeAttribute('data-sw');
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('tabindex', '-1');
      el.style.width = r.width + 'px';
      el.style.height = r.height + 'px';
    });
    cards.forEach(function (el) {
      grid.appendChild(el);
    });
    if (t.lookup) t.pics.fill(grid, t.cid, t.lookup);
    if (!before) return;
    t.gen = (t.gen || 0) + 1;
    var gen = t.gen;
    // Every new place is read before any card is moved.
    var box = grid.getBoundingClientRect();
    var now = cards.map(function (el) {
      return el.getBoundingClientRect();
    });
    leaving.forEach(function (el) {
      var r = before[/** @type {string} */ (el.getAttribute('data-aid'))];
      el.style.left = r.left - box.left + 'px';
      el.style.top = r.top - box.top + 'px';
      el.style.transform = '';
    });
    cards.forEach(function (el, n) {
      var a = before[/** @type {string} */ (el.getAttribute('data-aid'))];
      el.classList.remove('is-sliding');
      el.classList.add('is-placing');
      if (fresh.indexOf(el) >= 0 || !a) {
        el.style.transform = '';
        el.classList.add('is-entering');
        return;
      }
      _tabFrom(el, a.left - now[n].left, a.top - now[n].top);
    });
    // One layout read, so the old places take before the change.
    void grid.offsetHeight;
    cards.concat(leaving).forEach(function (el) {
      el.classList.remove('is-placing', 'is-entering');
      el.classList.add('is-sliding');
      if (!el.classList.contains('is-leaving')) el.style.transform = el.style.opacity = '';
    });
    leaving.forEach(function (el) {
      el.classList.add('is-gone');
    });
    setTimeout(function () {
      if (t.gen !== gen) return;
      leaving.forEach(function (el) {
        el.remove();
      });
      cards.forEach(function (el) {
        el.classList.remove('is-sliding');
      });
    }, SLIDE_MS + 20);
  }

  function _tabClick(/** @type {MouseEvent} */ e) {
    var t = /** @type {WorkTabState} */ (_tab);
    var btn = /** @type {HTMLButtonElement | null} */ (
      /** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest('[data-sw]')
    );
    if (!t || !btn || btn.disabled) return;
    var what = btn.getAttribute('data-sw');
    if (what === 'comp' || what === 'state' || what === 'sort') {
      if (what === 'comp') _tabPick.comp = btn.getAttribute('data-comp') || '';
      else _tabPick[what] = btn.getAttribute('data-key') || (what === 'state' ? 'all' : 'new');
      _tabRedraw(t);
      return;
    }
    var m = _tabModel(t.cid, t.sid);
    var items = m.shown
      .filter(function (p) {
        return p.pages.length > 0;
      })
      .map(function (p) {
        return { cid: t.cid, sid: t.sid, aid: p.a.id };
      });
    var grade = function (/** @type {{ cid?: string, sid?: string, aid: string | null }} */ it) {
      if (_tab !== t || !it.aid || !window.PageAssignments || !PageAssignments.openGrader) return;
      PageAssignments.openGrader(t.cid, it.aid, t.sid, {
        studentIds: [t.sid],
        onClose: function () {
          if (_tab === t && t.onChange) t.onChange();
        },
      });
    };
    var canGrade = !!(window.PageAssignments && PageAssignments.openGrader);
    if (what === 'full') return WorkViewer.open(items, 0, { step: 'Piece', onGrade: canGrade ? grade : null });
    if (what === 'open') {
      var aid = btn.getAttribute('data-aid');
      // The grader on that piece; with none, the pages full size.
      if (canGrade) return grade({ cid: t.cid, sid: t.sid, aid: aid });
      var at = items.findIndex(function (it) {
        return it.aid === aid;
      });
      if (at >= 0) WorkViewer.open(items, at, { step: 'Piece', onGrade: null });
    }
  }

  function _tabChange(/** @type {Event} */ e) {
    var t = _tab;
    if (!t || !e.target || /** @type {HTMLSelectElement} */ (e.target).getAttribute('data-sw') !== 'cat') return;
    _tabPick.cat = /** @type {HTMLSelectElement} */ (e.target).value || '';
    _tabRedraw(t);
  }

  /**
   * @param {HTMLElement | null} panel
   * @param {string} cid
   * @param {string} sid
   * @param {{ onChange?: () => void }} [opts]
   */
  function mountTab(panel, cid, sid, opts) {
    if (!panel) return unmountTab();
    var same = _tab && _tab.cid === cid && _tab.sid === sid;
    var pics = same ? /** @type {WorkTabState} */ (_tab).pics : WorkThumbs.holder();
    if (!same) unmountTab();
    else {
      /** @type {WorkTabState} */ (_tab).panel.removeEventListener('click', _tabClick);
      /** @type {WorkTabState} */ (_tab).panel.removeEventListener('change', _tabChange);
    }
    _tab = {
      cid: cid,
      sid: sid,
      panel: panel,
      pics: pics,
      gen: 0,
      onChange: (opts && opts.onChange) || null,
      lookup: function (img) {
        if (_tab !== t) return null;
        return _pages(getStudentSubmission(cid, sid, /** @type {string} */ (img.getAttribute('data-aid'))))[0] || null;
      },
    };
    var t = _tab;
    panel.addEventListener('click', _tabClick);
    panel.addEventListener('change', _tabChange);
    pics.fill(panel, cid, t.lookup);
    // Kept until the teacher leaves this student or the tab.
    _keys(true);
    if (window.WorkRubricCard) WorkRubricCard.wire();
  }

  /* ── Work on the teacher's other screens ──────────────────────
     seeWorkHtml: See the Work on a student's row in the Assignments page's whole-class grid, when work is in for
     them; it opens the grader on their pages (the page's gradeSubmissions action). Pointing at it, or tabbing to
     it, shows the first pages in a card beside the button, for a look without opening anything (the glance,
     below).

     pieceHtml and mountPiece: the student's pages for one piece, whole, beside the rubric in an open row of All
     Your Work on the teacher's student page, to sit with a student and talk it through. A page opens the grader
     on the piece. unmountTab(true) lets these pictures go too. */
  // html-safe: ids are ours; fixed words
  // icon: the Assignments page's row draws the button as that icon (fixed markup, LINE_ICONS), named See the
  // Work; it then answers null, not '', when the piece shows work but none is in, so the row can offer its +
  // without asking again. known: true or false when the caller has already looked for the student's work, so it
  // is not looked up again.
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string} sid
   * @param {string} [icon]
   * @param {boolean} [known]
   */
  function seeWorkHtml(cid, aid, sid, icon, known) {
    var a = _piece(cid, aid);
    if (!a || !GraderWork.workShown(cid, a)) return '';
    var none = icon ? null : '';
    if (known === false) return none;
    if (known !== true) {
      var subs = typeof getGroupSubmissions === 'function' ? getGroupSubmissions(cid, sid, aid) : [];
      if (!subs.length && !getStudentSubmission(cid, sid, aid)) return none;
    }
    _glanceWire();
    return (
      '<button type="button" class="' +
      (icon ? 'rsg-work-btn' : 'assess-add-work-btn') +
      ' rsg-see-work" data-stop-prop="true" data-action="gradeSubmissions" data-cid="' +
      esc(cid) +
      '" data-aid="' +
      esc(aid) +
      '" data-sid="' +
      esc(sid) +
      '"' +
      (icon ? ' aria-label="See the Work" title="See the Work">' + icon : '>See the Work') +
      '</button>'
    );
  }

  // The web links a teacher attached as the student's work (Demo Mode; the
  // Assignments page's +), only http and https.
  function _links(/** @type {FvWorkSubmission | null | undefined} */ sub) {
    return ((sub && sub.links) || []).filter(function (/** @type {{ url?: string, title?: string }} */ l) {
      return l && /^https?:\/\//i.test(String(l.url || ''));
    });
  }

  // html-safe: the title goes through esc; ids are ours; fixed words
  /* The student's pages beside the feedback on the teacher's student page, each opening the grader:
     thumbnails where the file has one, so a list of many pieces stays light. */
  function pieceHtml(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    var a = _piece(cid, aid);
    if (!a || !GraderWork.workShown(cid, a)) return '';
    var sub = getStudentSubmission(cid, sid, aid);
    if (!sub) return '';
    var pages = _pages(sub);
    var head = '<div class="stu-ov-work" data-aid="' + esc(aid) + '"><div class="stu-ov-label">Your Work</div>';
    var links = _links(sub)
      .map(function (/** @type {{ url?: string, title?: string }} */ l) {
        return (
          '<a class="stu-ov-link" href="' +
          esc(l.url) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(l.title || l.url) +
          '</a>'
        );
      })
      .join('');
    var wr = WritingWork.has(sub) ? '<span class="ovw-page">' + WritingWork.thumbHtml(sub, 'Writing') + '</span>' : '';
    if (!pages.length) return head + (wr || links || '<div class="stu-ov-read">Handed in on paper.</div>') + '</div>';
    return (
      head +
      '<div class="ovw-pages">' +
      wr +
      pages
        .map(function (f, i) {
          var what = 'Page ' + (i + 1) + ' of ' + pages.length;
          return (
            '<button type="button" class="ovw-page" data-ovw="' +
            i +
            '" aria-label="' +
            esc(what + ', open in the grader') +
            '"><img class="ovw-img" data-work-pic' +
            (f.thumb_path ? '' : ' data-work-which="page"') +
            ' data-aid="' +
            esc(aid) +
            '" data-page="' +
            i +
            '" alt="' +
            esc(what + ' of ' + (a.title || 'this work')) +
            '" loading="lazy"></button>'
          );
        })
        .join('') +
      '</div></div>'
    );
  }

  /**
   * The open rows' pictures on the student page.
   * @typedef {object} WorkRowState
   * @property {string} cid
   * @property {string} sid
   * @property {HTMLElement} root
   * @property {ReturnType<typeof WorkThumbs.holder>} pics
   */
  /** @type {WorkRowState | null} */
  var _row = null;
  function _rowClick(/** @type {MouseEvent} */ e) {
    var r = _row;
    var btn = /** @type {HTMLButtonElement | null} */ (
      /** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest('[data-ovw]')
    );
    var box = btn && btn.closest('.stu-ov-work');
    if (!r || !box) return;
    var aid = box.getAttribute('data-aid');
    var pa = window.PageAssignments;
    if (pa && pa.openGrader && aid) return pa.openGrader(r.cid, aid, r.sid, { studentIds: [r.sid] });
    WorkViewer.open([{ cid: r.cid, sid: r.sid, aid: aid }], 0, {
      step: 'Piece',
      page: Number(/** @type {HTMLElement} */ (btn).getAttribute('data-ovw')) || 0,
    });
  }
  function mountPiece(/** @type {HTMLElement | null} */ root, /** @type {string} */ cid, /** @type {string} */ sid) {
    if (_row && (_row.root !== root || _row.cid !== cid || _row.sid !== sid)) unmountPiece();
    if (!root) return;
    if (!_row) {
      _row = { cid: cid, sid: sid, root: root, pics: WorkThumbs.holder() };
      root.addEventListener('click', _rowClick);
    }
    var r = _row;
    r.pics.sweep();
    r.pics.fill(root, cid, function (/** @type {HTMLElement} */ img) {
      if (_row !== r || !img.closest('.stu-ov-work')) return null;
      var sub = getStudentSubmission(cid, sid, /** @type {string} */ (img.getAttribute('data-aid')));
      return _pages(sub)[Number(img.getAttribute('data-page')) || 0] || null;
    });
    // The page is on another tab than Work: that tab's first pictures are fetched in idle time, while it still is.
    if (!_tab && tabOn(cid)) WorkThumbs.warmLater(cid, () => (_tab || _row !== r ? [] : _firstFiles(cid, sid)));
  }
  function unmountPiece() {
    if (!_row) return;
    _row.root.removeEventListener('click', _rowClick);
    _row.pics.releaseAll();
    _row = null;
    WorkViewer.close(true);
    if (!_wall && !_tab) _keys(false);
  }

  /**
   * @param {boolean} [all]
   */
  function unmountTab(all) {
    if (all) unmountPiece();
    var t = _tab;
    if (!t) return;
    _tab = null;
    if (window.WorkRubricCard) WorkRubricCard.hide();
    WorkViewer.close(true);
    t.panel.removeEventListener('click', _tabClick);
    t.panel.removeEventListener('change', _tabChange);
    t.pics.releaseAll();
    if (!_wall) _keys(false);
  }

  return {
    open: open,
    close: close,
    isOpen: function () {
      return !!_wall;
    },
    tabOn: tabOn,
    tabSummary: tabSummary,
    tabHtml: tabHtml,
    mountTab: mountTab,
    unmountTab: unmountTab,
    seeWorkHtml: seeWorkHtml,
    // A piece's mark and chip as its card shows them: the rubric card's overall (teacher/work-rubric-card.js).
    cardMark: function (/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
      var a = _piece(cid, aid);
      if (!a) return null;
      var mark = _mark(cid, sid, a, null);
      return { piece: a, mark: mark, chip: _chipHtml(mark), day: _day };
    },
    pieceHtml: pieceHtml,
    mountPiece: mountPiece,
  };
})();

window.WorkWall = WorkWall; // bridge until the classic files that read it import it
