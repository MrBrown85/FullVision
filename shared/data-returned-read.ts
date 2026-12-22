// @ts-check
/* data-returned-read.ts — Draft and Returned: what students have been shown, and Preview as Student's today.
   Moved from shared/data.ts with scripts/split/cut-module.mjs, as text, unchanged (docs/plans/data-split-map.md). */
import { isDibelsScored } from './constants.ts';
import { _plainObject } from './data-utilities.ts';
import { _gradeCopyEntries, _gradeReturnsLoaded } from './data-server-rows.ts';
import { _assessmentById } from './data-lookups.ts';

// Student Migration (part) is in shared/data-shape-upgrades.js.

/* ── Draft and Returned (S0-F2) ──────────────────────────────────────────
   Every grade is Draft or Returned (docs/plans/student-page-build-plan.md
   1.2). The rule is shared/grade-state.js; this block keeps its rows beside
   the scores and runs it on every score write, so any screen's save follows
   it, in Demo Mode and offline too.

   The rows: { assessmentId: { studentId: row } } in the cache
   (gradeReturns) and in localStorage under gb-grade-returns-<cid>. A row is
   the server's grade_return row with nulls left out: { is_draft,
   returned_at, returned_copy, previous_copy, updated_at, seen_at }, the
   shape the server's list of a class's rows will come in.

   Rows are kept only while the class's student page is on (the build
   switch, courseConfig.student_page_enabled). With it off nothing is kept:
   a grade is Returned as soon as it is saved, as it always was.

   Every score writer calls _gradeBefore before it saves and _gradeAfter
   once the save is done: the one-cell writers that save the scores
   themselves (_upsertScoreOne, _saveRubricCriterionNote,
   _saveTagCommentOne, _saveScoreCommentOne), saveScores (fills, clears,
   undo, group copies), and the two tick writers. _gradeBefore reads the
   grades as they were from the saved copy; _gradeAfter compares cell by
   cell and runs the rule on each cell that changed. A one-cell writer
   whose saved copy is this tab's own compares its own cell only, from the
   entries it held before the write (_savedScoresAreMine). Neither can stop or
   reorder a save: both read the switch from the class's settings before
   anything else, touch GradeState only when it is on, and catch and report
   a failure (_gradeStateFailed). Loads, re-keys, withdrawing a student and
   moveRubricScores do not grade, and do not run the rule.

   THE SERVER (S0-W1). The database keeps the same rows by triggers
   (migrations/2026110902_grade_return.sql). For a signed-in teacher:
   1. The two settings are the server's. They come on the course row with
      the class (_applyBundleCourseConfig), and the switch counts only once
      the server has said it is on (_serverSaysStudentPage): a value this
      device merely holds (a restored backup, a copied class, an old saved
      copy's settings object) shows nothing and sends nothing.
   2. They are sent ONLY by the actions that change them, through
      saveReturnSettings: the Return Grades choice, the build switch, and a
      class made on this device going up with the choice it was made with
      (Duplicate Class). saveCourseConfig never sends either, and cannot
      change either for a class the server has: any other settings save
      from a device holding an old copy would otherwise put the old choice
      back, and the server returns every waiting draft when a class stops
      holding. An update_course that carries either beside another setting
      has them taken out as it is sent (_onlyOwnReturnSettings).
   3. A change that STARTS a class holding grades (the switch turned on,
      When I Return Them chosen) is made on the server first, with the
      teacher waiting, and on this device only when the server has
      answered: a grade can then never be saved as a draft here and
      returned there. A change that stops it is made here at once and
      queued: both sides return what waits (the server by a trigger in that
      update_course, this device in _returnSettingsSaved) and no return is
      sent.
   4. The rows are the server's too: list_course_grade_returns, read when
      the class loads, after a change from another device (both in
      _doInitData) and once this device's own grade writes, Return or
      setting change have landed (_refreshGradeReturnsSoon). The read is
      made only for a class whose student page is on.
   5. Between a save here and that read, the row is the one the rule in
      shared/grade-state.js gives (_gradeRule): the same rule the triggers
      keep, held to them by one file of cases. Rows read from the server
      are never put over a newer change made here (_fetchGradeReturns).
   6. Return is queued for the server (_sendReturns), a call for each
      student, under the cell's outbox key so it follows that cell's score
      writes; the outbox also holds it behind any queued write to the whole
      student or the whole piece of work (shared/offline-queue.js).
   7. A write of any of these that the server refuses leaves this device
      and the server apart: the class's settings and rows are read again,
      and that read is retried until it works (_convergeOnServer). The same
      after an ask of the server that fails or is not answered (a change
      that starts holding, the count of drafts): the server may have made
      the change and only the answer been lost.
   A signed-in class that holds grades has rows that are NOT LOADED until
   _loadGradeReturns has run for it this session, which is not the same as
   none: getReturnedScores throws, so no draft is ever counted as returned.
   The class move (_migrateCourseDataLocalToCanonical) replays saveScores
   and must not run the rule while it does (_movingClass). */
