// @ts-check
/* tab-grade.js — the phone's Grade tab: the list of assessments and the speed grader */

import { Grader } from '../shared/grader.ts';
import { MCritOwn } from './crit-own.ts';
import { MGradeLook } from './grade-look.ts';
import { MGroupMoves } from './grade-group-moves.ts';
import { MGroupRows } from './grade-group-rows.ts';

import { _assessmentById, _holdsGrades, Grading } from './grade-shared.ts';

import type { GradeSwiperStudent } from './grade-shared.ts';

import {
  _toReturnHtml,
  _toReturnRows,
  _toReturnSegHtml,
  _toReturnSegLabel,
  askReturnAll,
  refreshToReturn,
  returnFromCard,
  studentDrafts,
} from './grade-list-return.ts';

import {
  _FILTER_DEFAULTS,
  _activeFilterCount,
  _cloneFilters,
  _filterCtx,
  _gradedCountFor,
  _loadFilters,
  _matchesAllFilters,
  _saveFilters,
  _setHidden,
  _termValue,
  _terms,
  _updateFilterBadge,
  ListState,
} from './grade-list-filters.ts';

import { openRowMenu } from './grade-list-menu.ts';

import { filterAssessments, renderPicker } from './grade-list.ts';

import {
  clearFilterSheet,
  doneFilterSheet,
  onFilterSegChange,
  onFilterTogglePill,
  openFilterSheet,
} from './grade-list-sheet.ts';

import {
  _critState,
  _currentEntry,
  _findCriterion,
  _isAdvanced,
  _isSix,
  _ownRubric,
  _rubricRowState,
  _rubricViewOn,
  _sixNow,
  _sixOf,
  _tagInfo,
  _tagState,
} from './grade-rubric.ts';

import {
  _checklistHtml,
  _criterionGroupHtml,
  _fineTuneHtml,
  _levelName,
  _notScoredHtml,
} from './grade-card-criteria.ts';

import { _fitCritComment, _fitCritComments } from './grade-card.ts';

import { _cardReturnIds, _drawnUnits, _lastCard, _swiperUnits, studentCardIndex } from './grade-units.ts';

import { _noteReturnBar, _returnBarParts, _syncReturnBar } from './grade-return-bar.ts';

import { _noteScroll, _redrawSwiper, jumpToFirstDraft, jumpToStudent, renderSwiper } from './grade-screen.ts';

import { _refreshCard, _updateGraded, setGradeView } from './grade-card-paint.ts';

import {
  _closeEmptyCritComment,
  _saveCritComment,
  _saveOverallComment,
  _saveTyped,
  _updatePointsPct,
  adjustPointsScore,
  commitPointsInput,
  openCritComment,
  useSuggestion,
} from './grade-card-typed.ts';

import {
  setCompletion,
  setCriterionMod,
  setCriterionScore,
  setScore,
  setScoreMod,
  setStatus,
  tickCheck,
  toggleChecklist,
  undoLastScore,
} from './grade-card-writes.ts';

