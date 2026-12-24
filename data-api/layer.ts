// The kept data layer, started in the order its files need (teacher-mobile/entry.js's order, less its screens), and every
// function of it the door uses. This is the one file that imports shared/. tests/door.test.js holds the list to the
// one the iPhone app's engine is packed from, so a data file added there and not here fails.
import '../shared/html.ts';
import '../shared/build-flags.ts';
import '../shared/outbox-store.ts';
import '../shared/app-level.ts';
import '../shared/supabase.ts';
import '../shared/sign-in.ts';
import '../shared/constants.ts';
import '../shared/points-typed.ts';
import '../shared/data-utilities.ts';
import '../shared/data-report-notes.ts';
import '../shared/data-scoring.ts';
import '../shared/score-own-total.ts';
import '../shared/data-shape-upgrades.ts';
import '../shared/data-draft-returned.ts';
import '../shared/data-server-rows.ts';
import '../shared/data-quiz-copy.ts';
import '../shared/data-resources.ts';
import '../shared/data-map-helpers.ts';
import '../shared/data-list-saves.ts';
import '../shared/rubric-rows-as-sent.ts';
import '../shared/data-dibels.ts';
import '../shared/data-write-scores.ts';
import '../shared/data-landing.ts';
import '../shared/data-class-bundle.ts';
import '../shared/saved-copy-cleanup.ts';
import '../shared/data-state.ts';
import '../shared/data-server-baseline.ts';
import '../shared/data-lookups.ts';
import '../shared/data-resources-state.ts';
import '../shared/data-local-copies.ts';
import '../shared/data-course-list.ts';
import '../shared/data-from-server.ts';
import '../shared/data-gradebook-from-server.ts';
import '../shared/data-returned-read.ts';
import '../shared/data-sync-status.ts';
import '../shared/data-server-changes.ts';
import '../shared/data-other-tabs.ts';
import '../shared/data-local-to-server.ts';
import '../shared/data-id-kinds.ts';
import '../shared/data-pending-ids.ts';
import '../shared/data-rekey-rows.ts';
import '../shared/data-rekey.ts';
import '../shared/data-refused-writes.ts';
import '../shared/data-created.ts';
import '../shared/data-server-errors.ts';
import '../shared/data-server-calls.ts';
import '../shared/data-term-rating-save.ts';
import '../shared/data-class-loading.ts';
import '../shared/data.ts';
import '../shared/data-rpc-wrappers.ts';
import '../shared/data-learning-map.ts';
import '../shared/data-categories.ts';
import '../shared/data-rubrics.ts';
import '../shared/data-assessments.ts';
import '../shared/data-recently-deleted-snap.ts';
import '../shared/data-recently-deleted.ts';
import '../shared/data-group-rows.ts';
import '../shared/data-group-rows-set.ts';
import '../shared/data-config-settings.ts';
import '../shared/data-observations.ts';
import '../shared/data-term-ratings.ts';
import '../shared/data-student-records.ts';
import '../shared/student-records-sync.ts';
import '../shared/data-student-cards.ts';
import '../shared/data-work-until.ts';
import '../shared/data-work-kinds.ts';
import '../shared/data-student-work.ts';
import '../shared/recording-model.ts';
import '../shared/data-recordings.ts';
import '../shared/data-recordings-shape.ts';
import '../shared/data-recordings-live.ts';
import '../shared/recording-over.ts';
import '../shared/seed-recordings.ts';
import '../shared/seed-kept-file.ts';
import '../shared/data-handout-files.ts';
import '../shared/data-feedback-live.ts';
import '../shared/data-markup.ts';
import '../shared/data-markup-student.ts';
import '../shared/take-back-match.ts';
import '../shared/data-take-back.ts';
import '../shared/data-writing-comments.ts';
import '../shared/data-reflect.ts';
import '../shared/bulletin-reactions.ts';
import '../shared/data-bulletins.ts';
import '../shared/bulletins-refusals.ts';
import '../shared/data-bulletins-demo.ts';
import '../shared/data-bulletin-files.ts';
import '../shared/data-bulletins-queue.ts';
import '../shared/data-revisions.ts';
import '../shared/data-roster.ts';
import '../shared/data-withdrawn.ts';
import '../shared/withdrawn-never-sent.ts';
import '../shared/data-overrides.ts';
import '../shared/data-profile-summaries.ts';
import '../shared/data-courses-terms.ts';
import '../shared/photo-expiry.ts';
import '../shared/data-demo.ts';
import '../shared/data-curriculum-index.ts';
import '../shared/outbox-mirror.ts';
import '../shared/change-age.ts';
import '../shared/offline-queue.ts';
import '../shared/overwrite-count.ts';
import '../shared/photo-shrink.ts';
import '../shared/photo-queue.ts';
import '../shared/photo-readers.ts';
import '../shared/auto-update.ts';
import '../shared/app-old.ts';
import '../shared/stale-release.ts';
import '../shared/quiz-try-rules.ts';
import '../shared/calc.ts';
import '../shared/grade-state.ts';
import '../shared/grader.ts';
import '../shared/quiz-piece.ts';
import '../shared/quiz-blanks.ts';
import '../shared/quiz-match.ts';
import '../shared/quiz-order.ts';
import '../shared/quiz-number.ts';
import '../shared/data-quiz-kinds.ts';
import '../shared/data-quiz-passages.ts';
import '../shared/data-quiz-read.ts';
import '../shared/data-quizzes.ts';
import '../shared/server-copy.ts';
import '../shared/data-quiz-written.ts';
import '../shared/data-quiz-tries.ts';
import '../shared/data-quiz-overrides.ts';
import '../shared/quiz-results-same.ts';
import '../shared/quiz-model.ts';
import '../shared/grader-quiz.ts';
import '../shared/rubric-checks.ts';
import '../shared/rubric-scale.ts';