export var _returnedSets: Record<
  string,
  {
    working: Record<string, FvScoreEntry[]>;
    slot: B20GradeRows | undefined;
    set: Record<string, import('./calc.ts').Score[]>;
  }
> = {}; // cid → { working, slot, set }: the returned set for one working copy and one set of rows
export var _gradeReturnsLoadedFor = {}; // cid → true once _loadGradeReturns has run for the class
// cid → true once the class's rows have been read from the server in this session (or since its
// student page was turned on): a load that is not the first is redrawn by its own caller.
export var _gradeReturnsReadThisSession = {};
export var _gradeReturnsStale = {}; // cid → true when the rows must be read again whatever the class's version says
export var _movingClass = false; // a class is being moved to its server id: its scores are replayed, not graded
export var _serverStudentPage: Record<string, boolean | undefined> = {}; // cid → what the server last said of the class's switch (see _serverSaysStudentPage)
export var START_HOLDING_WAIT_MS = 3000; // how long a change that needs the server waits for unsent writes to go first
export var RETURN_SETTINGS_ASK_MS = 15000; // how long an ask of the server (a change that starts holding, the count) waits for its answer

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.
/* This device changed a grade, returned one or changed how the class
   returns them. Once those writes have landed and the teacher has paused
   (_waitForQuietCourse), the rows are read again, so what this device
   worked out by the rule gives way to what the server holds: its times, a
   grade marked Updated because the student had opened it, and anything
   another writer did. One read for a burst of grading, however long. A
   read that fails is a class load that failed: the rows are marked to be
   read again, the sync dot says the class could not be loaded, and the
   load is retried until it works (_courseLoadFailed). */
export var _gradeReturnsRefresh: Record<string, { again?: boolean; running?: boolean }> = {}; // cid → { again, running }

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.
/* Each Return this device has made and not yet heard back about: the row as
   it was (a draft) and as the Return left it. In memory only: after a
   reload the class's rows are read from the server, which is the truth. */
export var _returnedHere = {}; // 'cid:aid:sid' → { was, now }

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.

/* The class's scores as students have been given them, in the shape of
   getScores: the working entries where nothing is a draft, the returned
   grade where a draft sits on a returned grade, nothing where a grade was
   never returned (GradeState.returnedScores). That is all it decides:
   calc.js reads both sets by one set of rules (what a piece measures now,
   Missing and Excused, same-date order), and statuses are not here.
   A class that does not hold grades (the student page off, or As Soon As I
   Save) has no draft by rule: this is getScores' own object. So it is in a
   class that holds grades with no draft waiting. A class that holds grades
   whose rows are not loaded throws: "not loaded" must never read as "every
   grade returned" (calc.js then works out no grade).
   Always a plain object with a list for every student in it, an empty one
   when nothing of theirs is returned: calc.js takes nothing else, and
   fails closed for the whole class on anything else.
   Built once for each working copy and each set of rows; any save of the
   class's data has it built again. Checklist ticks are not in it
   (getScores holds none); the returned ticks are kept in each row's
   returned_copy for a reader to come (S2).
   It is set on window, not declared: calc.js looks for it by name and fails
   closed when it is gone, which its tests prove by taking it away or putting
   their own in its place; a declared function could be neither. This file
   too calls it through window, so their stub reaches it (rules.mjs, TEST_SEAMS). */
/* The code on the error getReturnedScores throws when a class that holds
   grades has not loaded its Draft and Returned rows: the one refusal a page
   waits out (ReportScores.ready). Any other error is a fault. */
