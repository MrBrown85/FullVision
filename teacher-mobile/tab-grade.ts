// @ts-check
/* tab-grade.js — the phone's Grade tab: the list of assessments and the speed grader, put together as MGrade, which
   shell.js and the card widgets use. The tab is two parts:
     - the list (grade-list*.ts): the assessments under Recent, To Return and All, the filter sheet, and the To Return
       lists, the tab's and the student card's;
     - the grader (the other grade-*.ts files here): one assessment's cards, every write, and Return and Next. The
       place on a card where the student's work shows is grade-photos.ts's.
   What they share is grade-shared.ts. */

import { MCritOwn } from './crit-own.ts';
import { MGroupMoves } from './grade-group-moves.ts';

import { _holdsGrades, Grading } from './grade-shared.ts';

import { askReturnAll, refreshToReturn, returnFromCard, studentDrafts } from './grade-list-return.ts';

import { ListState } from './grade-list-filters.ts';

import { openRowMenu } from './grade-list-menu.ts';

import { filterAssessments, renderPicker } from './grade-list.ts';

import {
  clearFilterSheet,
  doneFilterSheet,
  onFilterSegChange,
  onFilterTogglePill,
  openFilterSheet,
} from './grade-list-sheet.ts';

import { studentCardIndex } from './grade-units.ts';

import { _redrawSwiper, jumpToFirstDraft, jumpToStudent, renderSwiper } from './grade-screen.ts';

import { setGradeView } from './grade-card-paint.ts';

import { adjustPointsScore, openCritComment, useSuggestion } from './grade-card-typed.ts';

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

  return {
    renderPicker: renderPicker,
    filterAssessments: filterAssessments,
    openFilterSheet: openFilterSheet,
    onFilterTogglePill: onFilterTogglePill,
    onFilterSegChange: onFilterSegChange,
    clearFilterSheet: clearFilterSheet,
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
    // Draft and Returned (S1-F3)
    holdsGrades: _holdsGrades,
    draftsSentence: function (cid: string, sids: string[]) {
      return GradeState.draftsSentence(cid, sids);
    },
    refreshToReturn: refreshToReturn,
    askReturnAll: askReturnAll,
    returnAndNext: returnAndNext,
    nextStudent: nextStudent,
    hideCaughtUp: hideCaughtUp,
    gradeNextPiece: gradeNextPiece,
    useSuggestion: useSuggestion,
    moreContext: moreContext,
    readerModel: readerModel,
    readerScore: readerScore,
    readerMod: readerMod,
    // Revisions (S11-F1)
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
    studentDrafts: studentDrafts,
    returnFromCard: returnFromCard,
    // Student work (S7)
    segment: function () {
      return ListState._segmentMode;
    },
    openRowMenu: openRowMenu,
    doneFilterSheet: doneFilterSheet,
    getCurrentIndex: function () {
      return Grading._currentIdx;
    },
    // Each student card scrolls on its own; a redraw puts them back.
    getCardScrolls: function () {
      var tops = {} as Record<string, number>;
      document.querySelectorAll('#m-swiper .m-swiper-card').forEach(function (c) {
        if (c.scrollTop) tops[c.getAttribute('data-sid') as string] = c.scrollTop;
      });
      return tops;
    },
    // 'tograde' while the screen grades only the work waiting.
    gradingOnly: function () {
      return Grading._onlyIds && !Grading._onlyOrdered ? 'tograde' : null;
    },
    setCardScrolls: function (tops: Record<string, number> | null | undefined) {
      document.querySelectorAll('#m-swiper .m-swiper-card').forEach(function (c) {
        var top = tops && tops[c.getAttribute('data-sid') as string];
        if (top) c.scrollTop = top;
      });
    },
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
  };
})();

window.MGrade = MGrade; // bridge until the classic files that read it import it
