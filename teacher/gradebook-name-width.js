// @ts-check
/* The Gradebook's names column: as wide as the class's longest name needs
   (from its usual 200px, 240px in a wide Competencies view, up to 320px or a
   third of the grid), or the width the teacher dragged its edge to, kept on
   the teacher's preferences. A double-click on the edge goes back to the
   fitted width. Arrow keys move the edge too. Called after each draw of the
   grid (page-gradebook.js). */
export const GradebookNameWidth = (function () {
  'use strict';

  var G = /** @type {any} */ (window);
  var PREF = 'gb_nameWidth';
  var MIN = 140;
  var MAX = 480;

  function _saved() {
    return parseInt(G.getViewPref(PREF) || '0', 10) || 0;
  }

  // The column's width before fitting: what gradebook.css gives it.
  /** @param {HTMLElement} grid */
  function _base(grid) {
    return grid.classList.contains('gb-grid-comp') && window.innerWidth >= 1200 ? 240 : 200;
  }

  /* Just wide enough for every name whole beside its grade. A row's name is
     cut by its own box, so what it needs is the row's width less the room
     the name has, plus the name's own width. */
  /** @param {HTMLElement} grid */
  function _fitted(grid) {
    var base = _base(grid);
    var need = base;
    /** @type {NodeListOf<HTMLElement>} */ (grid.querySelectorAll('#gb-rowheads .gb-grid-rowhead')).forEach(
      function (row) {
        var name = /** @type {HTMLElement | null} */ (row.querySelector('.gb-grid-rowhead-name'));
        // (No layout, as in a unit test: nothing to measure.)
        if (!name || !row.offsetWidth || name.scrollWidth <= name.clientWidth) return;
        // + 2: the column's right border, outside the row.
        need = Math.max(need, Math.ceil(row.offsetWidth + 2 - name.clientWidth + name.scrollWidth + 1));
      },
    );
    return Math.max(base, Math.min(need, 320, Math.round(grid.clientWidth / 3) || base));
  }

  /** @param {HTMLElement} grid @param {number} w @param {HTMLElement} handle */
  function _apply(grid, w, handle) {
    grid.style.setProperty('--gb-name-w', w + 'px');
    handle.setAttribute('aria-valuenow', String(w));
  }

  /** @param {number} w */
  function _clamp(w) {
    return Math.max(MIN, Math.min(MAX, Math.round(w)));
  }

  /** @param {number} w */
  function _save(w) {
    G.saveViewPref(PREF, w);
  }

  /** @param {HTMLElement} grid @param {HTMLElement} handle @param {PointerEvent} e */
  function _drag(grid, handle, e) {
    e.preventDefault();
    var startX = e.clientX;
    var startW = /** @type {HTMLElement} */ (grid.querySelector('#gb-rowheads')).getBoundingClientRect().width;
    var w = startW;
    handle.setPointerCapture(e.pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    /** @param {PointerEvent} ev */
    function move(ev) {
      w = _clamp(startW + ev.clientX - startX);
      _apply(grid, w, handle);
    }
    function up() {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (w !== startW) _save(w);
    }
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }

  /** @param {HTMLElement} grid @param {HTMLElement} handle @param {KeyboardEvent} e */
  function _keys(grid, handle, e) {
    var step = e.key === 'ArrowRight' ? 8 : e.key === 'ArrowLeft' ? -8 : 0;
    if (!step) return;
    // Not the grid's own arrow keys, which move to a score cell.
    e.preventDefault();
    e.stopPropagation();
    var w = _clamp(parseInt(handle.getAttribute('aria-valuenow') || '0', 10) + step);
    _apply(grid, w, handle);
    _save(w);
  }

  function afterDraw() {
    var grid = /** @type {HTMLElement | null} */ (document.querySelector('#main .gb-grid'));
    if (!grid || !grid.querySelector('#gb-rowheads')) return;
    var g = grid;
    var handle = document.createElement('div');
    handle.className = 'gb-name-resize-handle';
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', 'Names Column Width');
    handle.setAttribute('aria-valuemin', String(MIN));
    handle.setAttribute('aria-valuemax', String(MAX));
    handle.tabIndex = 0;
    handle.title = 'Drag to widen the names. Double-click to fit them.';
    grid.appendChild(handle);
    _apply(grid, _saved() ? _clamp(_saved()) : _fitted(grid), handle);
    // A web font that arrives after the draw makes names wider or narrower.
    if (!_saved() && document.fonts && document.fonts.status !== 'loaded')
      document.fonts.ready.then(function () {
        if (!g.isConnected || _saved()) return;
        g.style.removeProperty('--gb-name-w');
        _apply(g, _fitted(g), handle);
      });
    handle.addEventListener('pointerdown', function (e) {
      _drag(g, handle, e);
    });
    handle.addEventListener('dblclick', function () {
      G.saveViewPref(PREF, null);
      g.style.removeProperty('--gb-name-w');
      _apply(g, _fitted(g), handle);
    });
    handle.addEventListener('keydown', function (e) {
      _keys(g, handle, e);
    });
  }

  return { afterDraw: afterDraw };
})();

window.GradebookNameWidth = GradebookNameWidth; // bridge until the classic files that read it import it