export var RETURNED_NOT_LOADED = 'RETURNED_NOT_LOADED';
export const getReturnedScores: (cid: string) => Record<string, import('./calc.ts').Score[]> | null =
  function readReturnedScores(cid): Record<string, import('./calc.ts').Score[]> | null {
    // Preview as Student only (withStudentsToday): work dated after the class's today is left out.
    var seen = _studentsTodayScope;
    if (seen && seen.cid === cid) {
      _studentsTodayScope = null;
      var all: Record<string, import('./calc.ts').Score[]> | null;
      try {
        all = readReturnedScores(cid);
      } finally {
        _studentsTodayScope = seen;
      }
      var shown: Record<string, import('./calc.ts').Score[]> = {};
      Object.keys(all!).forEach(function (sid) {
        shown[sid] = (all![sid] || []).filter(function (e) {
          return !(e && (seen as NonNullable<typeof seen>).later[e.assessmentId]);
        });
      });
      return shown;
    }
    // Revisions (S11): inside getRevisionFirstCell only, one student's piece
    // is read as its first version's grade. Never kept; every other call is
    // as below.
    var first = _firstVersionScope;
    if (first && first.cid === cid) {
      _firstVersionScope = null;
      var base;
      try {
        base = readReturnedScores(cid);
      } finally {
        _firstVersionScope = first;
      }
      var scoped: Record<string, import('./calc.ts').Score[]> = Object.assign({}, base!);
      scoped[first.sid] = (base![first.sid] || [])
        .filter(function (e) {
          return !(e && e.assessmentId === (first as NonNullable<typeof first>).aid);
        })
        .concat(first.entries as import('./calc.ts').Score[]);
      return scoped;
    }
    var working = getScores(cid) || {};
    var kept = _returnedSets[cid];
    if (kept && kept.working === working && kept.slot === _cache.gradeReturns[cid]) return kept.set;
    var set = working;
    var klass = getReturnSettings(cid);
    if (klass.student_page && GradeState.holds(klass)) {
      if (!_gradeReturnsLoaded(cid)) {
        // Marked (code RETURNED_NOT_LOADED) so a page can tell this refusal from a fault: ReportScores.ready.
        var notLoaded = new Error(
          'This class holds grades until they are returned, and which of its grades are returned has not loaded. ' +
            'No returned grade was worked out, so no draft is shown.',
        ) as Error & { code?: string };
        notLoaded.code = RETURNED_NOT_LOADED;
        throw notLoaded;
      }
      // A DIBELS benchmark has no returned grade: any row for one is passed
      // over, so its entries are the working copy's.
      var rows: B20GradeRows = {};
      var every = getGradeReturns(cid);
      Object.keys(every).forEach(function (aid) {
        if (!isDibelsScored(_assessmentById(cid, aid))) rows[aid] = every[aid];
      });
      var anyDraft = Object.keys(rows).some(function (aid) {
        return Object.keys(rows[aid] || {}).some(function (sid) {
          return GradeState.waits(rows[aid][sid]);
        });
      });
      if (anyDraft) {
        set = GradeState.returnedScores(working, rows, function (sid: string, aid: string, copy, own) {
          return _gradeCopyEntries(cid, sid, aid, copy, own, working);
        });
      }
    }
    // A working copy that is not a plain object of lists (a damaged saved
    // copy) is given as one: a student with no list has no grades.
    var plain = _plainObject(set) && Object.getPrototypeOf(set) === Object.prototype;
    var lists =
      plain &&
      Object.keys(set).every(function (sid) {
        return Array.isArray(set[sid]);
      });
    if (!lists) {
      var tidy: Record<string, import('./calc.ts').Score[]> = {};
      Object.keys(_plainObject(set) ? set : {}).forEach(function (sid) {
        tidy[sid] = Array.isArray(set[sid]) ? set[sid] : [];
      });
      set = tidy;
    }
    _returnedSets[cid] = { working: working, slot: _cache.gradeReturns[cid], set: set };
    return set;
  };

/* The Advanced Rubric ticks one student has been given on one piece: the
   returned set's ticks, which getReturnedScores leaves out (getScores holds
   none). The rule is GradeState.returnedCheckIds. A class that holds
   grades whose rows have not loaded throws, as getReturnedScores does; a
   DIBELS benchmark has no ticks to hold, so it gives the working ones; in
   any other class this is getRubricCheckIds. Set on window for the same
   reason as getReturnedScores. (S2-F1) */
export const getReturnedRubricCheckIds = function readReturnedRubricCheckIds(cid: string, sid: string, aid: string) {
  window.getReturnedScores(cid);
  var working = getRubricCheckIds(cid, sid, aid);
  if (isDibelsScored(_assessmentById(cid, aid))) return working;
  var klass = getReturnSettings(cid);
  var holds = klass.student_page && GradeState.holds(klass);
  return GradeState.returnedCheckIds(holds ? getGradeReturn(cid, sid, aid) : null, working, holds);
};