/** Loaded when a teacher asks for the file (allMyData.ts), so no page carries it. */
export const loadAllMyData = () => import('../shared/all-my-data.ts');

export {
  assessmentCellValue,
  courseGradeMode,
  getAssessmentWeight,
  pieceTotal,
  pointsPossibleFor,
  setActiveTerm,
} from '../shared/calc.ts';
export { getActiveTerm, studentGradeSummary, studentRosterBadges, viewedReportTerm } from '../shared/calc.ts';
export {
  classColumnAverage,
  classColumnAverageText,
  classGradeSummary,
  classPointsAverageText,
  getOverallProficiency,
  levelWord,
  pointsToProf,
  roundLevel,
  studentGradeBadges,
  studentOverallSortValue,
} from '../shared/calc.ts';
export { listAssessmentCopies } from '../shared/data-rpc-wrappers.ts';
export {
  assessmentCourseShare,
  classColumnAverageShortText,
  classColumnLevelCounts,
  classColumnSpread,
  classColumnStatusCounts,
  classCompetencyGrid,
  classFeedbackCounts,
  classRubricGrid,
  classSpreadFigureText,
  classSpreadRangeText,
  completionCounts,
  dibelsClassResults,
  earlierInCategory,
  formatColumnAverageLevel,
  formatPointsOutOf,
  formatPointsPercent,
  getAssessmentOverallScore,
  levelBands,
  levelBarPercent,
  oneDecimal,
  pointsBands,
  studentPointsReading,
} from '../shared/calc.ts';
export {
  formatCoursePercent,
  formatLevel,
  formatLevelAs,
  getCourseLetterData,
  getGroupProficiency,
  getSectionProficiency,
  levelToPercent,
  wholePercent,
} from '../shared/calc.ts';
export { assessmentCourseWorth } from '../shared/calc.ts';
export { competencyLevelFromCriteria, rubricCriteriaForTag, rubricWholeTagIds } from '../shared/calc.ts';
export { _AVATAR_COLORS, designationInfo, isScoreEntered, PROF_CODES, PROF_LABELS } from '../shared/constants.ts';
export {
  DIBELS_CUTS,
  dibelsAccuracy,
  dibelsLevel,
  dibelsMazeAdjusted,
  dibelsPeriodFor,
  factoredPoints,
  levelOrderFor,
} from '../shared/constants.ts';
export {
  CORE_COMPETENCIES,
  DIBELS_LEVELS,
  DIBELS_PERIOD_NAMES,
  LEARNING_DIMS,
  obsTagColor,
  RELATIONAL_DIMS,
} from '../shared/constants.ts';
export {
  categoryTintByIndex,
  formatFactor,
  formatPoints,
  formatScoreLevel,
  normalizeScoreMod,
  parsePointsInput,
  pointsPctHtml,
  rubricCriterionColumns,
  scoreLevelText,
} from '../shared/constants.ts';
export { isPrivateObservation, isReflectionObservation, REFLECTION_OBS_CONTEXT } from '../shared/constants.ts';
export { courseLoadFailed } from '../shared/data-class-loading.ts';
export { getTermRatings } from '../shared/data-term-ratings.ts';
export {
  isCompletionScored,
  isDibelsScored,
  isPointsScored,
  scoreTagIds,
  UNLINKED_TAG_ID,
} from '../shared/constants.ts';
export { getAssessments, getAssignedAssessments, saveAssessments } from '../shared/data-assessments.ts';
export { assessmentNeedsCategory, getCategories } from '../shared/data-categories.ts';
export {
  courseBlockLabel,
  courseDisplayName,
  getPickerCourses,
  getGradingScale,
  getReportingTerms,
  normalizeCourseBlock,
  sortCoursesByBlock,
  switchActiveCourse,
  updateCourse,
} from '../shared/data-courses-terms.ts';
export { _pageLocks } from '../shared/data-class-bundle.ts';
export { submitSupportReport } from '../shared/data-server-calls.ts';
export { hearData, tellData } from '../shared/data-heard.ts';
export {
  inDemoMode,
  leaveDemoMode,
  leaveDemoUnsentText,
  loadSeedIfNeeded,
  resetDemoData,
} from '../shared/data-demo.ts';
export { getGroupedSections, getSectionForTag, getSections, getTagById } from '../shared/data-learning-map.ts';
export {
  addCustomTag,
  _olderObservationsLoading,
  addObservationTemplate,
  addQuickOb,
  getAllQuickObs,
  getCustomTags,
  getObservationTemplatesByUse,
  resolveTag,
} from '../shared/data-observations.ts';
export { _autoUpdate, holdUpdate } from '../shared/auto-update.ts';
export { drawCardWith, pressLater, pressReload } from '../shared/app-old.ts';
export { AppLevel } from '../shared/app-level.ts';
export { AppBadge } from '../shared/app-badge.ts';
export { AppBadgeTeacher } from '../shared/app-badge-teacher.ts';
export { ClassCopies } from '../shared/class-copies.ts';
export { _classStateText, _classUnavailable } from '../shared/class-state.ts';
export { _removeLocalKeys, initAllCourses } from '../shared/data-landing.ts';
export { getGradeReturn, getReturnSettings } from '../shared/data-draft-returned.ts';
export { _gradeOf } from '../shared/data-server-rows.ts';
export { getQuestionsWaiting, getReflectOnFeedback } from '../shared/data-reflect.ts';
export { _groupRowSplit } from '../shared/data-group-rows.ts';
export { getRubricById, getRubricCheckIds, rubricStyle } from '../shared/data-rubrics.ts';
export { RubricChecks } from '../shared/rubric-checks.ts';
export { RubricScale } from '../shared/rubric-scale.ts';
export {
  getRubricCriterionBeyond,
  getRubricCriterionComment,
  getRubricCriterionOwn,
  getScoreComment,
  getScoreReportNote,
  getTagComment,
} from '../shared/data-report-notes.ts';
export { _safeLSSet, _saveScoresOnce } from '../shared/data-local-copies.ts';
export { getStudents } from '../shared/data-roster.ts';
export {
  _groupWrite,
  _holdsGroupCopy,
  _syncGroupFrom,
  backToGroupGradeSource,
  collabGroupLabel,
  getAssignmentStatus,
  getAssignmentStatuses,
  getCompletionMark,
  getPointsScore,
  groupGradingUnits,
  isGradedSeparately,
  isGroupWithheld,
  isLinkedGroupMember,
  isScoreLocked,
} from '../shared/data-scoring.ts';
export { getFlags, getModules, toggleFlag } from '../shared/data-student-records.ts';
export { getStudentSubmission, peekStudentWork } from '../shared/data-student-work.ts';
export { _classRevisions } from '../shared/data-revisions.ts';
export { getViewPref, saveViewPref } from '../shared/data-term-ratings.ts';
export { blanksMarked, blanksStand, markBlanks, unmarkBlanks } from '../shared/blank-cells.ts';
export { cellEntries, clearCell, putCellBack } from '../shared/cell-copy.ts';
export { studentCard } from '../shared/student-card.ts';
export { markRow, rowCells, rowMarked, rowStands, unmarkRow } from '../shared/row-marks.ts';
export { getScores, migrateAllStudents, sortStudents } from '../shared/data-shape-upgrades.ts';
export {
  _isUuid,
  cssColor,
  displayName,
  displayNameFirst,
  formatShortDate,
  initials,
} from '../shared/data-utilities.ts';
export { COURSES, courseDayOf, courseToday } from '../shared/data.ts';
export { initData, isClassLoaded, loadClass, preloadClasses } from '../shared/data-class-loading.ts';
export { getSaveProblem, getSyncDotState, isSupabaseDegraded, retryFromSyncDot } from '../shared/data-sync-status.ts';
export { getActiveCourse, getConfig, isCourseArchived } from '../shared/data-course-list.ts';
export { DIBELS_PERIODS, getDibelsScore, loadDibelsScores } from '../shared/data-dibels.ts';
export { scoreKeyInfo } from '../shared/data-lookups.ts';
export { scoreTypeFor } from '../shared/data-write-scores.ts';
export { Grader, GraderWork } from '../shared/grader.ts';
export { QuizPiece } from '../shared/quiz-piece.ts';
export { takeBackIds, takeBackReturn } from '../shared/data-take-back.ts';
export { WritingWork } from '../shared/writing-work.ts';
export { GraderQuiz } from '../shared/grader-quiz.ts';
export { GradeState } from '../shared/grade-state.ts';
export { v2Queue } from '../shared/offline-queue.ts';
export { refusedPointsText } from '../shared/points-typed.ts';
export { reportingTermsSchoolMatch } from '../shared/reporting-term-presets.ts';
export { session } from '../shared/session-calls.ts';
export {
  ACCOUNT_OPEN_FAILED,
  ensureDisplayName,
  formatDeletionDeadline,
  isEmailNotConfirmed,
  promptRestoreAccount,
  RESEND_WAIT_SECONDS,
  resetPasswordRedirect,
  signUpOutcome,
  startDemoMode,
} from '../shared/sign-in.ts';
// For studentWork.ts. The Dashboard's work.ts takes some of these too: the second of the two to land deletes the repeats.
export {
  _workCourseRow,
  _workOnServer,
  _workRead,
  getAssessmentStudentWork,
  getGroupSubmissions,
  getGroupWorkFiles,
  getStudentWorkGroup,
  openStudentWorkPage,
  refreshStudentWork,
} from '../shared/data-student-work.ts';
export { RecordingData } from '../shared/data-recordings.ts';
export { getRevisionRequest } from '../shared/data-revisions.ts';
/** Demo Mode's sample writing is made with it too, and is left out without it (shared/seed-data.js). */
export { WritingModel } from '../shared/writing-model.ts';
