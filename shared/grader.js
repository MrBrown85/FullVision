// @ts-check
/* grader.js — the one grader.
 *
 * The one module a screen writes a grade through
 * (docs/plans/student-page-build-plan.md, 1.4). Each action is named for
 * what the teacher does. Each is a pass-through: it calls the
 * shared/data.js writer the screen called before, with the same arguments,
 * and returns what the writer returns. data.js runs the Draft and Returned
 * rule on the write (shared/grade-state.js), and a screen reads the state a
 * piece is in from GradeState.stateOf. The other rules that go with the
 * actions (locks, the points
 * limit, the To Grade and To Return counts) move in behind them in later
 * PRs, with Return for Revision and Return N Graded.
 *
 * Clearing is the same action with nothing in it: level 0, points null, a
 * null mark, a null status.
 *
 * Who writes through it: every screen that writes a grade. The desktop
 * grader dialog and the Assignments page (teacher/page-assignments.js: its
 * grids, ledgers, fills and Set Everyone To; S0-T2 and S1-T3); the
 * gradebook (teacher/page-gradebook.js) and Class Results
 * (teacher/class-results.js; S1-T1); the phone's Grade tab
 * (teacher-mobile/tab-grade.js; S1-T2). The actions a screen brought of its
 * own are together under its name below. tests/grader-guard.test.js fails
 * when any other file calls one of the score writers in data.js.
 */
import { GradeState } from './grade-state.js';
import { _modAndOwnTotal, _ownTotalOf, _quizSuggMoved, _quizWant, _quizWithOwn } from './score-own-total.js';

