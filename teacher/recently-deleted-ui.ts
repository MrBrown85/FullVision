// @ts-check
/* Recently Deleted on the desktop (docs/plans/recently-deleted-plan.md, section 7; the mock-up Colin approved Dec 16):
   the Delete question both pages ask, its Undo toast and Ctrl/Cmd+Z, and the list the Assignments page's ⋯ menu opens,
   with Restore and Delete Forever. The data is shared/data-recently-deleted.js's. Text goes into HTML through esc. */

import { html, setHtml } from '../shared/html.ts';

const UNDO_MS = 10000;
const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** The newest delete on the Assignments page, for Ctrl/Cmd+Z there until the teacher leaves it.
 **/
let _last: { cid: string; aid: string; after: () => void } | null = null;
let _keys = false;

function _titleOf(cid: string, aid: string) {
  const a = ((getAssessments(cid) || []) as FvAssessment[]).find(function (x) {
    return x.id === aid;
  });
  return a ? a.title || 'this assessment' : '';
}

/* Ctrl/Cmd+Z on the Assignments page puts back its newest delete. In a text field it stays the field's own. */
function _listenKeys() {
  if (_keys) return;
  _keys = true;
  document.addEventListener('keydown', function (e) {
    if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key !== 'z' || !_last) return;
    const t = (e.target instanceof HTMLElement ? e.target : null) as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!document.querySelector('.atb-more-wrap')) {
      _last = null; // the page was left
      return;
    }
    e.preventDefault();
    const last = _last;
    if (typeof dismissUndoToast === 'function') dismissUndoToast();
    RecentlyDeletedUi.undo(last.cid, last.aid, last.after);
  });
}

export const RecentlyDeletedUi = {
  /** Asks, then deletes into Recently Deleted. `after` redraws the page; `keys` gives the delete Ctrl/Cmd+Z here.
   * */
  ask(cid: string, aid: string, after: () => void, opts: { keys?: boolean; done?: () => void }) {
    const title = _titleOf(cid, aid);
    if (!title) return;
    const a = (getAssessments(cid) as FvAssessment[]).find(function (x) {
      return x.id === aid;
    });
    const copy = window.AssessmentCopy && a ? AssessmentCopy.deleteNote(cid, a) : '';
    showConfirm(
      'Delete “' + title + '”?',
      'It moves to Recently Deleted with its scores and the work students sent. You can restore it there for 30 days.' +
        copy,
      'Delete',
      'danger',
      function () {
        if (!RecentlyDeleted.remove(cid, aid)) return;
        if (typeof clearProfCache === 'function') clearProfCache();
        after();
        if (opts && opts.done) opts.done();
        if (opts && opts.keys) {
          _last = { cid: cid, aid: aid, after: after };
          _listenKeys();
        }
        showUndoToast(
          'Deleted “' + title + '”',
          function () {
            RecentlyDeletedUi.undo(cid, aid, after);
          },
          null,
          UNDO_MS,
        );
      },
    );
  },

  /** Puts a piece this page deleted back. False when it can no longer (restored or gone meanwhile).
   **/
  undo(cid: string, aid: string, after: () => void) {
    if (_last && _last.aid === aid) _last = null;
    if (!RecentlyDeleted.canUndo(cid, aid)) return false;
    RecentlyDeleted.restore(cid, aid);
    if (typeof clearProfCache === 'function') clearProfCache();
    after();
    return true;
  },

  /** The ⋯ menu's Recently Deleted: the class's list, newest first. `after` redraws the page when a piece comes back.
   **/
  open(cid: string, after: () => void) {
    const focusBack = FocusBack.from(document.activeElement);
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay rd-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'rd-title');
    setHtml(
      overlay,
      html`<div class="rd-card">
        <div class="rd-head">
          <h2 class="rd-title" id="rd-title">Recently Deleted</h2>
          <button type="button" class="rd-done" data-rd="done">Done</button>
        </div>
        <div class="rd-body" aria-live="polite"><p class="rd-note">Loading…</p></div>
      </div>`,
    );
    document.body.appendChild(overlay);
    const list = { cid: cid, after: after, overlay: overlay, rows: [] as RdRow[] };
    const onKey = function (e: KeyboardEvent) {
      if (e.key !== 'Escape' || document.getElementById('confirm-title')) return;
      e.stopPropagation();
      close();
    };
    const close = function () {
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      after(); // the ⋯ menu's item goes once nothing is left
      focusBack();
    };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', function (e) {
      _onListClick(list, e, close);
    });
    (overlay.querySelector('[data-rd="done"]') as HTMLElement).focus();
    RecentlyDeleted.list(cid).then(function (res) {
      if (!overlay.isConnected) return;
      list.rows = res.rows;
      _draw(list, res.offline ? 'Recently Deleted needs a connection.' : '');
    });
  },
};

export type RdList = { cid: string; after: () => void; overlay: HTMLElement; rows: RdRow[] };

function _draw(list: RdList, note?: string) {
  const body = list.overlay.querySelector('.rd-body') as HTMLElement;
  setHtml(
    body,
    note || !list.rows.length
      ? html`<p class="rd-note">
          ${note || 'Nothing is here. A deleted assessment stays here for 30 days, then it is deleted for good.'}
        </p>`
      : html`<ul class="rd-list">
          ${list.rows.map(_rowView)}
        </ul>`,
  );
}

function _rowView(r: RdRow) {
  return html`<li class="rd-row" data-rd-id="${r.id}">
    <div class="rd-what">
      <div class="rd-name">${r.title}</div>
      <div class="rd-when">Deleted ${DATE.format(new Date(r.deletedAt))} · ${RecentlyDeleted.daysLeft(r.goneAfter)}</div>
    </div>
    <button type="button" class="rd-forever" data-rd="forever">Delete Forever</button>
    <button type="button" class="rd-restore" data-rd="restore">Restore</button>
  </li>`;
}

/* Restore sends at once and the page redraws when the class has it back; Delete Forever asks first. */
function _onListClick(list: RdList, e: MouseEvent, close: () => void) {
  if (e.target === list.overlay) return close();
  const btn = (e.target instanceof Element ? e.target.closest('[data-rd]') : null) as HTMLElement | null;
  if (!btn) return;
  if (btn.dataset.rd === 'done') return close();
  const li = btn.closest('.rd-row') as HTMLElement | null;
  const row = list.rows.find(function (r) {
    return !!li && r.id === li.dataset.rdId;
  });
  if (!row) return;
  const drop = function () {
    list.rows = list.rows.filter(function (r) {
      return r !== row;
    });
    _draw(list);
  };
  const redraw = function () {
    if (typeof clearProfCache === 'function') clearProfCache();
    list.after();
  };
  if (btn.dataset.rd === 'restore') {
    drop();
    RecentlyDeleted.restore(list.cid, row.id).then(redraw);
    return redraw();
  }
  showConfirm(
    'Delete “' + row.title + '” Forever?',
    "Its scores, comments and the work students sent can't come back.",
    'Delete Forever',
    'danger',
    function () {
      drop();
      RecentlyDeleted.forever(list.cid, row);
    },
  );
}

export type RdRow = { id: string; title: string; deletedAt: string; goneAfter: string };

// The bridge: the classic files read it as a global.
Object.assign(window, { RecentlyDeletedUi });