// The server's rows (S0-W1) (part) is in shared/data-server-rows.js.

// Points-mode helpers, assignment statuses, group grading (part) is in shared/data-scoring.js.

export var _groupWriteDepth = 0;

/* Mark Up and Reflect on Feedback for a signed-in teacher (_FB_ENDPOINTS, _onFeedbackWriteEvent, refreshCourseFeedback, _returnWorkLive)
   is in shared/data-feedback-live.js, which loads after this file. */

/* Mark Up (getPageMarkup, saveMarkup, returnWork, getStudentMarkCounts, the Demo Mode feedback store _studentFeedbackDraft)
   is in shared/data-markup.js, which loads after this file. */

/* Reflect on Feedback (getCourseFeedbackOptions, setCourseFeedbackOptions, getReflectOnFeedback, answerReflection, getStudentFeedback, saveDemoReflections)
   is in shared/data-reflect.js, which loads after this file. */

/* Revisions (revisionsOn, returnForRevision, setRevisionRequest, cancelRevision, getRevisionRequest, saveDemoRevisions) are in shared/data-revisions.js,
   which loads after this file. _firstVersionScope (getReturnedScores reads it) and withStudentsToday stay here. */
export var _firstVersionScope: { cid: string; sid: string; aid: string; entries: unknown } | null = null; // { cid, sid, aid, entries } while getRevisionFirstCell reads

/* Preview as Student shows what the student's page shows. The page lists,
   and the server sends, only assigned work (not a Draft) whose date has come
   in the class's time zone, or that has no date (student_submit.page:
   date_assigned is null or on or before today). So while Preview works a student's grades out
   (shared/student-view.js fromCache), a returned grade or a status on work
   dated after today is not read: getReturnedScores and getAssignmentStatuses
   leave it out for that class, and only inside `fn`. calc.js's caches are
   cleared before and after, so nothing worked out inside is kept for the
   teacher's own screens, and nothing of theirs is read inside. `fn` must
   finish at once. */
export var _studentsTodayScope: { cid: string; later: Record<string, boolean> } | null = null; // { cid, later: { aid: true } } while Preview as Student works grades out
export function withStudentsToday<T>(cid: string, fn: () => T) {
  var today = courseToday(cid);
  var later: Record<string, boolean> = {};
  (getAssessments(cid) || []).forEach(function (a: FvAssessment) {
    var d = a && a.date ? String(a.date).slice(0, 10) : '';
    if (a && a.id && ((d && d > today) || a.isDraft)) later[a.id] = true;
  });
  if (!Object.keys(later).length) return fn();
  var was = _studentsTodayScope;
  _studentsTodayScope = { cid: cid, later: later };
  if (typeof clearProfCache === 'function') clearProfCache();
  try {
    return fn();
  } finally {
    _studentsTodayScope = was;
    if (typeof clearProfCache === 'function') clearProfCache();
  }
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  _gradeReturnsReadThisSession,
  _gradeReturnsStale,
  _serverStudentPage,
  _gradeReturnsRefresh,
  _returnedHere,
  RETURNED_NOT_LOADED,
  withStudentsToday,
  getReturnedScores,
  getReturnedRubricCheckIds,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  _returnedSets: { get: () => _returnedSets, set: value => (_returnedSets = value), configurable: true },
  _gradeReturnsLoadedFor: {
    get: () => _gradeReturnsLoadedFor,
    set: value => (_gradeReturnsLoadedFor = value),
    configurable: true,
  },
  _movingClass: { get: () => _movingClass, set: value => (_movingClass = value) },
  START_HOLDING_WAIT_MS: {
    get: () => START_HOLDING_WAIT_MS,
    set: value => (START_HOLDING_WAIT_MS = value),
    configurable: true,
  },
  RETURN_SETTINGS_ASK_MS: {
    get: () => RETURN_SETTINGS_ASK_MS,
    set: value => (RETURN_SETTINGS_ASK_MS = value),
    configurable: true,
  },
  _groupWriteDepth: { get: () => _groupWriteDepth, set: value => (_groupWriteDepth = value) },
  _firstVersionScope: { get: () => _firstVersionScope, set: value => (_firstVersionScope = value) },
  _studentsTodayScope: { get: () => _studentsTodayScope, set: value => (_studentsTodayScope = value) },
});
