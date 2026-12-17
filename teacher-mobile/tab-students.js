// @ts-check
/* tab-students.js — the Students tab: the card stack, the All Students sheet and the profile */

import { MCardStack } from './card-stack.js';
import { MStudentCard } from './student-card.js';

export const MStudents = (function () {
  'use strict';

  var MC = window.MComponents;
  var ListUI = window.MStudentsList;
  var DetailUI = window.MStudentDetail;
  var _sortMode = 'alpha'; // 'alpha' | 'proficiency' | 'missing' | 'lastObserved'
  var /** @type {string | null} */ _activeCid = null;

  /* ── Shared helpers ──────────────────────────────────────────── */
  /** @param {{ designations?: string[] }} st */
  function _renderBadges(st) {
    var badges = '';
    if (st.designations && st.designations.length) {
      st.designations.forEach(function (/** @type {string} */ code) {
        var des = BC_DESIGNATIONS[code];
        if (des && des.iep) badges += '<span class="m-badge m-badge-iep">IEP</span>';
        if (des && des.modified) badges += '<span class="m-badge m-badge-mod">MOD</span>';
        if (code === 'ELL') badges += '<span class="m-badge m-badge-ell">ELL</span>';
      });
    }
    return badges;
  }

  /* ── Student List Screen ────────────────────────────────────── */
  /** @param {string} cid */
  function renderList(cid) {
    _activeCid = cid;
    return ListUI.renderList({
      cid: cid,
      sortMode: _sortMode,
      renderBadges: _renderBadges,
    });
  }

  /* ── Init card stack after DOM render ─────────────────────── */
  /** @type {{ goTo: Function, destroy: Function, refresh: Function, getCurrentIndex: Function } | null} */ var _stackInstance =
    null;

  /** @param {string} cid */
  function initCardStack(cid) {
    destroyCardStack();

    var container = document.getElementById('m-student-card-stack');
    if (!container) return;

    var students = getStudents(cid);
    students = sortStudents(students, _sortMode, cid);
    if (!students.length) return;

    _stackInstance = MCardStack.create(container, students, {
      counter: false, // no "6 of 30": Colin, Nov 25, "It's unnecessary"
      renderCard: function (/** @type {{ id: string }} */ st) {
        return MStudentCard.render(st, cid);
      },
      onTap: function () {
        /* taps handled by data-action delegation */
      },
      onSwipe: function () {
        /* no-op, browsing only */
      },
    });
    _watchMoreBelow(container);
  }

  /* A card whose list runs past its bottom says so: "More Below" over a
     fade, until it is scrolled to the end. Checked when cards are drawn
     and as a card's list scrolls. */
  /** @type {MutationObserver | null} */ var _moreObserver = null;
  var _moreScrollOn = false;
  /** @param {Element} box */
  function _markMoreBelow(box) {
    var more = box.scrollHeight - box.scrollTop - box.clientHeight > 4;
    box.classList.toggle('m-more-below', more);
    // The cue is drawn by the box around the list, which doesn't scroll (students.css).
    if (box.parentElement) box.parentElement.classList.toggle('m-more-below', more);
  }
  /** @param {Element} container */
  function _watchMoreBelow(container) {
    var check = function () {
      container.querySelectorAll('.m-sc-scroll').forEach(_markMoreBelow);
    };
    requestAnimationFrame(check);
    if (_moreObserver) _moreObserver.disconnect();
    if (typeof MutationObserver === 'function') {
      _moreObserver = new MutationObserver(function () {
        requestAnimationFrame(check);
      });
      _moreObserver.observe(container, { childList: true, subtree: true });
    }
    if (!_moreScrollOn) {
      _moreScrollOn = true;
      document.addEventListener(
        'scroll',
        function (e) {
          var box = /** @type {Element | null} */ (e.target);
          if (box && box.classList && box.classList.contains('m-sc-scroll')) _markMoreBelow(box);
        },
        true,
      );
    }
  }

  /* ── All Students sheet: the list, with search ─────────────── */
  /** @param {string} cid */
  function renderAllStudents(cid) {
    return ListUI.renderAllStudentsSheet({ cid: cid, sortMode: _sortMode, renderBadges: _renderBadges });
  }

  function showAllStudents() {
    MC.presentSheet(renderAllStudents(/** @type {string} */ (_activeCid)));
  }

  // Tapping a name in the sheet brings that student's card to the front.
  /** @param {string} sid */
  function jumpToStudent(sid) {
    MC.dismissSheet();
    if (!_stackInstance) return;
    var students = sortStudents(
      getStudents(/** @type {string} */ (_activeCid)),
      _sortMode,
      /** @type {string} */ (_activeCid),
    );
    for (var i = 0; i < students.length; i++) {
      if (students[i].id === sid) {
        _stackInstance.goTo(i);
        return;
      }
    }
  }

  function getCardIndex() {
    return _stackInstance ? _stackInstance.getCurrentIndex() : 0;
  }

  /** @param {number} idx */
  function goToCard(idx) {
    if (_stackInstance) _stackInstance.goTo(idx);
  }

  // The cards drawn again where they are, after a Return on one (S1-F3).
  function refreshCards() {
    if (_stackInstance) _stackInstance.goTo(_stackInstance.getCurrentIndex());
  }

  function destroyCardStack() {
    if (_stackInstance) {
      _stackInstance.destroy();
      _stackInstance = null;
    }
  }

  /** @param {string} mode */
  function setSortMode(mode) {
    _sortMode = mode;
    MC.dismissSheet();
    initCardStack(/** @type {string} */ (_activeCid));
  }

  function showSortSheet() {
    var /** @type {Record<string, string>} */ labels = {
        alpha: 'Name',
        proficiency: 'Proficiency',
        missing: 'Missing Work',
        lastObserved: 'Last Observed',
      };
    var opts = ['alpha', 'proficiency', 'missing', 'lastObserved']
      .map(function (m) {
        var check = _sortMode === m ? ' <span style="color:var(--link)">✓</span>' : '';
        return (
          '<button class="m-sheet-row-btn" data-action="m-set-sort" data-mode="' +
          m +
          '">' +
          labels[m] +
          check +
          '</button>'
        );
      })
      .join('');
    MC.presentSheet(
      '<div style="padding:8px 0 16px">' +
        '<div style="font-size:17px;font-weight:600;text-align:center;margin-bottom:16px">Sort Students</div>' +
        opts +
        '</div>',
    );
  }

  /* ── Student Detail Screen ──────────────────────────────────── */
  // html-safe: MStudentDetail.renderDetail escapes every name and text and passes colours through cssColor.
  /** @param {string} cid @param {string} sid */
  function renderDetail(cid, sid) {
    return DetailUI.renderDetail({
      cid: cid,
      sid: sid,
      renderBadges: _renderBadges,
    });
  }

  /* ── Handle search filtering ────────────────────────────────── */
  /** @param {string} query */
  function filterList(query) {
    var q = (query || '').toLowerCase().trim();
    var matches = 0;
    /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('#m-student-list .m-cell')).forEach(
      function (cell) {
        // The shown name, then every name the student goes by (data-search).
        var name = (cell.querySelector('.m-cell-title') || {}).textContent || '';
        var names = (name + ' ' + (cell.getAttribute('data-search') || '')).toLowerCase();
        var match = names.indexOf(q) >= 0;
        if (match) matches++;
        cell.style.display = match ? '' : 'none';
      },
    );
    _showNoMatch(q && !matches ? (query || '').trim() : '');
  }

  // "No students match “zz”." under the list when a search finds no one.
  /** @param {string} query */
  function _showNoMatch(query) {
    var list = document.getElementById('m-student-list');
    if (!list) return;
    var el = document.getElementById('m-student-search-empty');
    if (!query) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'm-student-search-empty';
      el.className = 'm-search-empty';
      el.setAttribute('role', 'status');
      /** @type {Node} */ (list.parentNode).insertBefore(el, list.nextSibling);
    }
    el.textContent = 'No students match \u201c' + query + '\u201d.';
  }
  return {
    renderList: renderList,
    renderDetail: renderDetail,
    filterList: filterList,
    initCardStack: initCardStack,
    destroyCardStack: destroyCardStack,
    getCardIndex: getCardIndex,
    goToCard: goToCard,
    refreshCards: refreshCards,
    renderAllStudents: renderAllStudents,
    showAllStudents: showAllStudents,
    jumpToStudent: jumpToStudent,
    setSortMode: setSortMode,
    showSortSheet: showSortSheet,
  };
})();

window.MStudents = MStudents; // bridge until the classic files that read it import it