export const Grader = (function () {
  'use strict';

  /* Every action ends here: GradeState hears of the save, and the writer's
     answer goes back to the screen. */
  /**
   * @template T
   * @param {string} cid
   * @param {string | null} sid
   * @param {string | null} aid
   * @param {string} what
   * @param {T} out
   * @returns {T}
   */
  function _saved(cid, sid, aid, what, out) {
    GradeState.afterSave(cid, sid, aid, what);
    return out;
  }

  /* A level under one score key (a competency, a rubric criterion or
     'overall'), dated and typed from the assessment. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} aid
   * @param {string} key
   * @param {number} level
   * @param {number} [mod]
   */
  function _writeLevel(cid, sid, aid, key, level, mod) {
    var assess = getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    return upsertScore(cid, sid, aid, key, level, assess ? assess.date : '', scoreTypeFor(assess), '', mod);
  }

  /* A level, 1 to 4, under `key`. 0 clears it. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} aid
   * @param {string} key
   * @param {number} level
   * @param {number} [mod]
   */
  function setLevel(cid, sid, aid, key, level, mod) {
    return _saved(cid, sid, aid, 'level', _writeLevel(cid, sid, aid, key, level, mod));
  }

  /* + or − on the level `key` holds: `mod` is 1, -1, or 0 to take it off. */
  function setPlusMinus(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ key,
    /** @type {number} */ level,
    /** @type {number} */ mod,
  ) {
    return _saved(cid, sid, aid, 'plusMinus', _writeLevel(cid, sid, aid, key, level, mod));
  }

  /* Points for the whole piece. null clears; 0 is a score. outOf, its own total, when given: _ownTotalPass. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} aid
   * @param {number | null | undefined} points
   * @param {number | null} [outOf]
   */
  function setPoints(cid, sid, aid, points, outOf) {
    return _saved(cid, sid, aid, 'points', /** @type {any} */ (setPointsScore).apply(null, arguments));
  }

  /* 'complete' or 'incomplete'. null clears. */
  function setMark(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string | null | undefined} */ mark,
  ) {
    return _saved(cid, sid, aid, 'mark', setCompletionMark(cid, sid, aid, mark));
  }

  /* Missing ('NS'), Excused ('EXC') or Late ('LATE'). null takes it off. */
  function setStatus(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string | null} */ status,
  ) {
    return _saved(cid, sid, aid, 'status', applyAssignmentStatus(cid, sid, aid, status));
  }

  /* One box of an Advanced Rubric's checklist. Returns the ticked ids. */
  function setTick(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ checkId,
    /** @type {boolean} */ on,
  ) {
    return _saved(cid, sid, aid, 'tick', setRubricCheck(cid, sid, aid, checkId, on));
  }

  /* The comment under one rubric criterion (Work On, on a single-point
     rubric). */
  function setCriterionComment(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ criterionId,
    /** @type {string} */ text,
  ) {
    return _saved(cid, sid, aid, 'comment', saveRubricCriterionComment(cid, sid, aid, criterionId, text));
  }

  /* On pair or group work, the line under a criterion's group comment for
     one student alone (it is not copied to the group). */
  function setCriterionOwn(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ criterionId,
    /** @type {string} */ text,
  ) {
    return _saved(cid, sid, aid, 'comment', saveRubricCriterionOwn(cid, sid, aid, criterionId, text));
  }

  /* A single-point rubric's Went Beyond note for one criterion. */
  function setWentBeyond(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ criterionId,
    /** @type {string} */ text,
  ) {
    return _saved(cid, sid, aid, 'comment', saveRubricCriterionBeyond(cid, sid, aid, criterionId, text));
  }

  /* The comment under one competency, on work with no rubric. */
  function setCompetencyComment(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ tagId,
    /** @type {string} */ text,
  ) {
    return _saved(cid, sid, aid, 'comment', saveTagComment(cid, sid, aid, tagId, text));
  }

  function setOverallComment(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ text,
  ) {
    return _saved(cid, sid, aid, 'comment', saveScoreComment(cid, sid, aid, text));
  }

  /* One window of a DIBELS benchmark: its four numbers. */
  function setDibels(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ period,
    /** @type {Record<string, unknown>} */ values,
  ) {
    return _saved(cid, sid, aid, 'dibels', saveDibelsScore(cid, sid, aid, period, values));
  }

  /* Group work: grade `sid` on their own from here on. */
  function gradeSeparately(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
    return _saved(cid, sid, aid, 'gradeSeparately', setGradedSeparately(cid, aid, sid, true));
  }

  /* Group work: `sid` takes the group's grade again, in place of their own. */
  function backToGroupGrade(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
    return _saved(cid, sid, aid, 'backToGroupGrade', setGradedSeparately(cid, aid, sid, false));
  }

  /* Group work: `sid` apart on one row (on), or back with the group on it (off; graded-for-plan.md, rule 7). */
  function apartOnRow(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ sid,
    /** @type {string} */ rowId,
    /** @type {boolean} */ on,
  ) {
    return _saved(cid, sid, aid, 'apartOnRow', setApartOnRow(cid, aid, sid, rowId, on));
  }

  /* Group work: one rubric row or competency graded for each student (on) or as a group again (off). */
  function gradeRowIndividually(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ rowId,
    /** @type {boolean} */ on,
  ) {
    return _saved(cid, null, aid, 'eachStudent', setRowForEachStudent(cid, aid, rowId, on));
  }

  /* ── The gradebook and Class Results (S1-T1) ─────────────────────────
     What the gradebook's cells, keys and menus write, and Class Results'
     Mark Missing. A click on a gradebook cell opens the grader dialog,
     which writes through the actions above; so do the gradebook's points,
     Complete / Incomplete marks, statuses and ticks (setPoints, setMark,
     setStatus, setTick). The actions here are the rest. Each passes on
     what the screen passed to data.js before, in the same order, so some
     take a whole list the screen has built. */

  /* A level typed into a gradebook cell: a digit, or 0 for a cleared cell.
     The gradebook dates and types the score itself and passes its own
     note, as it did before it wrote through here. Its two views differ on
     work with no date: Edit Score in the Scores view passes today's date,
     a key in the Competencies view passes none. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} aid
   * @param {string} key
   * @param {number} level
   * @param {string} date
   * @param {string} type
   * @param {string} [note]
   */
  function typeLevel(cid, sid, aid, key, level, date, type, note) {
    return _saved(cid, sid, aid, 'level', upsertScore(cid, sid, aid, key, level, date, type, note));
  }

  /* + or − typed on a gradebook cell: `mod` is 1, -1, or 0 to take it
     off. `note` is the comment the cell's entry holds, which goes up
     again with the level. */
  function typePlusMinus(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ key,
    /** @type {number} */ level,
    /** @type {string} */ date,
    /** @type {string} */ type,
    /** @type {string} */ note,
    /** @type {number} */ mod,
  ) {
    return _saved(cid, sid, aid, 'plusMinus', upsertScore(cid, sid, aid, key, level, date, type, note, mod));
  }

  /* Clear Score, in the gradebook's cell menu: `keys` come off `sid`'s
     entries for the assessment in `scores` (the class's score list), an
     Overall Comment or Note for the Report staying on one entry, and the
     list is saved. The ticks come off first, through setTick. */
  function clearScore(
    /** @type {string} */ cid,
    /** @type {Record<string, FvScoreEntry[]>} */ scores,
    /** @type {string} */ sid,
    /** @type {FvAssessment} */ assessment,
    /** @type {string[]} */ keys,
  ) {
    clearScoreEntries(cid, scores, sid, assessment, keys);
    return _saved(cid, sid, assessment.id, 'clear', saveScores(cid, scores));
  }

  /* Clear Score's last step: the server clears the cell as well
     (clear_score). The gradebook asks once it has redrawn, as before, so
     it is an action of its own. */
  function clearScoreOnServer(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    return _saved(cid, sid, aid, 'clear', window.clearScore(sid, aid));
  }

  /* Undo for one gradebook cell (Cmd+Z, or the Score Cleared toast):
     `scores` is the class's score list with the cell's old entries put
     back; it is saved, then what changed since `before` is sent: twice,
     on purpose (DECISIONS, "Undo keeps its second send"). The ticks Clear
     Score took off go back through setTick. */
  function undoCell(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {Record<string, FvScoreEntry[]>} */ before,
    /** @type {Record<string, FvScoreEntry[]>} */ scores,
  ) {
    var out = saveScores(cid, scores);
    persistScoreDiffToCanonical(cid, before, scores);
    return _saved(cid, sid, aid, 'undo', out);
  }

  /* Mark Blank Cells Missing or Excused, in the gradebook's column menu
     and on Class Results' Unmarked list: `statuses` is the class's whole
     status list with the blank cells of `aid` marked. */
  function markBlankCells(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {Record<string, string>} */ statuses,
  ) {
    return _saved(cid, null, aid, 'status', saveAssignmentStatuses(cid, statuses));
  }

  /* Its undo (the toast, Cmd+Z, or Undo Marking Blank Cells): the list
     with those marks taken off. */
  function undoMarkBlankCells(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {Record<string, string>} */ statuses,
  ) {
    return _saved(cid, null, aid, 'undo', saveAssignmentStatuses(cid, statuses));
  }

  /* Mark Missing, Excuse and Clear, in the gradebook's menu on a student's
     name: `statuses` is the class's whole status list with that student's
     cells changed. */
  function markStudentCells(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {Record<string, string>} */ statuses,
  ) {
    return _saved(cid, sid, null, 'status', saveAssignmentStatuses(cid, statuses));
  }

  /* Its undo (the toast, Cmd+Z, or Undo Last Marking): the list with those
     cells put back. */
  function undoMarkStudentCells(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {Record<string, string>} */ statuses,
  ) {
    return _saved(cid, sid, null, 'undo', saveAssignmentStatuses(cid, statuses));
  }

  /* Delete Assessment, in the gradebook's column menu: `scores` is the
     class's score list with the work's scores taken out. The gradebook
     deletes the work itself. */
  function deleteAssessmentScores(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {Record<string, FvScoreEntry[]>} */ scores,
  ) {
    return _saved(cid, null, aid, 'delete', saveScores(cid, scores));
  }

  /* And `statuses`, the class's status list with the work's taken out. */
  function deleteAssessmentStatuses(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {Record<string, string>} */ statuses,
  ) {
    return _saved(cid, null, aid, 'delete', saveAssignmentStatuses(cid, statuses));
  }

  /* ── The Assignments page (S1-T3) ───────────────────────────────────
     The page's grids and ledgers write through the actions at the top: a
     level, a + or −, points, a mark, a status, a tick and the comments
     pass data.js what the dialog's do. So do its fills (Set Everyone To,
     a row's fill and Clear, Set Unmarked to …), a cell at a time: the page
     looks at each cell just before it writes it, because on pair work the
     first member's mark reaches the partner, who is then passed over. A
     score fill's Undo is undo, below. The actions here are the rest. */

  /* Undo for Set Unmarked to Missing: the status comes off one student.
     setStatus with null does the same and answers false; this answers
     what saving the status list does. */
  function undoMissing(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    return _saved(cid, sid, aid, 'undo', setAssignmentStatus(cid, sid, aid, null));
  }

  /* An Overall level carried onto a competency ticked later, in the edit
     form: `overall` is the student's Overall entry on the work. Its level,
     + or −, date and type go under `key`; its comment does not. setLevel
     would date and type the copy from the work. */
  function carryOverall(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ key,
    /** @type {FvScoreEntry} */ overall,
  ) {
    return _saved(
      cid,
      sid,
      aid,
      'level',
      upsertScore(cid, sid, aid, key, overall.score, overall.date, overall.type, '', overall.mod),
    );
  }

  /* Edit a Copy on scored work: the work's scores and ticks follow it to
     the copy's criteria and boxes. `maps` is { rubricId, criteria, checks },
     each old id to its new one. */
  function moveToRubric(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {Record<string, unknown>} */ maps,
  ) {
    return _saved(cid, null, aid, 'move', moveRubricScores(cid, aid, maps));
  }

  /* The Note for the Report, in the grader dialog: one line about what
     the student did, for the term comment. It is no part of the grade, so
     it never makes a draft. data.js tidies the text. */
  function setReportNote(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ text,
  ) {
    return _saved(cid, sid, aid, 'reportNote', saveScoreReportNote(cid, sid, aid, text));
  }

  /* ── The phone's Grade tab (S1-T2) ──────────────────────────────────
     The phone's points, marks, statuses, ticks, comments and group
     actions go through the actions above. Its levels and its Undo pass
     data.js something different from the desktop's, so they have actions
     of their own here, kept as the phone had them: the move changed
     nothing that is saved or sent (tests/pin-phone-grade-writes.test.js).
     Each says how it differs. Making them the same changes what a
     teacher's tap saves, so that is a decision, not tidying. */

  /* A level under one score key, as the phone dates and notes it. Work
     with no date of its own is dated today, on every change of the level;
     _writeLevel passes no date for it, so data.js dates a first level today
     and leaves a later one's date alone. */
  function _writeLevelOnPhone(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ key,
    /** @type {number} */ level,
    /** @type {string} */ note,
    /** @type {number | undefined} */ mod,
  ) {
    var assess = getAssessments(cid).find(function (/** @type {FvAssessment} */ a) {
      return a.id === aid;
    });
    return upsertScore(
      cid,
      sid,
      aid,
      key,
      level,
      (assess && assess.date) || courseToday(cid),
      scoreTypeFor(assess),
      note,
      mod,
    );
  }

  /* A level, 1 to 4, under `key`. 0 clears it. */
  /**
   * @param {string} cid
   * @param {string} sid
   * @param {string} aid
   * @param {string} key
   * @param {number} level
   * @param {number} [mod]
   */
  function setLevelOnPhone(cid, sid, aid, key, level, mod) {
    return _saved(cid, sid, aid, 'level', _writeLevelOnPhone(cid, sid, aid, key, level, '', mod));
  }

  /* + or − on the level `key` holds. `note` is the Overall Comment the
     phone passes with a competency's + or − ('' on a rubric criterion):
     data.js sends a comment it is given again, which setPlusMinus never
     does. */
  function setPlusMinusOnPhone(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ key,
    /** @type {number} */ level,
    /** @type {number} */ mod,
    /** @type {string} */ note,
  ) {
    return _saved(cid, sid, aid, 'plusMinus', _writeLevelOnPhone(cid, sid, aid, key, level, note, mod));
  }

  /* The phone's Undo. The phone works out the class's scores with the
     undone cells as they were (`after`; `before` is a copy from before it
     did) and saves that list, then sends what changed between the two.
     undo, below, hands both copies to data.js, which puts back only the
     cells that still hold what was undone. */
  function undoOnPhone(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {Record<string, FvScoreEntry[]>} */ before,
    /** @type {Record<string, FvScoreEntry[]>} */ after,
  ) {
    var out = saveScores(cid, after);
    persistScoreDiffToCanonical(cid, before, after);
    return _saved(cid, sid, aid, 'undo', out);
  }

  /* Undo: put back the cells that changed between `before` and `after`
     (copies of the class's scores) and still hold what `after` has. */
  function undo(
    /** @type {string} */ cid,
    /** @type {Record<string, FvScoreEntry[]>} */ before,
    /** @type {Record<string, FvScoreEntry[]>} */ after,
  ) {
    return _saved(cid, null, null, 'undo', restoreScoreCells(cid, before, after));
  }

  /* ── Quizzes: Confirm (Q4) ─────────────────────────────────────────
     The only place a quiz becomes scores (docs/plans/quizzes-plan.md,
     "Confirm"; DECISIONS, "Quizzes"). The results screen
     (teacher/quiz-results.js) hands what the teacher is confirming, one row
     a student: { sid, attemptId, marked (calc.js's marking of the try that
     counts), prior (the student's try confirmed before and its marking, or
     null), levels: [{ tagId, level, mod }] on Competencies scoring, points
     and outOf (its own total) on Points scoring, waiting (levels still waiting for a Text answer) }.
     quizConfirmPlan (a read, on GraderWork) works out the cells and the
     question; confirmQuiz writes them through setLevel and setPoints and
     nothing else. A cell is written when it has no score yet, or when it
     still holds exactly what an earlier Confirm of this quiz wrote there
     (QuizTries.written, this device's record of it); a score the teacher
     set or changed by hand is never replaced, and a student marked Missing
     or Excused is left out. Then confirm_quiz stores the marking of each
     counted try, only for a student this Confirm writes a cell for, or one
     with no confirmed try yet and nothing waiting, or one whose cells
     already hold what is confirmed. undoConfirmQuiz puts back exactly the
     cells Confirm set or replaced (a cell scored again since keeps its new
     score), the record, and the marking each student had before. */
  var _QUIZ_POINTS_KEY = 'points';

  // What a cell holds now: { score, mod } (and a points score's own total), or null with no score.
  function _quizCellNow(
    /** @type {string} */ cid,
    /** @type {FvAssessment} */ a,
    /** @type {string} */ sid,
    /** @type {string} */ key,
  ) {
    if (isPointsScored(a)) {
      var p = getPointsScore(cid, sid, a.id);
      return p == null ? null : _quizWithOwn({ score: Number(p), mod: 0 }, _ownTotalOf(cid, sid, a.id));
    }
    var e = (getScores(cid)[sid] || []).find(function (/** @type {FvScoreEntry} */ x) {
      return x && x.assessmentId === a.id && x.tagId === key;
    });
    return isScoreEntered(a, e) ? { score: Number(e.score), mod: normalizeScoreMod(e.score, e.mod) } : null;
  }
  function _quizSame(/** @type {QuizWant | null | undefined} */ x, /** @type {QuizWant | null | undefined} */ y) {
    return !!x && !!y && Number(x.score) === Number(y.score) && _modAndOwnTotal(x) === _modAndOwnTotal(y);
  }
  function _quizWritten(/** @type {string} */ cid, /** @type {string} */ aid) {
    return typeof QuizTries !== 'undefined' && QuizTries.written ? QuizTries.written(cid, aid) : {};
  }

  function quizConfirmPlan(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {QuizConfirmRow[]} */ rows) {
    var a = _piece(cid, aid);
    var plan = /** @type {QuizPlan} */ ({
      aid: aid,
      points: !!a && isPointsScored(a),
      cells: /** @type {object[]} */ ([]),
      students: 0,
      kept: 0,
      locked: 0,
      waiting: 0,
    });
    plan.replaced = 0;
    plan.marks = [];
    if (!a) return plan;
    var keys = scoreTagIds(a, cid);
    var written = _quizWritten(cid, aid);
    (rows || []).forEach(function (/** @type {QuizConfirmRow} */ row) {
      if (isScoreLocked(cid, row.sid, aid)) {
        plan.locked++;
        return;
      }
      var cells = plan.points
        ? row.points == null
          ? []
          : [
              {
                sid: row.sid,
                key: _QUIZ_POINTS_KEY,
                points: row.points,
                want: _quizWant(row),
              },
            ]
        : (row.levels || [])
            .filter(function (/** @type {QuizConfirmLevel} */ l) {
              return keys.indexOf(l.tagId) >= 0 && l.level >= 1 && l.level <= 4;
            })
            .map(function (/** @type {QuizConfirmLevel} */ l) {
              var mod = normalizeScoreMod(l.level, l.mod);
              var sugg = l.suggested == null ? l.level : l.suggested;
              return {
                sid: row.sid,
                key: l.tagId,
                level: l.level,
                mod: mod,
                want: { score: l.level, mod: mod, sugg: sugg },
              };
            });
      var mine = /** @type {QuizPlanCell[]} */ ([]);
      var already = cells.length > 0;
      cells.forEach(function (/** @type {QuizPlanCell} */ c) {
        var now = _quizCellNow(cid, a, c.sid, c.key);
        var rec = written[c.sid + '|' + c.key];
        var ours = _quizSame(rec, now);
        // Confirm's own score stands while the suggestion it was written from stands (a level the
        // teacher stepped before confirming stays stepped); a new suggestion replaces it.
        var moved = ours && _quizSuggMoved(rec, c.want.sugg, c.want.suggOutOf) && !_quizSame(now, c.want);
        if (!now) mine.push(c);
        else if (moved) {
          c.replaces = now;
          mine.push(c);
          plan.replaced++;
        } else if (!ours) plan.kept++;
        if (!ours || moved) already = false;
      });
      plan.waiting += row.waiting || 0;
      plan.cells = plan.cells.concat(mine);
      if (mine.length) plan.students++;
      if (!row.attemptId || !row.marked) return;
      var waits =
        !!row.waiting ||
        Object.keys(row.marked.questions || {}).some(function (q) {
          return row.marked.questions[q].result === 'waiting';
        });
      // Stored only beside a score it agrees with, or for a first Confirm with nothing waiting.
      var first = !row.prior && !waits;
      if (!mine.length && !first && !(already && !waits)) return;
      plan.marks.push({
        sid: row.sid,
        always: first || (already && !waits),
        mark: { attempt_id: row.attemptId, marked: row.marked },
        undo:
          row.prior && row.prior.attempt_id
            ? { attempt_id: row.prior.attempt_id, marked: row.prior.marked }
            : { attempt_id: row.attemptId, marked: null },
      });
    });
    plan.ask = _quizAsk(cid, a, plan);
    return plan;
  }

  /* What Confirm asks: { title, message, button }. */
  function _quizAsk(/** @type {string} */ cid, /** @type {FvAssessment} */ a, /** @type {QuizPlan} */ plan) {
    var n = plan.cells.length;
    var title = a.title || 'this quiz';
    var unit = plan.points ? ['score', 'scores', 'Score', 'Scores'] : ['level', 'levels', 'Level', 'Levels'];
    if (!n)
      return {
        title: 'Nothing to Confirm',
        message: plan.points
          ? 'Every student who sent this quiz already has a score on it, is waiting for a short answer to be assessed, or is marked Missing or Excused.'
          : 'Every suggested level is already set, is waiting for a short answer to be assessed, or is for a student marked Missing or Excused.',
        button: 'OK',
        none: true,
      };
    var held = typeof GradeState !== 'undefined' && GradeState.holds(getReturnSettings(cid));
    var parts = [
      'Confirm ' +
        _plural(n, unit[0], unit[1]) +
        ' for ' +
        _plural(plan.students, 'student', 'students') +
        ' on ' +
        title +
        (plan.replaced
          ? ', ' + (n === 1 ? 'replacing' : plan.replaced + ' of them replacing') + ' what you confirmed before?'
          : '?'),
      n === 1 ? 'It counts toward the student’s grade.' : 'They count toward each student’s grade.',
      held
        ? (n === 1 ? 'It stays a draft' : 'They stay drafts') + ' until you return ' + (n === 1 ? 'it.' : 'them.')
        : 'Students see ' + (n === 1 ? 'it' : 'them') + ' at once.',
    ];
    if (plan.kept)
      parts.push(
        (plan.points ? _plural(plan.kept, 'score', 'scores') : _plural(plan.kept, 'level', 'levels')) +
          ' you set on this piece ' +
          (plan.kept === 1 ? 'stays as it is.' : 'stay as they are.'),
      );
    if (plan.locked)
      parts.push(
        (plan.locked === 1 ? '1 student is' : plan.locked + ' students are') +
          ' marked Missing or Excused and left out.',
      );
    if (plan.waiting)
      parts.push(
        _plural(plan.waiting, 'student waits', 'students wait') +
          ' for a short answer to be assessed and ' +
          (plan.waiting === 1 ? 'is' : 'are') +
          ' left out.',
      );
    return {
      title: 'Confirm ' + _plural(n, unit[2], unit[3]),
      message: parts.join(' '),
      button: 'Confirm ' + _plural(n, unit[2], unit[3]),
    };
  }

  /* Confirm: the plan's cells, each looked at again just before it is
     written (still empty, or still what the earlier Confirm wrote). Answers
     { set, replaced, before, after, record, undoMarks } for undoConfirmQuiz. */
  function confirmQuiz(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {QuizPlan} */ plan) {
    var a = _piece(cid, aid);
    var record = _quizWritten(cid, aid);
    var done = /** @type {QuizDone} */ ({
      set: 0,
      replaced: 0,
      before: structuredClone(getScores(cid)),
      after: null,
      record: record,
    });
    done.undoMarks = [];
    if (!a) return done;
    var next = Object.assign({}, record);
    var wrote = /** @type {Record<string, boolean>} */ ({});
    (plan.cells || []).forEach(function (/** @type {QuizPlanCell} */ c) {
      if (isScoreLocked(cid, c.sid, aid)) return;
      var now = _quizCellNow(cid, a, c.sid, c.key);
      if (c.replaces ? !_quizSame(now, c.replaces) || !_quizSame(record[c.sid + '|' + c.key], now) : now) return;
      if (plan.points) setPoints(cid, c.sid, aid, c.points, c.want.outOf || null);
      else setLevel(cid, c.sid, aid, c.key, /** @type {number} */ (c.level), c.mod);
      next[c.sid + '|' + c.key] = c.want;
      wrote[c.sid] = true;
      done.set++;
      if (c.replaces) done.replaced++;
    });
    done.after = structuredClone(getScores(cid));
    var marks = (plan.marks || []).filter(function (/** @type {QuizPlanMark} */ m) {
      return m.always || wrote[m.sid];
    });
    done.undoMarks = marks.map(function (/** @type {QuizPlanMark} */ m) {
      return m.undo;
    });
    if (typeof QuizTries !== 'undefined') {
      if (QuizTries.setWritten) QuizTries.setWritten(cid, aid, next);
      QuizTries.confirm(
        cid,
        aid,
        marks.map(function (/** @type {QuizPlanMark} */ m) {
          return m.mark;
        }),
      );
    }
    return done;
  }

  /* Its Undo: exactly the cells Confirm set or replaced, the record of what
     Confirm wrote, and the marking before it. */
  function undoConfirmQuiz(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {QuizDone} */ done) {
    var out = undo(cid, done.before, /** @type {Record<string, FvScoreEntry[]>} */ (done.after));
    if (typeof QuizTries !== 'undefined') {
      if (QuizTries.setWritten) QuizTries.setWritten(cid, aid, done.record || {});
      QuizTries.confirm(cid, aid, done.undoMarks || []);
    }
    return out;
  }

  /* Return: the students in `studentIds` (one id or a list) are given
     their grade on `aid`, and the marks on their pages (S9-F1): data.js's
     returnWork is returnGrades, then each student is given the working
     Mark Up. Only drafts are returned; marks made since the last Return
     are given even on a grade already returned. Answers
     { returned, enrollment_ids, returned_at, marks_given,
     marks_enrollment_ids }. Every screen's Return comes here, so no Return
     leaves marks behind. */
  function returnTo(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string | string[]} */ studentIds) {
    // A student whose work is out for revision (S11), with nothing in or the
    // revision not graded yet, is not returned: the work already went back,
    // and what waits is the revision. Outside Demo Mode with the build
    // switch and Send Work on, no one is (revisionWorkState is null).
    var ids = (Array.isArray(studentIds) ? studentIds : [studentIds]).filter(function (sid) {
      return !heldForRevision(cid, sid, aid);
    });
    // Only where Mark Up can be on (Demo Mode, or a signed-in class the
    // server keeps rows for, with the build switch and Send Work on):
    // everywhere else Return is returnGrades exactly as it was.
    var marks =
      typeof returnWork === 'function' &&
      ((typeof isDemoMode === 'function' && isDemoMode()) ||
        (typeof studentWorkLive === 'function' && studentWorkLive(cid)));
    var out = marks && workOnInClass(cid) ? returnWork(cid, aid, ids) : returnGrades(cid, aid, ids);
    return _saved(cid, ids.length === 1 ? ids[0] : null, aid, 'return', out);
  }

  /* ── Revisions (S11) ───────────────────────────────────────────────
     Return for Revision and Take Back, for the desktop grader and the
     phone's. Each passes the data layer's writer (shared/data.js,
     "Revisions") what the screen gives, and answers its Promise. It is
     Demo Mode only: signed in the writer answers not_available and sends
     nothing, and no screen offers either while GraderWork.revisionsOnInClass
     is false. Return for Revision returns the work first (the grade and the
     marks), then asks for another try: `request` is { what_to_fix,
     revise_by, criterion_ids }; `key` is made once per press. The grade is
     always kept until the new version replaces it: Hide is not offered
     (Colin, Nov 11: "Take hide out and we'll work on it later."). */
  function returnForRevisionAction(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {Record<string, unknown>} */ request,
    /** @type {string} */ key,
  ) {
    var ask = Object.assign({}, request, { keep_grade: true });
    return _saved(cid, sid, aid, 'returnForRevision', returnForRevision(cid, sid, aid, ask, key));
  }

  /* Take Back: the request on `sid`'s piece is withdrawn. */
  function cancelRevisionAction(
    /** @type {string} */ cid,
    /** @type {string} */ sid,
    /** @type {string} */ aid,
    /** @type {string} */ requestId,
    /** @type {string} */ key,
  ) {
    return _saved(cid, sid, aid, 'cancelRevision', cancelRevision(cid, requestId, key));
  }

  /* What a revision makes of a piece, for the counts and the screens:
     'revising' (out for revision, nothing in yet), 'revised' (the revision
     is in, grading not started), 'grading' (the revision's grade is a
     draft), or null (no open request; always null outside Demo Mode or
     with the build switch or Send Work off). */
  function revisionStateOf(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    return typeof revisionWorkState === 'function' ? revisionWorkState(cid, sid, aid) : null;
  }

  /* A piece out for revision whose revision has not been graded yet: the
     work already went back, so no Return includes it. */
  function heldForRevision(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    var state = revisionStateOf(cid, sid, aid);
    return state === 'revising' || state === 'revised';
  }

  // The class's revisions show: Demo Mode, the build switch and Send Work.
  function revisionsOnInClass(/** @type {string} */ cid) {
    return typeof revisionsOn === 'function' && revisionsOn(cid);
  }

  /* GradeState.draftsIn and draftsReturned, less the pieces held for a revision and a quiz's students with an
     answer still to assess (QuizPiece.assessing): who a Return N Graded returns, and its N. */
  function _returnable(/** @type {string} */ cid, /** @type {string} */ aid) {
    const waits = window.QuizPiece ? window.QuizPiece.assessing(cid, aid) : {};
    return (/** @type {string} */ sid) => !heldForRevision(cid, sid, aid) && !waits[sid];
  }
  function draftsIn(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string[]} */ studentIds) {
    return GradeState.draftsIn(cid, aid, studentIds).filter(_returnable(cid, aid));
  }
  function draftsReturned(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string[]} */ studentIds) {
    return GradeState.draftsReturned(cid, aid, studentIds).filter(_returnable(cid, aid));
  }

  /* ── Student work: what is in, and the counts (S6-F3) ──────────────
     The one place the To Grade, To Return, Returned and Not In counts are
     worked out (window.GraderWork). The grader dialog's Show bar, the
     Assignments page, the gradebook's To Grade cells and the dashboard's
     To Grade cell all call GraderWork.workCounts or classWorkCounts, so
     they cannot disagree.

     Each student is in at most one of the four, in this order:
     - toreturn: the piece is a draft (GradeState.stateOf);
     - returned: the student has their grade (GradeState.stateOf);
     - tograde: work is in (sent, added by the teacher or handed in on
       paper) and grading has not started (studentWorkGradingStarted:
       a draft or returned grade or an Overall Comment);
     - notin: nothing is in and the piece is not Excused (Missing counts).
     An Excused student with nothing in is in none, only in All. To Grade
     and Not In exist only while workOn: the class's student page (the
     build switch) and Send Work are on and the piece's Students Send is not
     Nothing. Elsewhere both are 0 and the rest is as GradeState says.

     Counts are students, except To Grade on pair and group work: a pair or
     group still graded together is one piece of work to grade, so it
     counts once (the Dashboard board's "A group counts once"). Its members
     are all listed in ids.tograde. */
  /* The build switch and Send Work, both on for the class. */
  function workOnInClass(/** @type {string} */ cid) {
    if (!cid || typeof getReturnSettings !== 'function' || typeof getCourseSendWork !== 'function') return false;
    return !!getReturnSettings(cid).student_page && !!getCourseSendWork(cid).send_work;
  }

  /* ...and the piece takes work (Students Send is not Nothing). A DIBELS
     benchmark never does. */
  function workOn(/** @type {string} */ cid, /** @type {FvAssessment | null | undefined} */ a) {
    // A Draft takes no work until it's assigned: it is in no To Grade or Not In.
    if (!a || a.isDraft || isDibelsScored(a) || !workOnInClass(cid)) return false;
    return getAssessmentStudentWork(cid, a.id).students_send !== 'nothing';
  }

  /* Whether the teacher's screens show the piece's work: it takes work, or
     work is in for it (a student's from before Students Send was turned
     off, or the teacher's own Add Work, which needs neither switch nor the
     student page). To Grade and Not In still follow workOn alone: a piece
     that takes nothing has nobody "not in". */
  function workShown(/** @type {string} */ cid, /** @type {FvAssessment | null | undefined} */ a) {
    if (!a || isDibelsScored(a)) return false;
    return workOn(cid, a) || _piecesWithWork(cid)[a.id] === true;
  }

  /* ...and whether any piece of the class does. */
  function workShownInClass(/** @type {string} */ cid) {
    if (!cid) return false;
    if (workOnInClass(cid)) return true;
    var withWork = _piecesWithWork(cid);
    return (getAssessments(cid) || []).some(function (/** @type {FvAssessment} */ a) {
      return a && !isDibelsScored(a) && withWork[a.id] === true;
    });
  }

  /* { assessment id: true } for the pieces with work handed in. The screens
     ask for every card and row they draw, so the answer is kept beside the
     stored work it was worked out from, and nothing is copied. */
  /** @type {{ cid: string | null, stored: any, own: boolean, ids: Record<string, boolean> }} */
  var _withWork = { cid: null, stored: null, own: false, ids: {} };
  function _piecesWithWork(/** @type {string} */ cid) {
    // Demo Mode keeps the student page build behind its switch, as before:
    // its sample class holds sample work, and a visitor is not shown it.
    // Work the teacher adds there (Add Work for the Class, offered in every
    // class) is marked demo_added as it is written, and that alone shows.
    var own = typeof isDemoMode === 'function' && isDemoMode() && !getReturnSettings(cid).student_page;
    var stored = typeof peekStudentWork === 'function' ? peekStudentWork(cid) : null;
    if (!stored) return {};
    if (_withWork.cid !== cid || _withWork.stored !== stored || _withWork.own !== own) {
      var ids = /** @type {Record<string, boolean>} */ ({});
      (stored.submissions || []).forEach(
        function (/** @type {{ state?: string, assessment_id?: string, demo_added?: boolean }} */ s) {
          if (s && s.state === 'sent' && s.assessment_id && (!own || s.demo_added === true))
            ids[s.assessment_id] = true;
        },
      );
      _withWork = { cid: cid, stored: stored, own: own, ids: ids };
    }
    return _withWork.ids;
  }

  /* 'toreturn', 'returned', 'tograde', 'notin' or null, for one student. */
  function workStateOf(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string} */ sid) {
    // A revision first (S11): one sent in is work to grade again; one being
    // graded waits to be returned; one asked for and not in yet is neither:
    // the work went back to the student, its grade kept (Returned).
    var revision = revisionStateOf(cid, sid, aid);
    if (revision === 'revising') return 'returned';
    if (revision === 'revised') return 'tograde';
    if (revision === 'grading') return 'toreturn';
    var state = GradeState.stateOf(cid, sid, aid);
    // A quiz is To Grade while an answer waits, even over a draft or returned grade (shared/grader-quiz.js, G6).
    const quiz = window.GraderQuiz ? window.GraderQuiz.work(cid, aid) : null;
    if (quiz && quiz.waiting[sid]) return 'tograde';
    if (state === GradeState.RETURNED) return 'returned';
    if (state === GradeState.DRAFT) return 'toreturn';
    if (quiz) return null;
    if (!workOn(cid, _piece(cid, aid))) return null;
    if (getStudentSubmission(cid, sid, aid)) return studentWorkGradingStarted(cid, sid, aid) ? null : 'tograde';
    var status = getAssignmentStatus(cid, sid, aid);
    // One per Group (S12-F2): a group-mate's work is the group's. A member
    // marked Missing or Excused is left out, as group grading leaves them.
    if (_groupIn(cid, sid, aid)) {
      if (status === 'NS' || status === 'EXC') return null;
      return studentWorkGradingStarted(cid, sid, aid) ? null : 'tograde';
    }
    return status === 'EXC' ? null : 'notin';
  }

  // Work is in for `sid` through their group on a One per Group piece.
  function _groupIn(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    return typeof groupWorkIn === 'function' && groupWorkIn(cid, sid, aid);
  }
  // The submissions that make up `sid`'s work: the group's, or their own.
  function _workOf(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    if (typeof getGroupSubmissions === 'function') return getGroupSubmissions(cid, sid, aid);
    var own = getStudentSubmission(cid, sid, aid);
    return own ? [own] : [];
  }

  /* The four counts and All for `aid`, over `studentIds` (the whole class,
     last-name order, when left out):
     { tograde, toreturn, returned, notin, all, ids: { tograde, toreturn,
       returned, notin } }, each list in the order given. */
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string[]} [studentIds]
   */
  function workCounts(cid, aid, studentIds) {
    var ids = studentIds
      ? studentIds.slice()
      : sortStudents(getStudents(cid) || [], 'lastName').map(function (/** @type {FvStudent} */ s) {
          return s.id;
        });
    /** @type {Record<string, string[]>} */ var lists = { tograde: [], toreturn: [], returned: [], notin: [] };
    ids.forEach(function (/** @type {string} */ sid) {
      var k = workStateOf(cid, aid, sid);
      if (k) lists[k].push(sid);
    });
    // A pair or group still graded together counts once in To Grade.
    var units = lists.tograde.length ? groupGradingUnits(cid, _piece(cid, aid), ids) : null;
    var tograde = lists.tograde.length;
    var groups = 0;
    if (units) {
      var waiting = units.filter(function (u) {
        return (u.linked || [u.sid]).some(function (/** @type {string} */ sid) {
          return lists.tograde.indexOf(sid) >= 0;
        });
      });
      tograde = waiting.length;
      groups = waiting.filter(function (u) {
        return !!u.linked;
      }).length;
    }
    // When the longest-waiting work to grade came in (an ISO time), or null.
    var oldest = /** @type {string | null} */ (null);
    lists.tograde.forEach(function (sid) {
      _workOf(cid, sid, aid).forEach(function (sub) {
        var at = sub && (sub.sent_at || sub.created_at);
        if (at && (!oldest || at < oldest)) oldest = at;
      });
    });
    // Of the To Grade, the revisions sent in (S11): the dashboard's "1 Revised".
    var revised = lists.tograde.filter(function (sid) {
      return revisionStateOf(cid, sid, aid) === 'revised';
    }).length;
    return {
      tograde: tograde,
      toreturn: lists.toreturn.length,
      returned: lists.returned.length,
      notin: lists.notin.length,
      all: ids.length,
      groups: groups,
      revised: revised,
      oldest: oldest,
      ids: lists,
    };
  }

  /* Submitted (the Assignments page's Show bar): those of `studentIds`
     whose work is in on `aid`, in the order given: their own (sent, added
     by the teacher or handed in on paper), or on a One per Group piece a
     group-mate's, less a member marked Missing or Excused, as To Grade
     leaves them. In any grade state: work graded or returned is still in.
     None on a DIBELS benchmark. The page asks for every card it draws, so
     this reads the class's index of work and copies none of it. */
  function workInIds(/** @type {string} */ cid, /** @type {string} */ aid, /** @type {string[]} */ studentIds) {
    var a = _piece(cid, aid);
    if (!a || isDibelsScored(a)) return [];
    var sent = /** @type {Record<string, boolean>} */ ({});
    _workSentIn(cid, 'piece', aid).forEach(function (/** @type {{ enrollment_id: string }} */ s) {
      sent[s.enrollment_id] = true;
    });
    if (!Object.keys(sent).length) return [];
    return studentIds.filter(function (/** @type {string} */ sid) {
      if (sent[sid]) return true;
      var group = getStudentWorkGroup(cid, sid, aid);
      var mateSent = group
        ? group.members.some(function (m) {
            return sent[m];
          })
        : false;
      if (!mateSent) return false;
      var status = getAssignmentStatus(cid, sid, aid);
      return status !== 'NS' && status !== 'EXC';
    });
  }

  /* The class's totals over every piece (or the pieces in `aids`):
     { tograde, toreturn, notin, groups, oldest, pieces: [{ aid, tograde,
     toreturn, notin }] } (only pieces with one of them), for the
     gradebook's bar and the dashboard's To Grade cell. groups: how many of
     the To Grade are pairs or groups; oldest: when the longest-waiting work
     came in. To Grade is 0 in a class whose work is off. */
  /**
   * @param {string} cid
   * @param {string[]} [studentIds]
   * @param {string[]} [aids]
   */
  function classWorkCounts(cid, studentIds, aids) {
    var out = {
      tograde: 0,
      toreturn: 0,
      notin: 0,
      groups: 0,
      revised: 0,
      oldest: /** @type {string | null} */ (null),
      pieces: /** @type {object[]} */ ([]),
    };
    (getAssessments(cid) || []).forEach(function (/** @type {FvAssessment} */ a) {
      if (!a || !a.id || isDibelsScored(a)) return;
      if (aids && aids.indexOf(a.id) < 0) return;
      var c = workCounts(cid, a.id, studentIds);
      out.tograde += c.tograde;
      out.toreturn += c.toreturn;
      out.notin += c.notin;
      out.groups += c.groups;
      out.revised += c.revised;
      if (c.oldest && (!out.oldest || c.oldest < out.oldest)) out.oldest = c.oldest;
      if (c.tograde || c.toreturn || c.notin)
        out.pieces.push({ aid: a.id, tograde: c.tograde, toreturn: c.toreturn, notin: c.notin });
    });
    return out;
  }

  /* How many grades on the class's pieces were returned in the 7 days to
     `today` (the class's own date when left out): the dashboard's "27
     Returned This Week". A student's grade on a piece counts once. */
  function _dayOf(/** @type {string} */ cid, /** @type {string} */ at) {
    if (typeof courseDayOf === 'function') return courseDayOf(cid, at);
    return String(at).slice(0, 10);
  }

  /**
   * @param {string} cid
   * @param {string} [today]
   */
  function returnedThisWeek(cid, today) {
    var day = today || courseToday(cid);
    var since = new Date(Date.parse(day) - 6 * 86400000).toISOString().slice(0, 10);
    var n = 0;
    var students = getStudents(cid) || [];
    (getAssessments(cid) || []).forEach(function (/** @type {FvAssessment} */ a) {
      if (!a || !a.id || isDibelsScored(a)) return;
      students.forEach(function (/** @type {FvStudent} */ st) {
        if (GradeState.stateOf(cid, st.id, a.id) !== GradeState.RETURNED) return;
        var row = typeof getGradeReturn === 'function' ? getGradeReturn(cid, st.id, a.id) : null;
        // The day it was returned in the class's timezone, as `day` is: a return
        // made after 4 pm in Vancouver is already tomorrow in UTC.
        var on = row && row.returned_at ? _dayOf(cid, row.returned_at) : '';
        if (on && on >= since && on <= day) n++;
      });
    });
    return n;
  }

  /* The other students on `aid` whose work holds a page that is the same
     photo as one of `sid`'s, byte for byte (the page's sha256): the
     "Same photo as" note. Only an exact match; a photo of the same page
     taken twice is not one. In the order given (the class's last-name
     order when left out). */
  /**
   * @param {string} cid
   * @param {string} aid
   * @param {string} sid
   * @param {string[]} [studentIds]
   */
  function samePhotoAs(cid, aid, sid, studentIds) {
    var hashes = /** @type {Record<string, boolean>} */ ({});
    _workOf(cid, sid, aid).forEach(function (mine) {
      ((mine && mine.files) || []).forEach(function (/** @type {{ sha256?: string }} */ f) {
        if (f && f.sha256) hashes[f.sha256] = true;
      });
    });
    if (!Object.keys(hashes).length) return [];
    var ids = studentIds
      ? studentIds
      : sortStudents(getStudents(cid) || [], 'lastName').map(function (/** @type {FvStudent} */ s) {
          return s.id;
        });
    // The group's own pages are the same photos by design (S12-F2).
    var mates = /** @type {Record<string, boolean>} */ ({});
    var group = typeof getStudentWorkGroup === 'function' ? getStudentWorkGroup(cid, sid, aid) : null;
    ((group && group.members) || []).forEach(function (m) {
      mates[m] = true;
    });
    return ids.filter(function (/** @type {string} */ other) {
      if (other === sid || mates[other]) return false;
      var sub = getStudentSubmission(cid, other, aid);
      return ((sub && sub.files) || []).some(function (/** @type {{ sha256?: string }} */ f) {
        return f && f.sha256 && hashes[f.sha256];
      });
    });
  }

  /* Unsubmit (was Delete Work, Colin's ruling 87; renamed Nov 17 2026):
     one student's work on `aid` and its photos go for good, and the piece
     is back to not handed in. Grades and comments stay. A Promise of
     data.js deleteStudentWork's answer. */
  function deleteWork(/** @type {string} */ cid, /** @type {string} */ sid, /** @type {string} */ aid) {
    return deleteStudentWork(cid, sid, aid);
  }

  // "she", "he", "they" from the student's pronouns, or null.
  function _pronoun(/** @type {{ pronouns?: string } | null | undefined} */ st) {
    var p = String((st && st.pronouns) || '')
      .toLowerCase()
      .trim();
    if (/^she\b/.test(p)) return { subj: 'she', poss: 'Her' };
    if (/^he\b/.test(p)) return { subj: 'he', poss: 'His' };
    if (/^they\b/.test(p)) return { subj: 'they', poss: 'Their' };
    return null;
  }

  /* What Unsubmit asks, on the desktop grader and the phone's card alike:
     { title, message, danger }. Photos or links go for good, and it says
     so (ruling 102, item 9). Work handed in on paper, or with no pages
     left, loses only the handed-in mark, so it asks lightly. */
  function unsubmitAsk(
    /** @type {FvAssessment | null | undefined} */ a,
    /** @type {FvStudent} */ st,
    /** @type {{ files?: any[], links?: any[] } | null | undefined} */ sub,
  ) {
    var files = (sub && sub.files) || [];
    var links = ((sub && sub.links) || []).length;
    var first = displayNameFirst(st);
    var piece = (a && a.title) || 'this work';
    var p = _pronoun(st);
    var who = p ? p.subj : first;
    var stays = (p ? p.poss : first + '’s') + ' grade and your comments stay.';
    var title = 'Unsubmit ' + first + '’s Work?';
    if (!files.length && !links)
      return {
        title: title,
        message:
          first + '’s work on ' + piece + ' goes back to not handed in, and ' + who + ' can send it again. ' + stays,
        danger: false,
      };
    if (!files.length)
      return {
        title: title,
        message:
          (links === 1 ? 'The link' : 'The ' + links + ' links') +
          ' you added for ' +
          first +
          ' on ' +
          piece +
          (links === 1 ? ' is' : ' are') +
          ' deleted, and ' +
          who +
          ' can send work again. ' +
          stays,
        danger: true,
      };
    var theirs = files.filter(function (/** @type {{ added_by?: string }} */ f) {
      return f.added_by !== 'teacher';
    }).length;
    var yours = files.length - theirs;
    var photos = function (/** @type {number} */ n) {
      return n + (n === 1 ? ' photo' : ' photos');
    };
    var what = theirs
      ? first +
        '’s ' +
        photos(theirs) +
        (yours ? (yours === 1 ? ' and the page you added' : ' and the ' + yours + ' pages you added') : '')
      : 'The ' + (yours === 1 ? 'page' : yours + ' pages') + ' you added for ' + first;
    return {
      title: title,
      message:
        what +
        (theirs ? ' for ' : ' on ') +
        piece +
        (files.length === 1 ? ' is' : ' are') +
        ' deleted, and ' +
        who +
        ' can send it again. ' +
        stays +
        ' Deleted photos can’t come back.',
      danger: true,
    };
  }

  /* Grade From Paper's Set Logan To (S6-F2), for the desktop grader and the
     phone's not-in card: every criterion (or competency) `sid` has no level
     for on `aid` is set to `level`, as Set Everyone To does for a class,
     and the work is recorded as handed in on paper (markStudentWorkOnPaper).
     Nothing is set on points or Complete/Incomplete work, or for a student
     marked Missing or Excused. Answers { set, paper }: how many levels were
     written, and the Promise of markStudentWorkOnPaper's answer. */
  function setToFromPaper(
    /** @type {string} */ cid,
    /** @type {string} */ aid,
    /** @type {string} */ sid,
    /** @type {number} */ level,
  ) {
    var a = _piece(cid, aid);
    var none = { set: 0, paper: Promise.resolve({ result: 'not_set', marked: 0, submissions: [] }) };
    if (!a || !(level >= 1 && level <= 4) || isPointsScored(a) || isCompletionScored(a) || isDibelsScored(a))
      return none;
    if (isScoreLocked(cid, sid, aid)) return none;
    var groups;
    if (a.rubricId) {
      var rubric = getRubricById(cid, a.rubricId);
      groups = rubric ? (rubric.criteria || []).map(rubricCriterionScoreKeys) : [];
    } else {
      groups = scoreTagIds(a, cid).map(function (/** @type {string} */ tid) {
        return [tid];
      });
    }
    var entries = (getScores(cid)[sid] || []).filter(function (/** @type {FvScoreEntry} */ e) {
      return e && e.assessmentId === aid;
    });
    var set = 0;
    groups.forEach(function (/** @type {string[]} */ keys) {
      var scored = keys.some(function (/** @type {string} */ k) {
        return isScoreEntered(
          a,
          entries.find(function (/** @type {FvScoreEntry} */ e) {
            return e.tagId === k;
          }),
        );
      });
      if (scored) return;
      keys.forEach(function (/** @type {string} */ k) {
        setLevel(cid, sid, aid, k, level);
        set++;
      });
    });
    return { set: set, paper: markStudentWorkOnPaper(cid, aid, [sid]) };
  }

  /* ── The Return area (S11-T1) ───────────────────────────────────
     What the place beside Return says for one student's piece, worked out
     once for both layouts: the desktop grader's row above its footer
     (teacher/page-assignments.js, _graderReturnHtml) and the phone's bar
     under its cards (teacher-mobile/tab-grade.js, _returnBarOwn). Each
     draws it its own way. `ids` are the students its Return returns (a
     group's linked members, or the one student); `opts.marks`: marks made
     since the last Return wait for one too (S9-F1; the desktop asks).
     Answers null (nothing to draw: no student page, a DIBELS benchmark, a
     class that returns as soon as it saves with nothing waiting, or a
     status with nothing in), or one of:
       { kind: 'empty' }     Return, greyed out: nothing graded yet
       { kind: 'returned', returnedAt }
       { kind: 'marks' }     Draft: Marks saved. Not returned yet.
       { kind: 'draft', given }  Draft: Saved. Not returned yet; `given` is
         { returnedAt } when the student still sees a grade returned before. */
  /* With `opts.revisions` (a layout that draws them) and the class's
     revisions on (S11, Demo Mode, the build switch and Send Work), for one
     student's own piece (not a group's):
       { kind: 'revising', revision }  out for revision, nothing in: no
         Return; `revision` is getRevisionRequest's row (Take Back);
       { kind: 'revised', revision }   the revision is in, not graded yet:
         Return greyed out, as with nothing graded;
       any kind above with `revision` while the revision's grade is a draft;
       any kind above, or { kind: 'none' } where nothing else would show,
         with `revise: true`: Return for Revision is offered. */
  /**
   * @param {string} cid
   * @param {FvAssessment | null | undefined} a
   * @param {string} sid
   * @param {string[]} ids
   * @param {{ revisions?: boolean, marks?: boolean }} [opts]
   */
  function returnArea(cid, a, sid, ids, opts) {
    if (!a || isDibelsScored(a) || typeof getReturnSettings !== 'function') return null;
    var own = ids.length === 1 && ids[0] === sid;
    if (!own || !(opts && opts.revisions) || !revisionsOnInClass(cid)) return _returnAreaOf(cid, a, sid, ids, opts);
    var state = revisionStateOf(cid, sid, a.id);
    var request = state ? getRevisionRequest(cid, sid, a.id) : null;
    if (state === 'revising' || state === 'revised') return { kind: state, revision: request };
    var out = _returnAreaOf(cid, a, sid, ids, opts);
    if (state === 'grading') return Object.assign(out || { kind: 'empty' }, { revision: request });
    // A status with nothing in has nothing to return or revise.
    if (!out && getAssignmentStatus(cid, sid, a.id)) return null;
    return Object.assign(out || { kind: 'none' }, { revise: true });
  }

  function _returnAreaOf(
    /** @type {string} */ cid,
    /** @type {FvAssessment} */ a,
    /** @type {string} */ sid,
    /** @type {string[]} */ ids,
    /** @type {{ revisions?: boolean, marks?: boolean } | undefined} */ opts,
  ) {
    var klass = getReturnSettings(cid);
    if (!klass.student_page) return null;
    // A Missing or Excused piece is never a draft (GradeState.stateOf).
    var waiting = GradeState.draftsIn(cid, a.id, ids).map(function (/** @type {string} */ id) {
      return getGradeReturn(cid, id, a.id);
    });
    // As Soon As I Save: nothing waits, so there is nothing to return.
    if (!waiting.length && !GradeState.holds(klass)) return null;
    var state = GradeState.stateOf(cid, sid, a.id);
    if (!waiting.length) {
      var marks =
        opts &&
        opts.marks &&
        typeof studentMarkupWaiting === 'function' &&
        state === GradeState.RETURNED &&
        ids.some(function (/** @type {string} */ id) {
          return studentMarkupWaiting(cid, id, a.id);
        });
      if (marks) return { kind: 'marks' };
      if (state !== GradeState.RETURNED) {
        // Missing, Excused or Late with nothing in: there is nothing to return.
        return getAssignmentStatus(cid, sid, a.id) ? null : { kind: 'empty' };
      }
      var row = getGradeReturn(cid, sid, a.id);
      return { kind: 'returned', returnedAt: (row && row.returned_at) || null };
    }
    // The grade the student was given before this change, if there was one.
    var given = waiting.find(function (/** @type {{ returned_copy?: unknown, returned_at?: string } | null} */ r) {
      return r && r.returned_copy;
    });
    return { kind: 'draft', given: given ? { returnedAt: given.returned_at || null } : null };
  }

  /* Reads, and Unsubmit, which writes no grade, so they sit apart from
     the grade actions (tests/grader.test.js holds Grader to those). */
  window.GraderWork = {
    returnArea: returnArea,
    revisionsOnInClass: revisionsOnInClass,
    revisionStateOf: revisionStateOf,
    heldForRevision: heldForRevision,
    draftsIn: draftsIn,
    draftsReturned: draftsReturned,
    workOnInClass: workOnInClass,
    workOn: workOn,
    workShown: workShown,
    workShownInClass: workShownInClass,
    workStateOf: workStateOf,
    workCounts: workCounts,
    workInIds: workInIds,
    classWorkCounts: classWorkCounts,
    returnedThisWeek: returnedThisWeek,
    samePhotoAs: samePhotoAs,
    setToFromPaper: setToFromPaper,
    deleteWork: deleteWork,
    unsubmitAsk: unsubmitAsk,
    quizConfirmPlan: quizConfirmPlan,
  };

  return {
    setLevel: setLevel,
    setPlusMinus: setPlusMinus,
    setPoints: setPoints,
    setMark: setMark,
    setStatus: setStatus,
    setTick: setTick,
    setCriterionComment: setCriterionComment,
    setCriterionOwn: setCriterionOwn,
    setWentBeyond: setWentBeyond,
    setCompetencyComment: setCompetencyComment,
    setOverallComment: setOverallComment,
    setDibels: setDibels,
    gradeSeparately: gradeSeparately,
    backToGroupGrade: backToGroupGrade,
    apartOnRow: apartOnRow,
    gradeRowIndividually: gradeRowIndividually,
    // The gradebook and Class Results (S1-T1)
    typeLevel: typeLevel,
    typePlusMinus: typePlusMinus,
    clearScore: clearScore,
    clearScoreOnServer: clearScoreOnServer,
    undoCell: undoCell,
    markBlankCells: markBlankCells,
    undoMarkBlankCells: undoMarkBlankCells,
    markStudentCells: markStudentCells,
    undoMarkStudentCells: undoMarkStudentCells,
    deleteAssessmentScores: deleteAssessmentScores,
    deleteAssessmentStatuses: deleteAssessmentStatuses,
    // The Assignments page (S1-T3)
    undoMissing: undoMissing,
    carryOverall: carryOverall,
    moveToRubric: moveToRubric,
    setReportNote: setReportNote,
    // The phone's Grade tab (S1-T2)
    setLevelOnPhone: setLevelOnPhone,
    setPlusMinusOnPhone: setPlusMinusOnPhone,
    undoOnPhone: undoOnPhone,
    undo: undo,
    // Quizzes (Q4)
    confirmQuiz: confirmQuiz,
    undoConfirmQuiz: undoConfirmQuiz,
    returnGrades: returnTo,
    // Revisions (S11)
    returnForRevision: returnForRevisionAction,
    cancelRevision: cancelRevisionAction,
  };
})();

window.Grader = Grader; // bridge until the classic files that read it import it
