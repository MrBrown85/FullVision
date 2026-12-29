// @ts-check
/* tab-grade.js — the phone's Grade tab: the list of assessments and the speed grader */

import { MCritOwn } from './crit-own.ts';
import { MGroupMoves } from './grade-group-moves.ts';

import { _holdsGrades, Grading } from './grade-shared.ts';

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

import { studentCardIndex } from './grade-units.ts';

import { _redrawSwiper, jumpToFirstDraft, jumpToStudent, renderSwiper } from './grade-screen.ts';

import { setGradeView } from './grade-card-paint.ts';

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

import { openPaperCriterion, openSetTo, setToFromPaper } from './grade-paper.ts';

import { openRevisionSheet, sendRevision, takeBackRevision } from './grade-revision.ts';

import { setupSwiper } from './grade-swiper.ts';

import { gradeNextPiece, showStudentPiece } from './grade-work.ts';

import { hideCaughtUp, nextStudent, returnAndNext } from './grade-move.ts';

import { moreContext, readerMod, readerModel, readerScore } from './grade-card-reader.ts';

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
