// @ts-check
/* sweep.js — Class sweep: work down the roster with one or two taps per
   student (docs/DECISIONS.md, "Observations (2026-10-18)", Mockup B).

   A student is done when they have any observation dated today, from any
   surface, so the sweep composes with everything else and survives a
   reload. Skip is per device: localStorage keyed by course and date. */

export const MSweep = (function () {
  'use strict';

  var MC = window.MComponents;
  var UNDO_MS = 6000;
  var ORDER_KEY = 'gb-sweep-order';
  var SKIP_PREFIX = 'gb-sweep-skipped-';
  var TYPES = [
    { key: 'strength', label: 'Strength' },
    { key: 'growth', label: 'Growth' },
    { key: 'concern', label: 'Concern' },
    { key: 'note', label: 'Note' },
  ];

  /* ── Pure helpers ─────────────────────────────────────────── */
  /** @param {string | number | Date} iso
   * @returns {string} */
  function localDay(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }

  /** @param {FvObservation} ob
   * @returns {string} */
  function obDay(ob) {
    return ob.created ? localDay(ob.created) : ob.date || '';
  }

  /* sid → true for every student with an observation dated `today`. */
  /**
   * @param {FvObservation[] | null | undefined} obs
   * @param {string} today
   * @returns {SweepIdMap}
   */
  function doneSet(obs, today) {
    /** @type {SweepIdMap} */ var done = {};
    (obs || []).forEach(function (ob) {
      if (ob && ob.studentId && obDay(ob) === today) done[ob.studentId] = true;
    });
    return done;
  }

  /* sid → newest `created` among that student's observations. */
  /**
   * @param {FvObservation[] | null | undefined} obs
   * @returns {Record<string, string>}
   */
  function lastObserved(obs) {
    /** @type {Record<string, string>} */ var last = {};
    (obs || []).forEach(function (ob) {
      if (!ob || !ob.studentId || !ob.created) return;
      if (!last[ob.studentId] || ob.created > last[ob.studentId]) last[ob.studentId] = ob.created;
    });
    return last;
  }

  /** @param {FvStudent} st
   * @returns {string} */
  function firstName(st) {
    return st.preferred || st.firstName || st.lastName || '';
  }

  /** @param {FvStudent} st
   * @returns {string} */
  function fullName(st) {
    return (firstName(st) + ' ' + (st.lastName || '')).trim();
  }

  /* sid → tile label: the first name, with a last initial when two
     students share it, and the whole last name if that still collides. */
  /**
   * @param {FvStudent[]} students
   * @returns {Record<string, string>}
   */
  function tileNames(students) {
    /**
     * @param {FvStudent[]} list
     * @param {(st: FvStudent) => string} fn
     * @returns {Record<string, number>}
     */
    function count(list, fn) {
      /** @type {Record<string, number>} */ var n = {};
      list.forEach(function (st) {
        var k = fn(st).toLowerCase();
        n[k] = (n[k] || 0) + 1;
      });
      return n;
    }
    /** @param {FvStudent} st */
    var withInitial = function (st) {
      var initial = (st.lastName || '').charAt(0);
      return initial ? firstName(st) + ' ' + initial + '.' : firstName(st);
    };
    var firsts = count(students, firstName);
    var initials = count(students, withInitial);
    /** @type {Record<string, string>} */ var names = {};
    students.forEach(function (st) {
      if (firsts[firstName(st).toLowerCase()] < 2) names[st.id] = firstName(st);
      else if (initials[withInitial(st).toLowerCase()] < 2) names[st.id] = withInitial(st);
      else names[st.id] = fullName(st);
    });
    return names;
  }

  /* Student ids in sweep order. 'roster' keeps the roster as given;
     'longest' puts never-observed students first, then the longest since
     an observation, ties in roster order. */
  /**
   * @param {FvStudent[]} students
   * @param {string} mode
   * @param {Record<string, string>} last
   * @returns {string[]}
   */
  function orderIds(students, mode, last) {
    var ids = students.map(function (st) {
      return st.id;
    });
    if (mode !== 'longest') return ids;
    /** @type {Record<string, number>} */ var pos = {};
    ids.forEach(function (id, i) {
      pos[id] = i;
    });
    return ids.slice().sort(function (a, b) {
      return (last[a] || '').localeCompare(last[b] || '') || pos[a] - pos[b];
    });
  }

  /* The next student after `afterSid` (wrapping round) who is neither done
     nor skipped, or null when no one is left. */
  /**
   * @param {string[]} ids
   * @param {SweepIdMap} done
   * @param {SweepIdMap} skipped
   * @param {string | null} afterSid
   * @returns {string | null}
   */
  function nextStudent(ids, done, skipped, afterSid) {
    var start = afterSid ? ids.indexOf(afterSid) + 1 : 0;
    for (var i = 0; i < ids.length; i++) {
      var id = ids[(start + i) % ids.length];
      if (id !== afterSid && !done[id] && !skipped[id]) return id;
    }
    return null;
  }

  /* ── Device storage ───────────────────────────────────────── */
  function readOrder() {
    try {
      return localStorage.getItem(ORDER_KEY) === 'longest' ? 'longest' : 'roster';
    } catch (e) {
      return 'roster';
    }
  }

  /** @param {string} mode */
  function writeOrder(mode) {
    try {
      localStorage.setItem(ORDER_KEY, mode);
    } catch (e) {
      /* a remembered order is a convenience */
    }
  }

  /**
   * @param {string} cid
   * @param {string} day
   * @returns {string}
   */
  function skipKey(cid, day) {
    return SKIP_PREFIX + cid + '-' + day;
  }

  /**
   * @param {string} cid
   * @param {string} day
   * @returns {SweepIdMap}
   */
  function readSkipped(cid, day) {
    /** @type {SweepIdMap} */ var out = {};
    try {
      /** @type {string[]} */ (JSON.parse(localStorage.getItem(skipKey(cid, day)) || '[]')).forEach(function (sid) {
        out[sid] = true;
      });
    } catch (e) {
      /* nothing skipped */
    }
    return out;
  }

  /* Writes today's set and drops this class's older days. */
  /**
   * @param {string} cid
   * @param {string} day
   * @param {SweepIdMap} skipped
   */
  function writeSkipped(cid, day, skipped) {
    try {
      var prefix = SKIP_PREFIX + cid + '-';
      var stale = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0 && k !== skipKey(cid, day)) stale.push(k);
      }
      stale.forEach(function (k) {
        localStorage.removeItem(k);
      });
      var ids = Object.keys(skipped).filter(function (sid) {
        return skipped[sid];
      });
      if (ids.length) localStorage.setItem(skipKey(cid, day), JSON.stringify(ids));
      else localStorage.removeItem(skipKey(cid, day));
    } catch (e) {
      /* skipping is a convenience */
    }
  }

  /* ── Screen state ─────────────────────────────────────────── */
  /**
   * @typedef {object} SweepState
   * @property {string} cid
   * @property {string} day
   * @property {string} order
   * @property {Record<string, boolean>} skipped
   * @property {string[]} ids
   * @property {string | null} sid
   * @property {string | null} type
   * @property {string | null} listType
   * @property {string | null} starterKey
   * @property {boolean} writing
   * @property {string} text
   * @property {boolean} finished
   */
  /** The open sweep; null while it is closed. */
  var _s = /** @type {SweepState | null} */ (null);

  function _today() {
    return typeof getTodayStr === 'function' ? getTodayStr() : localDay(new Date().toISOString());
  }

  /**
   * @param {string} cid
   * @returns {FvStudent[]}
   */
  function _students(cid) {
    return sortStudents(getStudents(cid).slice(), 'alpha');
  }

  /**
   * @param {string} cid
   * @returns {SweepStarter[]}
   */
  function _starters(cid) {
    return /** @type {any} */ (MObserve).quickStarters(cid).items;
  }

  /* Starters with the chosen type's first, otherwise in bank order. */
  /**
   * @param {SweepStarter[]} items
   * @param {string | null} type
   * @returns {SweepStarter[]}
   */
  function sortStarters(items, type) {
    if (!type) return items.slice();
    return items
      .filter(function (t) {
        return t.sentiment === type;
      })
      .concat(
        items.filter(function (t) {
          return t.sentiment !== type;
        }),
      );
  }

  /** @param {string} cid */
  function _open(cid) {
    var day = _today();
    _s = {
      cid: cid,
      day: day,
      order: readOrder(),
      skipped: readSkipped(cid, day),
      ids: [],
      sid: null,
      type: null,
      listType: null,
      starterKey: null,
      writing: false,
      text: '',
      finished: false,
    };
    _reorder();
  }

  function _reorder() {
    if (!_s) return;
    _s.ids = orderIds(_students(_s.cid), _s.order, lastObserved(getAllQuickObs(_s.cid)));
  }

  /** @returns {SweepIdMap} */
  function _done() {
    if (!_s) return {};
    return doneSet(getAllQuickObs(_s.cid), _s.day);
  }

  /** @returns {SweepStarter | null} */
  function _starter() {
    if (!_s || !_s.starterKey) return null;
    var s = _s;
    return (
      _starters(_s.cid).find(function (t) {
        return t.key === s.starterKey;
      }) || null
    );
  }

  /* What Save and next would write: the typed text when writing, otherwise
     the chosen starter's text. */
  /** @returns {SweepDraft} */
  function _draft() {
    if (!_s) return { text: '', sentiment: null, context: null, dims: [] };
    var st = _starter();
    var text = _s.writing ? _s.text : st ? st.text : '';
    return {
      text: (text || '').trim(),
      sentiment: _s.type || null,
      context: st ? st.context || null : null,
      dims: st ? (st.dims || []).slice() : [],
    };
  }

  /* ── Rendering ────────────────────────────────────────────── */
  var TICK =
    '<svg class="m-sweep-tick" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 7.5l3 3 6-7"/></svg>';

  /** @param {SweepIdMap} done
   * @returns {string} */
  function _countText(done) {
    if (!_s) return '';
    var n = _s.ids.filter(function (id) {
      return done[id];
    }).length;
    return n + ' of ' + _s.ids.length + ' observed today';
  }

  /** @param {SweepIdMap} done
   * @returns {string} */
  // html-safe: ids, labels and names go through MC.esc; state and TICK are constants.
  function _gridHtml(done) {
    if (!_s) return '';
    var s = _s;
    var students = _students(_s.cid);
    /** @type {Record<string, FvStudent>} */ var byId = {};
    students.forEach(function (st) {
      byId[st.id] = st;
    });
    var names = tileNames(students);
    return _s.ids
      .map(function (id) {
        var state = done[id] ? 'done' : s.skipped[id] ? 'skipped' : '';
        var label = names[id] + (state === 'done' ? ', observed today' : state === 'skipped' ? ', skipped' : '');
        return (
          '<button class="m-sweep-tile' +
          (id === s.sid ? ' m-sweep-current' : '') +
          '" data-action="m-sweep-pick" data-sid="' +
          MC.esc(id) +
          '" data-state="' +
          state +
          '" aria-label="' +
          MC.esc(label) +
          '"' +
          (id === s.sid ? ' aria-current="true"' : '') +
          '>' +
          (state === 'done' ? TICK : '') +
          '<span class="m-sweep-tile-name">' +
          MC.esc(names[id] || '') +
          '</span></button>'
        );
      })
      .join('');
  }

  // html-safe: fixed keys and labels.
  function _orderHtml() {
    if (!_s) return '';
    var s = _s;
    return [
      { key: 'roster', label: 'Roster Order' },
      { key: 'longest', label: 'Longest Since Observed' },
    ]
      .map(function (o) {
        var on = s.order === o.key;
        return (
          '<button class="m-seg-btn m-sweep-order-btn' +
          (on ? ' m-seg-active' : '') +
          '" role="radio" aria-checked="' +
          on +
          '" data-action="m-sweep-order" data-val="' +
          o.key +
          '">' +
          o.label +
          '</button>'
        );
      })
      .join('');
  }

  /** @param {SweepIdMap} done
   * @returns {string} */
  // html-safe: names, starter keys and text go through MC.esc; TYPES are constants; typePill and tagChips are checked; counts are numbers.
  function _panelHtml(done) {
    if (!_s) return '';
    var s = _s;
    if (_s.finished) {
      var allDone = _s.ids.every(function (id) {
        return done[id];
      });
      var skippedN = _s.ids.filter(function (id) {
        return !done[id] && s.skipped[id];
      }).length;
      return (
        '<section class="m-sweep-panel m-sweep-finished" aria-live="polite">' +
        '<div class="m-sweep-finished-title">' +
        (allDone
          ? 'Everyone has an observation today'
          : 'No one left. ' + skippedN + (skippedN === 1 ? ' student' : ' students') + ' skipped for today.') +
        '</div>' +
        '<button class="m-btn-primary" data-action="m-sweep-done">Done</button>' +
        '</section>'
      );
    }
    if (!_s.sid) {
      return _s.ids.length
        ? ''
        : '<div class="m-empty"><div class="m-empty-title">No students in this class</div></div>';
    }
    var st = /** @type {FvStudent[]} */ (getStudents(_s.cid)).find(function (x) {
      return x.id === s.sid;
    });
    if (!st) return '';
    var chosen = _starter();
    var draft = _draft();

    var types = TYPES.map(function (t) {
      var on = s.type === t.key;
      return (
        '<button class="m-sentiment-btn m-sweep-type' +
        (on ? ' m-selected' : '') +
        '" role="radio" aria-checked="' +
        on +
        '" data-action="m-sweep-type" data-val="' +
        t.key +
        '" data-sentiment="' +
        t.key +
        '">' +
        t.label +
        '</button>'
      );
    }).join('');

    var starters = sortStarters(_starters(_s.cid), _s.listType)
      .map(function (t) {
        var on = t.key === s.starterKey;
        return (
          '<button class="m-quick-template m-sweep-starter' +
          (on ? ' m-selected' : '') +
          '" aria-pressed="' +
          on +
          '" data-action="m-sweep-starter" data-key="' +
          MC.esc(t.key) +
          '"><span>' +
          MC.esc(t.text) +
          '</span>' +
          MObserve.typePill(t.sentiment) +
          '</button>'
        );
      })
      .join('');

    var tags = chosen ? MObserve.tagChips(chosen.dims) : '';

    return (
      '<section class="m-sweep-panel" aria-label="' +
      MC.esc('Observation for ' + fullName(st)) +
      '">' +
      '<div class="m-sweep-panel-name">' +
      MC.esc(fullName(st)) +
      '</div>' +
      '<div class="m-sentiment-row m-sweep-types" role="radiogroup" aria-label="Type">' +
      types +
      '</div>' +
      '<div class="m-sweep-starters">' +
      starters +
      '</div>' +
      (_s.writing
        ? '<label class="m-sheet-label" for="m-sweep-text">Observation</label>' +
          '<textarea class="m-sheet-textarea" id="m-sweep-text" rows="3" placeholder="What did you notice?">' +
          MC.esc(_s.text) +
          '</textarea>'
        : '<button class="m-quick-compose m-sweep-write" data-action="m-sweep-write">Write Instead…</button>') +
      (tags ? '<div class="m-obs-tags m-sweep-tags">' + tags + '</div>' : '') +
      '<div class="m-sweep-actions">' +
      '<button class="m-btn-primary" id="m-sweep-save" data-action="m-sweep-save"' +
      (draft.text ? '' : ' disabled') +
      '>Save and Next</button>' +
      '<button class="m-btn-ghost m-sweep-skip" data-action="m-sweep-skip">' +
      (_s.skipped[_s.sid] ? 'Undo skip' : 'Skip') +
      '</button>' +
      '</div>' +
      '</section>'
    );
  }

  // `opts.keep` draws the sweep in progress again instead of starting over.
  /**
   * @param {string} cid
   * @param {SweepRenderOpts} [opts]
   * @returns {string}
   */
  function render(cid, opts) {
    if (!(opts && opts.keep && _s && _s.cid === cid)) _open(cid);
    var done = _done();
    return (
      '<div class="m-screen" id="m-screen-obs-sweep">' +
      MC.navBar({ id: 'obs-sweep', title: 'Sweep', backLabel: 'Observe', compact: true }) +
      '<div class="m-screen-content" id="m-sweep-content">' +
      '<div class="m-sweep-head">' +
      '<div class="m-sweep-count" id="m-sweep-count" aria-live="polite">' +
      _countText(done) +
      '</div>' +
      '<div class="m-segmented m-sweep-order" role="radiogroup" aria-label="Order">' +
      _orderHtml() +
      '</div>' +
      '</div>' +
      '<div class="m-sweep-grid" id="m-sweep-grid">' +
      _gridHtml(done) +
      '</div>' +
      '<div id="m-sweep-panel">' +
      _panelHtml(done) +
      '</div>' +
      '<div style="height:80px"></div>' +
      '</div>' +
      '</div>'
    );
  }

  /** @param {string} id */
  function _el(id) {
    return /** @type {HTMLElement} */ (document.getElementById(id));
  }

  /* Redraws the count, grid and panel from the data. */
  /** @param {SweepRefreshOpts} [opts] */
  function refresh(opts) {
    if (!_s || !_el('m-screen-obs-sweep')) return;
    var done = _done();
    var count = _el('m-sweep-count');
    if (count) count.textContent = _countText(done);
    var order = document.querySelector('#m-screen-obs-sweep .m-sweep-order');
    if (order) order.innerHTML = _orderHtml();
    var grid = _el('m-sweep-grid');
    if (grid) grid.innerHTML = _gridHtml(done);
    var panel = _el('m-sweep-panel');
    if (panel) panel.innerHTML = _panelHtml(done);
    _bindText();
    if (opts && opts.scroll) _scrollToPanel(panel);
    if (opts && opts.focusText) {
      var ta = _el('m-sweep-text');
      if (ta) ta.focus();
    }
  }

  /* Brings the panel's top (the student's name) just under the glass nav bar: the content's scroll-padding-top is
     the bar's height, and the panel's scroll-margin-top (styles.css) the 8 px under it. */
  /** @param {HTMLElement | null} panel */
  function _scrollToPanel(panel) {
    if (!panel || typeof panel.scrollIntoView !== 'function') return;
    var calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  }

  function _updateSave() {
    var btn = /** @type {HTMLButtonElement} */ (_el('m-sweep-save'));
    if (btn) btn.disabled = !_draft().text;
  }

  /* Enter saves, Shift+Enter adds a line. */
  function _bindText() {
    var ta = /** @type {HTMLTextAreaElement & { _sweepBound?: boolean }} */ (_el('m-sweep-text'));
    if (!ta || ta._sweepBound) return;
    ta._sweepBound = true;
    ta.addEventListener('input', function () {
      if (!_s) return;
      _s.text = ta.value;
      _updateSave();
    });
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        saveAndNext();
      }
    });
  }

  /** @param {string | null} sid */
  function _resetPanel(sid) {
    if (!_s) return;
    _s.sid = sid;
    _s.type = null;
    _s.listType = null;
    _s.starterKey = null;
    _s.writing = false;
    _s.text = '';
    _s.finished = !sid;
  }

  /* ── Actions ──────────────────────────────────────────────── */
  /** @param {string} sid */
  function pick(sid) {
    if (!_s || _s.ids.indexOf(sid) < 0) return;
    _resetPanel(sid);
    refresh({ scroll: true });
  }

  /** @param {string | null} mode */
  function setOrder(mode) {
    if (!_s || (mode !== 'roster' && mode !== 'longest')) return;
    _s.order = mode;
    writeOrder(mode);
    _reorder();
    refresh();
  }

  /** @param {string | null} type */
  function setType(type) {
    if (!_s || !_s.sid) return;
    _s.type = _s.type === type ? null : type;
    _s.listType = _s.type;
    refresh();
  }

  /* A starter's own type preselects the type button. */
  /** @param {string | null} key */
  function chooseStarter(key) {
    if (!_s || !_s.sid) return;
    if (_s.starterKey === key) {
      _s.starterKey = null;
    } else {
      _s.starterKey = key;
      var st = _starter();
      if (st && st.sentiment) _s.type = st.sentiment;
      if (_s.writing && st && !_s.text.trim()) _s.text = st.text;
    }
    refresh();
  }

  function writeInstead() {
    if (!_s || !_s.sid) return;
    var st = _starter();
    _s.writing = true;
    _s.text = st ? st.text : '';
    refresh({ focusText: true });
  }

  /** @param {string} fromSid */
  function _advance(fromSid) {
    if (!_s) return;
    var next = nextStudent(_s.ids, _done(), _s.skipped, fromSid);
    _resetPanel(next);
    refresh({ scroll: true });
  }

  /* Saves through addQuickOb, offers Undo for that one observation, marks
     the tile done and opens the next student left. */
  function saveAndNext() {
    if (!_s || !_s.sid) return;
    var draft = _draft();
    if (!draft.text) return;
    var cid = _s.cid;
    var sid = _s.sid;
    /** @type {SweepIdMap} */ var before = {};
    getStudentQuickObs(cid, sid).forEach(function (o) {
      before[o.id] = true;
    });
    var ok;
    try {
      ok = addQuickOb(cid, sid, draft.text, draft.dims, draft.sentiment, draft.context);
    } catch (e) {
      MC.showToast('Failed to save — try again');
      return;
    }
    MC.haptic();
    if (ok === false) {
      MC.showToast("Couldn't save — local storage full. Try again after freeing space.");
      return;
    }
    var saved = getStudentQuickObs(cid, sid).find(function (o) {
      return !before[o.id];
    });
    if (_s.skipped[sid]) {
      delete _s.skipped[sid];
      writeSkipped(cid, _s.day, _s.skipped);
    }
    var st = /** @type {FvStudent[]} */ (getStudents(cid)).find(function (x) {
      return x.id === sid;
    });
    MC.showToast('Saved for ' + (st ? firstName(st) : 'student'), {
      duration: UNDO_MS,
      onUndo: /** @type {any} */ (
        saved
          ? function () {
              undo(cid, sid, saved.id);
            }
          : null
      ),
    });
    _advance(sid);
  }

  /* Removes exactly the observation Save and next wrote, through the
     phone's delete path, with no confirm. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} obId
   */
  function undo(cid, sid, obId) {
    var id = typeof resolveObservationId === 'function' ? resolveObservationId(cid, obId) : obId;
    MObserve.deleteObservation(cid, sid, id);
    if (_s && _s.cid === cid) {
      if (_s.finished) _resetPanel(sid);
      refresh();
    }
  }

  function skip() {
    if (!_s || !_s.sid) return;
    var sid = _s.sid;
    if (_s.skipped[sid]) {
      delete _s.skipped[sid];
      writeSkipped(_s.cid, _s.day, _s.skipped);
      refresh();
      return;
    }
    _s.skipped[sid] = true;
    writeSkipped(_s.cid, _s.day, _s.skipped);
    _advance(sid);
  }

  /**
   * @param {string} action
   * @param {Element} target
   */
  function handleAction(action, target) {
    var val = target && target.getAttribute ? target.getAttribute('data-val') : null;
    if (action === 'm-sweep-pick') pick(/** @type {string} */ (target.getAttribute('data-sid')));
    else if (action === 'm-sweep-order') setOrder(val);
    else if (action === 'm-sweep-type') setType(val);
    else if (action === 'm-sweep-starter') chooseStarter(target.getAttribute('data-key'));
    else if (action === 'm-sweep-write') writeInstead();
    else if (action === 'm-sweep-save') saveAndNext();
    else if (action === 'm-sweep-skip') skip();
  }

  function isOpen() {
    return !!(_s && _el('m-screen-obs-sweep'));
  }

  /* The screen closed: the feed below picks up what was saved. */
  function close() {
    var cid = _s ? _s.cid : null;
    _s = /** @type {SweepState | null} */ (null);
    if (cid) MObserve.refreshFeed(cid);
  }

  return {
    render: render,
    refresh: refresh,
    handleAction: handleAction,
    isOpen: isOpen,
    close: close,
    pick: pick,
    undo: undo,
    skip: skip,
    _helpers: {
      localDay: localDay,
      doneSet: doneSet,
      lastObserved: lastObserved,
      tileNames: tileNames,
      orderIds: orderIds,
      nextStudent: nextStudent,
      sortStarters: sortStarters,
      readSkipped: readSkipped,
      writeSkipped: writeSkipped,
      readOrder: readOrder,
    },
  };
})();

window.MSweep = MSweep; // bridge until the classic files that read it import it
