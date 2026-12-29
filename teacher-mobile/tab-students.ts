// @ts-check
/* tab-students.js — the Students tab: the card stack, the All Students sheet and the profile */

import { readClassObservations } from '../data-api/classObservations.ts';
import { type ClassId, type StudentId, toClassId } from '../data-api/ids.ts';
import { readStudents, readStudentsAsAdded, type Student } from '../data-api/students.ts';
import { MCardStack } from './card-stack.ts';
import { MStudentCard } from './student-card.ts';

export const MStudents = (function () {
  'use strict';

  var MC = window.MComponents;
  var ListUI = window.MStudentsList;
  var DetailUI = window.MStudentDetail;
  var _sortMode = 'alpha'; // 'alpha' | 'proficiency' | 'missing' | 'lastObserved'
  var _activeCid: string | null = null;

  /* ── Shared helpers ──────────────────────────────────────────── */
  function _renderBadges(st: Student) {
    var badges = '';
    st.designations.forEach(function (des) {
      if (des.needsIep) badges += '<span class="m-badge m-badge-iep">IEP</span>';
      if (des.isModified) badges += '<span class="m-badge m-badge-mod">MOD</span>';
      if (des.code === 'ELL') badges += '<span class="m-badge m-badge-ell">ELL</span>';
    });
    return badges;
  }

  // The class as it is sorted: by last name, or those who tie as they were added.
  function _inOrder(cid: string): readonly Student[] {
    var classId = toClassId(cid);
    if (_sortMode === 'alpha') return readStudents(classId, 'lastName');
    if (_sortMode === 'lastObserved') return _byLastObserved(classId);
    return readStudentsAsAdded(classId, _sortMode === 'missing' ? 'missing' : 'proficiency');
  }

  function _byLastObserved(classId: ClassId) {
    var last = new Map<StudentId, string>();
    readClassObservations(classId).forEach(function (note) {
      if (note.written > (last.get(note.studentId) || '')) last.set(note.studentId, note.written);
    });
    return readStudentsAsAdded(classId, 'added')
      .slice()
      .sort(function (a, b) {
        return (last.get(b.id) || '').localeCompare(last.get(a.id) || '');
      });
  }

  /* ── Student List Screen ────────────────────────────────────── */
  function renderList(cid: string) {
    _activeCid = cid;
    return ListUI.renderList(cid);
  }

  /* ── Init card stack after DOM render ─────────────────────── */
  var _stackInstance: { goTo: Function; destroy: Function; refresh: Function; getCurrentIndex: Function } | null = null;

  function initCardStack(cid: string) {
    destroyCardStack();

    var container = document.getElementById('m-student-card-stack');
    if (!container) return;

    var students = _inOrder(cid);
    if (!students.length) return;

    _stackInstance = MCardStack.create(container, students.slice(), {
      counter: false, // no "6 of 30": Colin, Nov 25, "It's unnecessary"
      renderCard: function (st: Student) {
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
  var _moreObserver: MutationObserver | null = null;
  var _moreScrollOn = false;
  function _markMoreBelow(box: Element) {
    var more = box.scrollHeight - box.scrollTop - box.clientHeight > 4;
    box.classList.toggle('m-more-below', more);
    // The cue is drawn by the box around the list, which doesn't scroll (students.css).
    if (box.parentElement) box.parentElement.classList.toggle('m-more-below', more);
  }
  function _watchMoreBelow(container: Element) {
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
          var box = e.target as Element | null;
          if (box && box.classList && box.classList.contains('m-sc-scroll')) _markMoreBelow(box);
        },
        true,
      );
    }
  }

  /* ── All Students sheet: the list, with search ─────────────── */
  function renderAllStudents(cid: string) {
    return ListUI.renderAllStudentsSheet({ cid: cid, students: _inOrder(cid), renderBadges: _renderBadges });
  }

  function showAllStudents() {
    MC.presentSheet(renderAllStudents(_activeCid as string));
  }

  // Tapping a name in the sheet brings that student's card to the front.
  function jumpToStudent(sid: string) {
    MC.dismissSheet();
    if (!_stackInstance) return;
    var students = _inOrder(_activeCid as string);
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

  function goToCard(idx: number) {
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

  function setSortMode(mode: string) {
    _sortMode = mode;
    MC.dismissSheet();
    initCardStack(_activeCid as string);
  }

  function showSortSheet() {
    var labels: Record<string, string> = {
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
  function renderDetail(cid: string, sid: string) {
    return DetailUI.renderDetail({
      cid: cid,
      sid: sid,
      renderBadges: _renderBadges,
    });
  }

  /* ── Handle search filtering ────────────────────────────────── */
  function filterList(query: string) {
    var q = (query || '').toLowerCase().trim();
    var matches = 0;
    (document.querySelectorAll('#m-student-list .m-cell') as NodeListOf<HTMLElement>).forEach(function (cell) {
      // The shown name, then every name the student goes by (data-search).
      var name = (cell.querySelector('.m-cell-title') || {}).textContent || '';
      var names = (name + ' ' + (cell.getAttribute('data-search') || '')).toLowerCase();
      var match = names.indexOf(q) >= 0;
      if (match) matches++;
      cell.style.display = match ? '' : 'none';
    });
    _showNoMatch(q && !matches ? (query || '').trim() : '');
  }

  // "No students match “zz”." under the list when a search finds no one.
  function _showNoMatch(query: string) {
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
      (list.parentNode as Node).insertBefore(el, list.nextSibling);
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
