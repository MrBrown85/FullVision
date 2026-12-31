// @ts-check
/* sweep.ts — Class sweep: work down the roster with one or two taps per
   student (docs/DECISIONS.md, "Observations (2026-10-18)", Mockup B).

   A student is done when they have any observation dated today, from any
   surface, so the sweep composes with everything else and survives a
   reload. Skip is per device: localStorage keyed by course and date. */

import type { ClassId, TagId } from '../data-api/ids.ts';
import { toStudentId } from '../data-api/ids.ts';
import type { ObservationContext, ObservationType } from '../data-api/observations.ts';
import { TYPES } from '../features/observations/model/kinds.ts';
import { addOne, classOf, notSaved, readNotes, studentsOf } from './observe-notes.ts';
import type { QuickStarter } from './tab-observe.ts';
import { MObserve } from './tab-observe.ts';

/** A student as the grid names them. */
interface SweepStudent {
  id: string;
  preferred?: string;
  firstName?: string;
  lastName?: string;
}
/** What the grid takes from an observation: whose it is and when it was written. */
interface SweepNote {
  studentId?: string;
  created?: string;
}

export interface SweepState {
  /** Null for a teacher with no class yet. */
  cid: ClassId | null;
  day: string;
  order: string;
  skipped: Record<string, boolean>;
  ids: string[];
  sid: string | null;
  type: ObservationType | null;
  listType: ObservationType | null;
  starterKey: string | null;
  writing: boolean;
  text: string;
  finished: boolean;
}