export const MGrade = (function () {
  'use strict';

  var MC = window.MComponents;

  /* ══ The list ════════════════════════════════════════════════ */
  var List = (function () {
    return {
      renderPicker: renderPicker,
      filterAssessments: filterAssessments,
      openFilterSheet: openFilterSheet,
      onFilterTogglePill: onFilterTogglePill,
      onFilterSegChange: onFilterSegChange,
      clearFilterSheet: clearFilterSheet,
      refreshToReturn: refreshToReturn,
      askReturnAll: askReturnAll,
      studentDrafts: studentDrafts,
      returnFromCard: returnFromCard,
      openRowMenu: openRowMenu,
      doneFilterSheet: doneFilterSheet,
      segment: function () {
        return ListState._segmentMode;
      },
    };
  })();

  /* ══ The grader ══════════════════════════════════════════════ */
  var Speed = (function () {
    /* ── The grading screen's bottom bar ────────────────────────────
       Under the cards, above the tab bar, for the card on screen: For
       Revision beside Return and Next (Return and Finish on the last card)
       while its grade waits; "Returned Nov 3" once it is given; the button
       greyed out with nothing in. In a class that returns as soon as it
       saves (or has no student page) there is nothing to return, so the
       button is Next Student. It is the desktop grader's row
       (_graderReturnHtml, teacher/page-assignments.js) and follows its
       rules: a change to a returned grade adds what the student still sees;
       a status alone is not a grade, so a piece with a status and nothing
       in shows no Return; a DIBELS benchmark is not returned; a group's
       card returns every member still graded with the group. It is drawn
       again only when it changes. */

    // Set while the next card slides in after Return and Next.

    var RETURN_SLIDE_MS = 500;

    // The grading screen still shows `sid`'s card on `aid` in `cid`.
    function _stillOn(cid: string, aid: string, sid: string) {
      if (Grading._swiperCid !== cid || Grading._swiperAid !== aid || !document.getElementById('m-screen-grade-swiper'))
        return false;
      var a = _assessmentById(cid, aid);
      var unit = a ? _swiperUnits(cid, a)[Grading._currentIdx] : null;
      return !!unit && unit.st.id === sid;
    }

    function _revisionKey(prefix: string) {
      return window.crypto && crypto.randomUUID
        ? crypto.randomUUID()
        : prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
    }

    function openRevisionSheet(cid: string, aid: string, sid: string) {
      var a = _assessmentById(cid, aid);
      var st = (getStudents(cid) || []).find(function (x: FvStudent) {
        return x.id === sid;
      });
      if (!a || !st || Grading._revisionBusy || !_stillOn(cid, aid, sid)) return;
      _saveTyped(cid, sid);
      MC.presentSheet(MRevisionSheet.html(cid, a, st));
      MRevisionSheet.wire();
      var fix = document.getElementById('m-revision-fix');
      if (fix) fix.focus();
    }

    function sendRevision(cid: string, aid: string, sid: string, btn: HTMLButtonElement | HTMLInputElement) {
      var sheet = (btn && btn.closest('.m-revision-sheet')) as HTMLElement & { _fvBusy?: boolean };
      if (!sheet || sheet._fvBusy) return;
      var say = function (text: string) {
        (sheet.querySelector('.m-revision-msg') as HTMLElement).textContent = text;
      };
      var fix = sheet.querySelector('.m-revision-fix') as HTMLTextAreaElement; // may be empty: the feedback can be in the work itself
      var crit = sheet.querySelector('.m-revision-crit') as HTMLSelectElement | null;
      var request = {
        what_to_fix: fix.value.slice(0, 2000),
        revise_by: (sheet.querySelector('.m-revision-by') as HTMLInputElement).value || null,
        criterion_ids: crit && crit.value ? [crit.value] : [],
      };
      sheet._fvBusy = true;
      btn.disabled = true;
      btn.textContent = 'Returning…';
      Grader.returnForRevision(cid, sid, aid, request, _revisionKey('rv')).then(function (
        res: PhoneRevisionReply | null | undefined,
      ) {
        sheet._fvBusy = false;
        // The sheet went, or the screen moved on: nothing more happens here.
        if (!sheet.isConnected || !_stillOn(cid, aid, sid)) return;
        var result = res && res.result;
        if (result === 'made' || result === 'already_open') {
          MC.dismissSheet();
          MC.haptic();
          Grading._revisionMsg = null;
          _redrawSwiper(cid, aid);
          return;
        }
        btn.disabled = false;
        btn.textContent = 'Return for Revision';
        say(
          result === 'invalid'
            ? 'Check What to Fix and the date, then try again.'
            : 'This couldn’t be returned for revision. Try again.',
        );
      });
    }

    function takeBackRevision(cid: string, aid: string, sid: string, requestId: string) {
      if (Grading._revisionBusy || !_stillOn(cid, aid, sid)) return;
      var r = getRevisionRequest(cid, sid, aid);
      if (!r || r.id !== requestId) return;
      Grading._revisionBusy = true;
      Grading._revisionMsg = null;
      _syncReturnBar();
      Grader.cancelRevision(cid, sid, aid, r.id, _revisionKey('rc')).then(function (
        res: PhoneRevisionReply | null | undefined,
      ) {
        Grading._revisionBusy = false;
        var ok = res && (res.result === 'cancelled' || res.result === 'not_open');
        if (!_stillOn(cid, aid, sid)) return;
        Grading._revisionMsg = ok ? null : 'This couldn’t be taken back. Try again.';
        _redrawSwiper(cid, aid);
      });
    }

    /* Return and Next: the grade on screen is returned (a group's, to every
       member still graded with it, held seven seconds for Undo,
       grade-look.js) and the next card comes up. One tap: the card names who
       it is and shows the grade. On the last card, Return and Finish, and
       All Caught Up. */
    function returnAndNext() {
      var cid = Grading._swiperCid as string;
      if (!cid || !_holdsGrades(cid)) return;
      // A second tap while the next card slides in returns nothing: a grade
      // is returned only once its card is on screen.
      if (Grading._returnSliding) return;
      var a = _assessmentById(cid, Grading._swiperAid);
      if (!a) return;
      var units = _swiperUnits(cid, a);
      var unit = units[Grading._currentIdx];
      if (!unit) return;
      _saveTyped(cid, unit.st.id);
      var ids = _cardReturnIds(unit);
      if (!GraderWork.draftsIn(cid, a.id, ids).length) return _syncReturnBar();
      MGradeLook.hold(cid, a.id, unit, function (late: boolean) {
        Grader.returnGrades(cid, a.id, ids);
        if (late) _syncReturnBar();
      });
      MC.haptic();
      _moveOn(cid, a, units);
    }

    /* Next Student: in a class that returns as it saves there is nothing to
       return, so the button only moves on. */
    function nextStudent() {
      var cid = Grading._swiperCid as string;
      if (Grading._returnSliding) return;
      var a = _assessmentById(cid, Grading._swiperAid);
      var units = a ? _swiperUnits(cid, a) : [];
      if (!units[Grading._currentIdx]) return;
      _saveTyped(cid, units[Grading._currentIdx].st.id);
      _moveOn(cid, a, units);
    }

    // On to the next card, or the student's next piece; after the last, All Caught Up.
    function _moveOn(cid: string, a: FvAssessment, units: PhoneGradeUnit[]) {
      if (Grading._student) {
        var at = Grading._student.aids.indexOf(a.id);
        if (at >= 0 && at < Grading._student.aids.length - 1)
          return showStudentPiece(cid, Grading._student.aids[at + 1]);
        return _showCaughtUp(cid, a);
      }
      if (Grading._currentIdx >= units.length - 1) return _showCaughtUp(cid, a);
      jumpToStudent(Grading._currentIdx + 1);
      Grading._returnSliding = setTimeout(function () {
        Grading._returnSliding = null;
        _syncReturnBar();
      }, RETURN_SLIDE_MS);
    }

    /* All Caught Up: the last card is done. What was returned (or graded, in a
       class that returns nothing), what is not handed in, and the next piece
       with work waiting. Undo on the held return takes the grader back. */

    function _showCaughtUp(cid: string, a: FvAssessment) {
      var screen = document.getElementById('m-screen-grade-swiper');
      if (!screen || Grading._caughtUp) return _syncReturnBar();
      var students = getStudents(cid);
      var scores = getScores(cid);
      var holds = _holdsGrades(cid);
      var done = students.filter(function (st: FvStudent) {
        return holds
          ? GradeState.stateOf(cid, st.id, a.id) === GradeState.RETURNED
          : (scores[st.id] || []).some(function (s: FvScoreEntry) {
              return s.assessmentId === a.id && isScoreEntered(a, s);
            });
      }).length;
      var next = getAssignedAssessments(cid)
        .slice()
        .sort(function (x: FvAssessment, y: FvAssessment) {
          return (y.date || '').localeCompare(x.date || '');
        })
        .find(function (b: FvAssessment) {
          return b.id !== a.id && MGradePhotos.toGradeCount(cid, b) > 0;
        });
      Grading._caughtUp = true;
      var tmp = document.createElement('div');
      // html-safe: MGradeLook.caughtUp escapes the titles; counts are numbers
      tmp.innerHTML = MGradeLook.caughtUp({
        done: done,
        verb: holds ? 'returned' : 'graded',
        notIn: MGradePhotos.notIn(cid, a).length,
        next: next ? { id: next.id, title: next.title } : null,
      });
      screen.appendChild(tmp.firstElementChild as Node);
      var btn = screen.querySelector('.m-grade-done button') as HTMLElement | null;
      if (btn) btn.focus({ preventScroll: true });
    }

    // Undo takes the grader back from All Caught Up.
    function hideCaughtUp() {
      var el = document.getElementById('m-grade-done');
      if (el) el.remove();
      Grading._caughtUp = false;
    }

    // All Caught Up's next piece: the grading screen in place, on the work waiting.
    function gradeNextPiece(aid: string) {
      var cid = Grading._swiperCid as string;
      var screen = document.getElementById('m-screen-grade-swiper');
      if (!screen || !_assessmentById(cid, aid)) return;
      var tmp = document.createElement('div');
      // html-safe: renderSwiper escapes its text (see _renderStudentCard)
      tmp.innerHTML = renderSwiper(cid, aid, { only: 'tograde' });
      var next = tmp.firstElementChild as HTMLElement;
      next.classList.remove('m-screen-hidden');
      if (screen.hasAttribute('data-restore'))
        next.setAttribute('data-restore', JSON.stringify({ kind: 'swiper', aid: aid, only: 'tograde' }));
      (screen.parentNode as Node).replaceChild(next, screen);
      MGradePhotos.releaseUnused();
      setupSwiper(cid, aid);
    }

    /* One student's work: show another of their pieces in place (a tab, or
       Return and Next). What was typed is saved first; the screen keeps its
       place in the stack, and its restore entry names the new piece. */
    function showStudentPiece(cid: string, aid: string) {
      if (!Grading._student || Grading._student.cid !== cid || Grading._student.aids.indexOf(aid) === -1) return false;
      var screen = document.getElementById('m-screen-grade-swiper');
      if (!screen) return false;
      if (aid === Grading._swiperAid) return true;
      var sid = Grading._student.sid;
      _saveTyped(cid, sid);
      var desc = { kind: 'swiper', aid: aid, student: sid, aids: Grading._student.aids, kinds: Grading._student.kinds };
      var tmp = document.createElement('div');
      // html-safe: renderSwiper escapes its text (see _renderStudentCard)
      tmp.innerHTML = renderSwiper(cid, aid, {
        student: sid,
        aids: Grading._student.aids,
        kinds: Grading._student.kinds,
      });
      var next = tmp.firstElementChild as HTMLElement;
      next.classList.remove('m-screen-hidden');
      if (screen.hasAttribute('data-restore')) next.setAttribute('data-restore', JSON.stringify(desc));
      (screen.parentNode as Node).replaceChild(next, screen);
      MGradePhotos.releaseUnused();
      var navBar = next.querySelector('.m-nav-bar');
      if (navBar && MC.setupScrollTitle) MC.setupScrollTitle(next, navBar.id);
      setupSwiper(cid, aid);
      var tab = next.querySelector('.m-work-tab-on') as HTMLElement | null;
      if (tab) tab.focus({ preventScroll: true });
      return true;
    }

    // A "Not scored ›" row tapped: the card's criteria open, that one in view.
    function openPaperCriterion(cid: string, sid: string, aid: string, idx: number) {
      Grading._paperOpen[sid + ':' + aid] = true;
      _refreshCard(cid, sid, aid);
      var card = document.querySelector('.m-swiper-card[data-sid="' + sid + '"]');
      var group = card && card.querySelectorAll('.m-crit-group')[idx];
      if (group && group.scrollIntoView) group.scrollIntoView({ block: 'nearest' });
    }

    /* ── Grade From Paper: Set Logan To (S7-F3 follow-up) ──────────
       The not-in card's Set Logan To opens a sheet of the four levels, in
       the class's order. A level sets every criterion (or competency) the
       student has no level for and records the work as handed in on paper:
       GraderWork.setToFromPaper in shared/grader.js, the desktop's rule.
       The toast's Undo puts the levels back, as on the desktop. */
    function _onScreen(cid: string, aid: string, sid: string) {
      return (
        Grading._swiperCid === cid &&
        Grading._swiperAid === aid &&
        !!document.getElementById('m-screen-grade-swiper') &&
        !!document.querySelector('#m-swiper .m-swiper-card[data-sid="' + sid + '"]')
      );
    }

    // html-safe: the name and title go through MC.esc; ids are ours; levels are numbers
    function openSetTo(cid: string, aid: string, sid: string) {
      var a = getAssignedAssessments(cid).find(function (x: FvAssessment) {
        return x.id === aid;
      });
      var st = getStudents(cid).find(function (s: FvStudent) {
        return s.id === sid;
      });
      if (!a || !st || !MGradePhotos.takes(cid, a) || !MGradePhotos.paperLevels(cid, a)) return;
      if (isScoreLocked(cid, sid, aid) || !_onScreen(cid, aid, sid)) return;
      var title = 'Set ' + (displayNameFirst(st) || displayName(st)) + ' To';
      MC.presentSheet(
        '<div class="m-tg-menu m-setto-menu" role="dialog" aria-label="' +
          MC.esc(title) +
          '"><div class="m-tg-menu-head"><div class="m-tg-menu-name">' +
          MC.esc(title) +
          '</div><div class="m-tg-menu-sub">' +
          MC.esc(a.title) +
          '</div></div>' +
          levelOrderFor(cid)
            .map(function (lv) {
              return (
                '<button type="button" class="m-tg-menu-item m-setto-item" data-action="m-work-setto" data-level="' +
                lv +
                '" data-sid="' +
                sid +
                '" data-aid="' +
                aid +
                '"><span class="m-setto-dot" data-score="' +
                lv +
                '" aria-hidden="true">' +
                lv +
                '</span><span class="m-tg-menu-title">' +
                MC.esc(_levelName(lv)) +
                '</span></button>'
              );
            })
            .join('') +
          '<button type="button" class="m-tg-menu-cancel" data-action="m-sheet-cancel">Cancel</button>' +
          '</div>',
        { half: true },
      );
    }

    function setToFromPaper(cid: string, aid: string, sid: string, level: number) {
      MC.dismissSheet();
      // The grader moved on (another piece, another screen) while the sheet was up.
      if (!_onScreen(cid, aid, sid)) return null;
      var before = structuredClone(getScores(cid));
      var done = GraderWork.setToFromPaper(cid, aid, sid, level);
      var after = structuredClone(getScores(cid));
      _refreshCard(cid, sid, aid);
      _updateGraded(cid, aid, sid);
      _syncReturnBar();
      // Once the paper mark is kept, the card says Handed in on paper.
      done.paper.then(function () {
        if (_onScreen(cid, aid, sid)) _redrawSwiper(cid, aid);
      });
      if (done.set) {
        var st = getStudents(cid).find(function (s: FvStudent) {
          return s.id === sid;
        });
        MC.showToast((st ? displayNameFirst(st) || displayName(st) : 'Student') + ' set to ' + _levelName(level), {
          onUndo: function () {
            Grader.undo(cid, before, after);
            if (_onScreen(cid, aid, sid)) {
              _refreshCard(cid, sid, aid);
              _updateGraded(cid, aid, sid);
              _syncReturnBar();
            }
          },
        });
      }
      return done;
    }

    /* ── Swiper scroll tracking ─────────────────────────────────── */
    function setupSwiper(cid: string, aid: string) {
      var swiper = document.getElementById('m-swiper');
      if (!swiper) return;
      // A bank competency's wording, ready for the level sheet.
      var assess = (getAssignedAssessments(cid) || []).find(function (a: FvAssessment) {
        return a.id === aid;
      });
      var hasBank = ((assess && assess.tagIds) || []).some(function (t: string) {
        var tag = getTagById(cid, t);
        return tag && tag.bank_id;
      });
      if (hasBank && window.CompetencyWording) CompetencyWording.loadBank();
      _fitCritComments(swiper);
      _noteReturnBar(cid, aid);
      // The work's pages, the pinned strip and the page dots (S7-F2).
      MGradePhotos.wire(swiper, cid);

      // Points field: tapping selects the number so typing replaces it; Done
      // or tapping away saves. The tap's mouseup would put the caret back, so
      // that one mouseup is cancelled.
      var selectOnUp: EventTarget | null = null;
      swiper.addEventListener('focusin', function (e) {
        if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
        (e.target as HTMLInputElement).setSelectionRange(0, (e.target as HTMLInputElement).value.length);
        selectOnUp = e.target;
      });
      swiper.addEventListener('mouseup', function (e) {
        if (e.target === selectOnUp) e.preventDefault();
        selectOnUp = null;
      });
      _installArrowKeys();
      var lastCard =
        typeof swiper.querySelector === 'function'
          ? swiper.querySelector('.m-swiper-card:last-child .m-pts-input')
          : null;
      if (lastCard) lastCard.setAttribute('enterkeyhint', 'done');
      // Enter saves and moves to the next student's points, as Enter does in
      // the desktop grader; on the last student it just saves. Escape puts
      // the score back.
      swiper.addEventListener('keydown', function (e) {
        if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
        if (e.key === 'Escape') {
          (e.target as HTMLInputElement).dataset.revert = '1';
          (e.target as HTMLInputElement).blur();
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          var inp = e.target as HTMLInputElement;
          inp.blur();
          _nextStudentPoints(swiper as HTMLElement, inp);
        }
      });
      // The % follows the typing, as on the desktop.
      swiper.addEventListener('input', function (e) {
        var inp = e.target as HTMLInputElement;
        if (!inp.classList.contains('m-pts-input')) return;
        var max = parseFloat(inp.dataset.max as string) || 100;
        _updatePointsPct(inp.dataset.sid as string, inp.dataset.aid as string, parsePointsInput(inp.value, max), max);
      });
      swiper.addEventListener('focusout', function (e) {
        if ((e.target as HTMLInputElement).classList.contains('m-overall-comment'))
          return _saveOverallComment(cid, e.target as HTMLTextAreaElement);
        if ((e.target as HTMLInputElement).classList.contains('m-crit-comment')) {
          _saveCritComment(cid, e.target as HTMLTextAreaElement);
          return _closeEmptyCritComment(e.target as HTMLTextAreaElement);
        }
        if ((e.target as HTMLInputElement).classList.contains('m-crit-own-input')) {
          MCritOwn.save(cid, e.target as HTMLTextAreaElement);
          return MCritOwn.closeEmpty(e.target as HTMLTextAreaElement);
        }
        if (!(e.target as HTMLInputElement).classList.contains('m-pts-input')) return;
        selectOnUp = null;
        commitPointsInput(cid, e.target as HTMLInputElement);
      });
      // The Overall Comment saves as the teacher types and when they leave it.
      swiper.addEventListener('input', function (e) {
        if ((e.target as HTMLInputElement).classList.contains('m-crit-own-input'))
          return MCritOwn.input(cid, e.target as HTMLTextAreaElement);
        if ((e.target as HTMLInputElement).classList.contains('m-crit-comment')) {
          var box = e.target as HTMLTextAreaElement;
          _fitCritComment(box);
          var ckey = box.dataset.sid + ':' + box.dataset.aid + ':' + box.dataset.critid;
          clearTimeout(Grading._commentTimers[ckey]);
          Grading._commentTimers[ckey] = setTimeout(function () {
            _saveCritComment(cid, box);
          }, 800);
          return;
        }
        if (!(e.target as HTMLInputElement).classList.contains('m-overall-comment')) return;
        var el = e.target as HTMLTextAreaElement;
        var key = el.dataset.sid + ':' + el.dataset.aid;
        clearTimeout(Grading._commentTimers[key]);
        Grading._commentTimers[key] = setTimeout(function () {
          _saveOverallComment(cid, el);
        }, 800);
      });

      swiper.addEventListener(
        'scroll',
        function () {
          if (Grading._scrollRAF) return;
          Grading._scrollRAF = requestAnimationFrame(function () {
            Grading._scrollRAF = null;
            _noteScroll(swiper as HTMLElement);
          });
        },
        { passive: true },
      );
    }

    // ← and → move between students on the grading screen, unless the
    // cursor is in a text field. Installed once; it acts only while the
    // grading screen is the open one and no sheet is up.
    var _arrowKeysOn = false;
    function _installArrowKeys() {
      if (_arrowKeysOn) return;
      _arrowKeysOn = true;
      document.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        var screen = document.getElementById('m-screen-grade-swiper');
        if (!screen || screen.offsetParent === null || screen.nextElementSibling) return;
        var backdrop = document.getElementById('m-sheet-backdrop');
        if (backdrop && !backdrop.classList.contains('u-hidden')) return;
        if (
          (e.target as HTMLInputElement).closest &&
          (e.target as HTMLInputElement).closest('input, textarea, select, [contenteditable]')
        )
          return;
        var total = document.querySelectorAll('#m-grade-progress .m-prog-seg').length;
        var next = Grading._currentIdx + (e.key === 'ArrowRight' ? 1 : -1);
        if (next < 0 || next >= total) return;
        e.preventDefault();
        jumpToStudent(next);
      });
    }

    function _nextStudentPoints(swiper: HTMLElement, inp: HTMLInputElement) {
      var cards = Array.prototype.slice.call(swiper.querySelectorAll('.m-swiper-card'));
      var idx = cards.indexOf(inp.closest('.m-swiper-card'));
      if (idx < 0 || idx >= cards.length - 1) return;
      jumpToStudent(idx + 1);
      var next = cards[idx + 1].querySelector('.m-pts-input');
      if (next) next.focus({ preventScroll: true });
    }

    /* What Full Screen scores while the paper is read (grade-reader.js): the
       card's marks as a list, one for each criterion (or competency), with
       the buttons of the track. Points and Complete or Incomplete have none:
       the paper alone is shown. */
    function readerModel(cid: string, sid: string, aid: string) {
      var a = _assessmentById(cid, aid);
      if (!a) return null;
      var rubric = _rubricViewOn(cid, a) ? _ownRubric(cid, a) : null;
      var six = rubric ? _isSix(rubric) : null;
      var keys = six ? RubricScale.keys(six, levelOrderFor(cid)) : levelOrderFor(cid);
      var items: PhoneReaderItem[] = [];
      if (rubric) {
        items = (rubric.criteria || []).map(function (crit: PhoneCriterion) {
          var st = _critState(cid, sid, aid, crit);
          var value = six ? _sixNow(six, st) : st.level ? roundLevel(st.level) : 0;
          return {
            kind: 'crit',
            id: crit.id,
            name: crit.name || 'Criterion',
            value: value,
            mod: six ? 0 : st.mod,
            level: st.level ? roundLevel(st.level) : 0,
          };
        });
      } else if (!isPointsScored(a) && !isCompletionScored(a)) {
        items = rubricCompetencyRowKeys(cid, a).map(function (tid: string) {
          var tag = getTagById(cid, tid);
          var key = tag ? null : scoreKeyInfo(cid, a, tid);
          var now = _tagState(cid, sid, a, tid);
          return {
            kind: 'tag',
            id: tid,
            name: tag
              ? tag.label || tag.name || tag.shortName || tag.code || ''
              : key
                ? key.label
                : 'No longer in the learning map',
            value: now.level,
            mod: now.mixed ? 0 : now.mod,
            level: now.level,
          };
        });
      }
      var unit = _drawnUnits(cid, a).find(function (u: PhoneGradeUnit) {
        return u.st.id === sid;
      });
      return {
        name: unit ? MGradeLook.unitName(cid, unit) : '',
        items: items,
        buttons: keys.map(function (k: number) {
          return {
            value: k,
            code: six ? String(k) : levelCode(k),
            tone: six ? RubricScale.tone(six, k) : k,
            six: !!six,
          };
        }),
        // The bar's buttons for the card on screen (For Revision, Return and Next).
        act: function () {
          var units = _drawnUnits(cid, a);
          return _returnBarParts(cid, a, units[Grading._currentIdx], _lastCard(units, Grading._currentIdx)).act;
        },
      };
    }

    // A tap on Full Screen's track or its − and +: the card's own writes.
    function readerScore(cid: string, sid: string, aid: string, item: PhoneReaderItem, value: number) {
      if (item.kind === 'crit') setCriterionScore(cid, sid, aid, item.id, value);
      else setScore(cid, sid, aid, item.id, value);
    }
    function readerMod(cid: string, sid: string, aid: string, item: PhoneReaderItem, mod: number) {
      if (item.kind === 'crit') setCriterionMod(cid, sid, aid, item.id, mod);
      else setScoreMod(cid, sid, aid, item.id, mod);
    }

    /* What ⋯ draws its sheet from (grade-look.js): the card on screen's
       piece and unit, and how the piece is scored. Null when no card is up. */
    function moreContext() {
      var cid = Grading._swiperCid as string;
      var a = _assessmentById(cid, Grading._swiperAid);
      var unit = a ? _drawnUnits(cid, a)[Grading._currentIdx] : null;
      if (!a || !unit || !document.getElementById('m-screen-grade-swiper')) return null;
      return {
        cid: cid,
        a: a,
        unit: unit,
        // 'rubric' or 'tags' on work with a rubric of its own, else null.
        // A group's split card is always graded by its rows (grade-group-rows.js).
        scoredBy:
          _ownRubric(cid, a) && !MGroupRows.on(cid, a, unit) ? (_rubricViewOn(cid, a) ? 'rubric' : 'tags') : null,
        canUnsubmit: MGradePhotos.canUnsubmit(cid, a, unit.st, unit),
      };
    }

    return {
      readerModel: readerModel,
      readerScore: readerScore,
      readerMod: readerMod,
      moreContext: moreContext,
      nextStudent: nextStudent,
      hideCaughtUp: hideCaughtUp,
      gradeNextPiece: gradeNextPiece,
      useSuggestion: useSuggestion,
      renderSwiper: renderSwiper,
      setScore: setScore,
      setScoreMod: setScoreMod,
      setCriterionScore: setCriterionScore,
      setCriterionMod: setCriterionMod,
      setGradeView: setGradeView,
      toggleChecklist: toggleChecklist,
      openCritComment: openCritComment,
      openCritOwn: MCritOwn.open,
      tickCheck: tickCheck,
      setStatus: setStatus,
      adjustPointsScore: adjustPointsScore,
      setCompletion: setCompletion,
      undoLastScore: undoLastScore,
      setupSwiper: setupSwiper,
      jumpToStudent: jumpToStudent,
      studentCardIndex: studentCardIndex,
      gradeSeparately: MGroupMoves.gradeSeparately,
      confirmBackToGroup: MGroupMoves.confirmBackToGroup,
      backToGroup: MGroupMoves.backToGroup,
      returnAndNext: returnAndNext,
      openRevisionSheet: openRevisionSheet,
      sendRevision: sendRevision,
      takeBackRevision: takeBackRevision,
      showStudentPiece: showStudentPiece,
      openPaperCriterion: openPaperCriterion,
      openSetTo: openSetTo,
      setToFromPaper: setToFromPaper,
      studentWork: function () {
        return Grading._student
          ? { sid: Grading._student.sid, aids: Grading._student.aids.slice(), kinds: Grading._student.kinds.slice() }
          : null;
      },
      jumpToFirstDraft: jumpToFirstDraft,
      // Draw the grading screen again in place, if it shows this piece (Add Work, S7-F3).
      refreshSwiper: function (cid: string, aid: string) {
        if (
          Grading._swiperCid === cid &&
          Grading._swiperAid === aid &&
          document.getElementById('m-screen-grade-swiper')
        ) {
          _redrawSwiper(cid, aid);
        }
      },
      getCurrentIndex: function () {
        return Grading._currentIdx;
      },
      // 'tograde' while the screen grades only the work waiting.
      gradingOnly: function () {
        return Grading._onlyIds && !Grading._onlyOrdered ? 'tograde' : null;
      },
      // Each student card scrolls on its own; a redraw puts them back.
      getCardScrolls: function () {
        var tops = {} as Record<string, number>;
        document.querySelectorAll('#m-swiper .m-swiper-card').forEach(function (c) {
          if (c.scrollTop) tops[c.getAttribute('data-sid') as string] = c.scrollTop;
        });
        return tops;
      },
      setCardScrolls: function (tops: Record<string, number> | null | undefined) {
        document.querySelectorAll('#m-swiper .m-swiper-card').forEach(function (c) {
          var top = tops && tops[c.getAttribute('data-sid') as string];
          if (top) c.scrollTop = top;
        });
      },
    };
  })();

  return {
    renderPicker: List.renderPicker,
    filterAssessments: List.filterAssessments,
    openFilterSheet: List.openFilterSheet,
    onFilterTogglePill: List.onFilterTogglePill,
    onFilterSegChange: List.onFilterSegChange,
    clearFilterSheet: List.clearFilterSheet,
    renderSwiper: Speed.renderSwiper,
    setScore: Speed.setScore,
    setScoreMod: Speed.setScoreMod,
    setCriterionScore: Speed.setCriterionScore,
    setCriterionMod: Speed.setCriterionMod,
    setGradeView: Speed.setGradeView,
    toggleChecklist: Speed.toggleChecklist,
    openCritComment: Speed.openCritComment,
    openCritOwn: Speed.openCritOwn,
    tickCheck: Speed.tickCheck,
    setStatus: Speed.setStatus,
    adjustPointsScore: Speed.adjustPointsScore,
    setCompletion: Speed.setCompletion,
    undoLastScore: Speed.undoLastScore,
    setupSwiper: Speed.setupSwiper,
    jumpToStudent: Speed.jumpToStudent,
    studentCardIndex: Speed.studentCardIndex,
    gradeSeparately: Speed.gradeSeparately,
    confirmBackToGroup: Speed.confirmBackToGroup,
    backToGroup: Speed.backToGroup,
    // Draft and Returned (S1-F3)
    holdsGrades: _holdsGrades,
    draftsSentence: function (cid: string, sids: string[]) {
      return GradeState.draftsSentence(cid, sids);
    },
    refreshToReturn: List.refreshToReturn,
    askReturnAll: List.askReturnAll,
    returnAndNext: Speed.returnAndNext,
    nextStudent: Speed.nextStudent,
    hideCaughtUp: Speed.hideCaughtUp,
    gradeNextPiece: Speed.gradeNextPiece,
    useSuggestion: Speed.useSuggestion,
    moreContext: Speed.moreContext,
    readerModel: Speed.readerModel,
    readerScore: Speed.readerScore,
    readerMod: Speed.readerMod,
    // Revisions (S11-F1)
    openRevisionSheet: Speed.openRevisionSheet,
    sendRevision: Speed.sendRevision,
    takeBackRevision: Speed.takeBackRevision,
    showStudentPiece: Speed.showStudentPiece,
    openPaperCriterion: Speed.openPaperCriterion,
    openSetTo: Speed.openSetTo,
    setToFromPaper: Speed.setToFromPaper,
    studentWork: Speed.studentWork,
    jumpToFirstDraft: Speed.jumpToFirstDraft,
    studentDrafts: List.studentDrafts,
    returnFromCard: List.returnFromCard,
    // Student work (S7)
    segment: List.segment,
    openRowMenu: List.openRowMenu,
    doneFilterSheet: List.doneFilterSheet,
    getCurrentIndex: Speed.getCurrentIndex,
    getCardScrolls: Speed.getCardScrolls,
    gradingOnly: Speed.gradingOnly,
    setCardScrolls: Speed.setCardScrolls,
    refreshSwiper: Speed.refreshSwiper,
  };
})();

window.MGrade = MGrade; // bridge until the classic files that read it import it