export const MSweep = (function () {
  'use strict';

  const MC = window.MComponents;
  const UNDO_MS = 6000;
  const ORDER_KEY = 'gb-sweep-order';
  const SKIP_PREFIX = 'gb-sweep-skipped-';

  /* ── Pure helpers ─────────────────────────────────────────── */
  function localDay(iso: string | number | Date): string {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  }

  /* sid → true for every student with an observation dated `today`. */
  function doneSet(obs: SweepNote[] | null | undefined, today: string): SweepIdMap {
    const done: SweepIdMap = {};
    (obs || []).forEach(function (ob) {
      if (ob && ob.studentId && localDay(ob.created || '') === today) done[ob.studentId] = true;
    });
    return done;
  }

  /* sid → newest `created` among that student's observations. */
  function lastObserved(obs: SweepNote[] | null | undefined): Record<string, string> {
    const last: Record<string, string> = {};
    (obs || []).forEach(function (ob) {
      if (!ob || !ob.studentId || !ob.created) return;
      if (!last[ob.studentId] || ob.created > last[ob.studentId]) last[ob.studentId] = ob.created;
    });
    return last;
  }

  function firstName(st: SweepStudent): string {
    return st.preferred || st.firstName || st.lastName || '';
  }

  function fullName(st: SweepStudent): string {
    return (firstName(st) + ' ' + (st.lastName || '')).trim();
  }

  /* sid → tile label: the first name, with a last initial when two
     students share it, and the whole last name if that still collides. */
  function tileNames(students: SweepStudent[]): Record<string, string> {
    function count(list: SweepStudent[], fn: (st: SweepStudent) => string): Record<string, number> {
      const n: Record<string, number> = {};
      list.forEach(function (st) {
        const k = fn(st).toLowerCase();
        n[k] = (n[k] || 0) + 1;
      });
      return n;
    }
    const withInitial = function (st: SweepStudent) {
      const initial = (st.lastName || '').charAt(0);
      return initial ? firstName(st) + ' ' + initial + '.' : firstName(st);
    };
    const firsts = count(students, firstName);
    const initials = count(students, withInitial);
    const names: Record<string, string> = {};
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
  function orderIds(students: SweepStudent[], mode: string, last: Record<string, string>): string[] {
    const ids = students.map(function (st) {
      return st.id;
    });
    if (mode !== 'longest') return ids;
    const pos: Record<string, number> = {};
    ids.forEach(function (id, i) {
      pos[id] = i;
    });
    return ids.slice().sort(function (a, b) {
      return (last[a] || '').localeCompare(last[b] || '') || pos[a] - pos[b];
    });
  }

  /* The next student after `afterSid` (wrapping round) who is neither done
     nor skipped, or null when no one is left. */
  function nextStudent(ids: string[], done: SweepIdMap, skipped: SweepIdMap, afterSid: string | null): string | null {
    const start = afterSid ? ids.indexOf(afterSid) + 1 : 0;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[(start + i) % ids.length];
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

  function writeOrder(mode: string) {
    try {
      localStorage.setItem(ORDER_KEY, mode);
    } catch (e) {
      /* a remembered order is a convenience */
    }
  }

  function skipKey(cid: string, day: string): string {
    return SKIP_PREFIX + cid + '-' + day;
  }

  function readSkipped(cid: string, day: string): SweepIdMap {
    const out: SweepIdMap = {};
    try {
      (JSON.parse(localStorage.getItem(skipKey(cid, day)) || '[]') as string[]).forEach(function (sid) {
        out[sid] = true;
      });
    } catch (e) {
      /* nothing skipped */
    }
    return out;
  }

  /* Writes today's set and drops this class's older days. */
  function writeSkipped(cid: string, day: string, skipped: SweepIdMap) {
    try {
      const prefix = SKIP_PREFIX + cid + '-';
      const stale = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0 && k !== skipKey(cid, day)) stale.push(k);
      }
      stale.forEach(function (k) {
        localStorage.removeItem(k);
      });
      const ids = Object.keys(skipped).filter(function (sid) {
        return skipped[sid];
      });
      if (ids.length) localStorage.setItem(skipKey(cid, day), JSON.stringify(ids));
      else localStorage.removeItem(skipKey(cid, day));
    } catch (e) {
      /* skipping is a convenience */
    }
  }

  /* ── Screen state ─────────────────────────────────────────── */
  /** The open sweep; null while it is closed. */
  let _s = null as SweepState | null;

  function _students(cid: string | null): SweepStudent[] {
    return studentsOf(cid).map(st => ({ ...st, preferred: st.shortName }));
  }

  function _notes(cid: string | null): SweepNote[] {
    return readNotes(cid).notes.map(({ studentId, written }) => ({ studentId, created: written }));
  }

  const _starters = () => MObserve.quickStarters().items;

  /* Starters with the chosen type's first, otherwise in bank order. */
  function sortStarters(items: QuickStarter[], type: string | null): QuickStarter[] {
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

  function _open(cid: ClassId | null) {
    const day = localDay(new Date());
    _s = {
      cid: cid,
      day: day,
      order: readOrder(),
      skipped: readSkipped(cid || '', day),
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
    _s.ids = orderIds(_students(_s.cid), _s.order, lastObserved(_notes(_s.cid)));
  }

  function _done(): SweepIdMap {
    if (!_s) return {};
    return doneSet(_notes(_s.cid), _s.day);
  }

  function _starter(): QuickStarter | null {
    if (!_s || !_s.starterKey) return null;
    const s = _s;
    return (
      _starters().find(function (t) {
        return t.key === s.starterKey;
      }) || null
    );
  }

  /* What Save and next would write: the typed text when writing, otherwise
     the chosen starter's text. */
  function _draft(): { text: string; context: ObservationContext | null; dims: readonly TagId[] } {
    if (!_s) return { text: '', context: null, dims: [] };
    const st = _starter();
    const text = _s.writing ? _s.text : st ? st.text : '';
    return {
      text: (text || '').trim(),
      context: st ? st.context : null,
      dims: st ? st.dims : [],
    };
  }

  /* ── Rendering ────────────────────────────────────────────── */
  const TICK =
    '<svg class="m-sweep-tick" width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 7.5l3 3 6-7"/></svg>';

  function _countText(done: SweepIdMap): string {
    if (!_s) return '';
    const n = _s.ids.filter(function (id) {
      return done[id];
    }).length;
    return n + ' of ' + _s.ids.length + ' observed today';
  }

  // html-safe: ids, labels and names go through MC.esc; state and TICK are constants.
  function _gridHtml(done: SweepIdMap): string {
    if (!_s) return '';
    const s = _s;
    const students = _students(_s.cid);
    const byId: Record<string, SweepStudent> = {};
    students.forEach(function (st) {
      byId[st.id] = st;
    });
    const names = tileNames(students);
    return _s.ids
      .map(function (id) {
        const state = done[id] ? 'done' : s.skipped[id] ? 'skipped' : '';
        const label = names[id] + (state === 'done' ? ', observed today' : state === 'skipped' ? ', skipped' : '');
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
    const s = _s;
    return [
      { key: 'roster', label: 'Roster Order' },
      { key: 'longest', label: 'Longest Since Observed' },
    ]
      .map(function (o) {
        const on = s.order === o.key;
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

  // html-safe: names, starter keys and text go through MC.esc; TYPES are constants; typePill and tagChips are checked; counts are numbers.
  function _panelHtml(done: SweepIdMap): string {
    if (!_s) return '';
    const s = _s;
    if (_s.finished) {
      const allDone = _s.ids.every(function (id) {
        return done[id];
      });
      const skippedN = _s.ids.filter(function (id) {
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
    const st = _students(_s.cid).find(function (x) {
      return x.id === s.sid;
    });
    if (!st) return '';
    const chosen = _starter();
    const draft = _draft();

    const types = TYPES.map(function (t) {
      const on = s.type === t.id;
      return (
        '<button class="m-sentiment-btn m-sweep-type' +
        (on ? ' m-selected' : '') +
        '" role="radio" aria-checked="' +
        on +
        '" data-action="m-sweep-type" data-val="' +
        t.id +
        '" data-sentiment="' +
        t.id +
        '">' +
        t.name +
        '</button>'
      );
    }).join('');

    const starters = sortStarters(_starters(), _s.listType)
      .map(function (t) {
        const on = t.key === s.starterKey;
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

    const tags = chosen ? MObserve.tagChips(chosen.dims) : '';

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
  function render(cid: string, opts?: SweepRenderOpts): string {
    if (!(opts && opts.keep && _s && _s.cid === cid)) _open(classOf(cid));
    const done = _done();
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

  function _el(id: string) {
    return document.getElementById(id) as HTMLElement;
  }

  /* Redraws the count, grid and panel from the data. */
  function refresh(opts?: SweepRefreshOpts) {
    if (!_s || !_el('m-screen-obs-sweep')) return;
    const done = _done();
    const count = _el('m-sweep-count');
    if (count) count.textContent = _countText(done);
    const order = document.querySelector('#m-screen-obs-sweep .m-sweep-order');
    if (order) order.innerHTML = _orderHtml();
    const grid = _el('m-sweep-grid');
    if (grid) grid.innerHTML = _gridHtml(done);
    const panel = _el('m-sweep-panel');
    if (panel) panel.innerHTML = _panelHtml(done);
    _bindText();
    if (opts && opts.scroll) _scrollToPanel(panel);
    if (opts && opts.focusText) {
      const ta = _el('m-sweep-text');
      if (ta) ta.focus();
    }
  }

  /* Brings the panel's top (the student's name) just under the glass nav bar: the content's scroll-padding-top is
     the bar's height, and the panel's scroll-margin-top (styles.css) the 8 px under it. */
  function _scrollToPanel(panel: HTMLElement | null) {
    if (!panel || typeof panel.scrollIntoView !== 'function') return;
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  }

  function _updateSave() {
    const btn = _el('m-sweep-save') as HTMLButtonElement;
    if (btn) btn.disabled = !_draft().text;
  }

  /* Enter saves, Shift+Enter adds a line. */
  function _bindText() {
    const ta = _el('m-sweep-text') as HTMLTextAreaElement & { _sweepBound?: boolean };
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

  function _resetPanel(sid: string | null) {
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
  function pick(sid: string) {
    if (!_s || _s.ids.indexOf(sid) < 0) return;
    _resetPanel(sid);
    refresh({ scroll: true });
  }

  function setOrder(mode: string | null) {
    if (!_s || (mode !== 'roster' && mode !== 'longest')) return;
    _s.order = mode;
    writeOrder(mode);
    _reorder();
    refresh();
  }

  function setType(type: string | null) {
    if (!_s || !_s.sid) return;
    _s.type = _s.type === type ? null : (TYPES.find(({ id }) => id === type)?.id ?? null);
    _s.listType = _s.type;
    refresh();
  }

  /* A starter's own type preselects the type button. */
  function chooseStarter(key: string | null) {
    if (!_s || !_s.sid) return;
    if (_s.starterKey === key) {
      _s.starterKey = null;
    } else {
      _s.starterKey = key;
      const st = _starter();
      if (st && st.sentiment) _s.type = st.sentiment;
      if (_s.writing && st && !_s.text.trim()) _s.text = st.text;
    }
    refresh();
  }

  function writeInstead() {
    if (!_s || !_s.sid) return;
    const st = _starter();
    _s.writing = true;
    _s.text = st ? st.text : '';
    refresh({ focusText: true });
  }

  function _advance(fromSid: string) {
    if (!_s) return;
    const next = nextStudent(_s.ids, _done(), _s.skipped, fromSid);
    _resetPanel(next);
    refresh({ scroll: true });
  }

  /* Saves through the door, offers Undo for that one observation, marks
     the tile done and opens the next student left. */
  function saveAndNext() {
    if (!_s || !_s.sid || !_s.cid) return;
    const draft = _draft();
    if (!draft.text) return;
    const cid = _s.cid;
    const sid = _s.sid;
    // Sweep has never counted a starter as used, so it names none.
    const { added, id } = addOne(cid, toStudentId(sid), {
      text: draft.text,
      type: _s.type,
      context: draft.context,
      tagIds: draft.dims,
      starterId: null,
    });
    if (added !== 'added') return MC.showToast(notSaved(added));
    MC.haptic();
    if (_s.skipped[sid]) {
      delete _s.skipped[sid];
      writeSkipped(cid, _s.day, _s.skipped);
    }
    const st = _students(cid).find(function (x) {
      return x.id === sid;
    });
    MC.showToast('Saved for ' + (st ? firstName(st) : 'student'), {
      duration: UNDO_MS,
      onUndo: id ? () => undo(cid, sid, id) : null,
    });
    _advance(sid);
  }

  /* Removes exactly the observation Save and next wrote, through the
     phone's delete path, with no confirm. */
  function undo(cid: string, sid: string, obId: string) {
    MObserve.deleteObservation(cid, sid, obId);
    if (_s && _s.cid === cid) {
      if (_s.finished) _resetPanel(sid);
      refresh();
    }
  }

  function skip() {
    if (!_s || !_s.sid || !_s.cid) return;
    const sid = _s.sid;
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

  function handleAction(action: string, target: Element) {
    const val = target && target.getAttribute ? target.getAttribute('data-val') : null;
    if (action === 'm-sweep-pick') pick(target.getAttribute('data-sid') as string);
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
    const cid = _s ? _s.cid : null;
    _s = null as SweepState | null;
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
