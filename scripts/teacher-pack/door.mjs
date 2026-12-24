// The door (data-api/) as the Mac and iPad app calls it: FullVisionDoor, every read and save by its own name, and the one
// signal, passed on to the app. The browser imports data-api/ itself. Every value here is plain, so it crosses as JSON.
import { accessTo } from '../../data-api/access.ts';
import {
  forgetClasses,
  openSignedIn,
  readAccount,
  readDeletionDay,
  readTeacherName,
  restoreAccount,
  signOut,
} from '../../data-api/account.ts';
import { makeAllMyData, readMaking } from '../../data-api/allMyData.ts';
import { readAssessments, readCategories } from '../../data-api/assessments.ts';
import { dataVersion, onChange } from '../../data-api/changes.ts';
import { readBenchmark } from '../../data-api/benchmark.ts';
import { followBulletins, leaveBulletins, refreshBulletins } from '../../data-api/bulletins.ts';
import { findCopies } from '../../data-api/copies.ts';
import { readResultRows } from '../../data-api/resultRows.ts';
import {
  readBelow,
  readClassFigure,
  readCompletion,
  readCourseShare,
  readFeedback,
  readLevelCounts,
  readSpan,
  readStanding,
  readTrend,
} from '../../data-api/results.ts';
import { readScoreSpread } from '../../data-api/scoreSpread.ts';
import { hasMarkedBlanks, markBlankCells, unmarkBlankCells } from '../../data-api/blanks.ts';
import { readStudentCard } from '../../data-api/card.ts';
import {
  readClassAgain,
  readClassDetails,
  readClassesIn,
  readEveryClass,
  saveClassDetail,
} from '../../data-api/classDetails.ts';
import { readPronouns, saveStudentDetail, setDesignation } from '../../data-api/classStudents.ts';
import { readClass, readClassState, readPicker, readTerms, readTermShown, showTerm } from '../../data-api/classes.ts';
import { readColumns } from '../../data-api/columns.ts';
import { readCompetencies, readModules } from '../../data-api/competencies.ts';
import { countToGrade } from '../../data-api/iconCount.ts';
import {
  readNamesWidth,
  readNewestFirst,
  readRubricColumns,
  readTitlesHeight,
  setNamesWidth,
  setNewestFirst,
  setRubricColumns,
  setTitlesHeight,
} from '../../data-api/gradebook.ts';
import { setLevelWords } from '../../data-api/grading.ts';
import { readCellShown, readGrade } from '../../data-api/grades.ts';
import {
  pointsProblem,
  readMark,
  setComment,
  setComplete,
  setLevel,
  setPoints,
  setStatus,
} from '../../data-api/marks.ts';
import { isDemo, isLocked, openClass, openClassId, openDemo, openFullVision, resetDemo } from '../../data-api/open.ts';
import {
  addObservation,
  addStarter,
  addTag,
  readMap,
  readObservationsOn,
  readStarters,
  readTags,
} from '../../data-api/observations.ts';
import { readClassAverage, readClassOverall, readOverall, readRowAverage } from '../../data-api/overall.ts';
import {
  isTakingBack,
  keepReturned,
  readReturned,
  readToReturn,
  returnGrades,
  takeBackGrades,
  takeBackNow,
  takeBackSoon,
} from '../../data-api/returns.ts';
import { pickWindow } from '../../data-api/readings.ts';
import {
  readRoster,
  readRosterBadges,
  readRosterOpen,
  readRosterOrder,
  readRosterRows,
  readRosterShow,
  readRosterShows,
  setRosterOpen,
  setRosterOrder,
  setRosterShow,
} from '../../data-api/roster.ts';
import { pointsTyped, readPointsShown, readRowShown } from '../../data-api/rowGrades.ts';
import { hasMarkedRow, markRowCells, readRowCells, unmarkRowCells } from '../../data-api/rowMarks.ts';
import { isOffline, readSaving, trySavingAgain } from '../../data-api/saving.ts';
import { readStudents, setFlagged } from '../../data-api/students.ts';
import {
  clearScore,
  hasScore,
  typeComplete,
  typeLevel,
  typePlusMinus,
  typePoints,
  typeRowLevel,
} from '../../data-api/typed.ts';
import { isTooOld } from '../../data-api/updated.ts';
import {
  beginUndo,
  canUndo,
  canUndoSince,
  lastChange,
  redoLast,
  redoSince,
  undoChange,
  undoLast,
  undoSince,
} from '../../data-api/undo.ts';
import { lookForQuizzes, readCellWaiting, readWaiting } from '../../data-api/waiting.ts';

globalThis.FullVisionDoor = {
  accessTo,
  addObservation,
  addStarter,
  addTag,
  beginUndo,
  canUndo,
  canUndoSince,
  clearScore,
  countToGrade,
  dataVersion,
  findCopies,
  followBulletins,
  forgetClasses,
  hasMarkedBlanks,
  hasMarkedRow,
  hasScore,
  isDemo,
  isLocked,
  isOffline,
  isTakingBack,
  isTooOld,
  keepReturned,
  lastChange,
  leaveBulletins,
  lookForQuizzes,
  makeAllMyData,
  markBlankCells,
  markRowCells,
  onChange,
  openClass,
  openClassId,
  openDemo,
  openFullVision,
  openSignedIn,
  pickWindow,
  pointsProblem,
  pointsTyped,
  readAccount,
  readAssessments,
  readBelow,
  readBenchmark,
  readCategories,
  readCellShown,
  readCellWaiting,
  readClass,
  readClassAgain,
  readClassAverage,
  readClassDetails,
  readClassesIn,
  readClassFigure,
  readClassOverall,
  readClassState,
  readColumns,
  readCompetencies,
  readCompletion,
  readCourseShare,
  readDeletionDay,
  readEveryClass,
  readFeedback,
  readGrade,
  readLevelCounts,
  readMaking,
  readMap,
  readMark,
  readModules,
  readNamesWidth,
  readNewestFirst,
  readObservationsOn,
  readOverall,
  readPicker,
  readPointsShown,
  readPronouns,
  readResultRows,
  readReturned,
  readRoster,
  readRosterBadges,
  readRosterOpen,
  readRosterOrder,
  readRosterRows,
  readRosterShow,
  readRosterShows,
  readRowAverage,
  readRowCells,
  readRowShown,
  readRubricColumns,
  readSaving,
  readScoreSpread,
  readSpan,
  readStanding,
  readStarters,
  readStudentCard,
  readStudents,
  readTags,
  readTeacherName,
  readTerms,
  readTermShown,
  readTitlesHeight,
  readToReturn,
  readTrend,
  readWaiting,
  redoLast,
  refreshBulletins,
  redoSince,
  resetDemo,
  restoreAccount,
  returnGrades,
  saveClassDetail,
  saveStudentDetail,
  setComment,
  setComplete,
  setDesignation,
  setFlagged,
  setLevel,
  setLevelWords,
  setNamesWidth,
  setNewestFirst,
  setPoints,
  setRosterOpen,
  setRosterOrder,
  setRosterShow,
  setRubricColumns,
  setStatus,
  setTitlesHeight,
  showTerm,
  signOut,
  takeBackGrades,
  takeBackNow,
  takeBackSoon,
  trySavingAgain,
  typeComplete,
  typeLevel,
  typePlusMinus,
  typePoints,
  typeRowLevel,
  undoChange,
  undoLast,
  undoSince,
  unmarkBlankCells,
  unmarkRowCells,
};

onChange(news => {
  const host = globalThis.FullVisionHost;
  if (!host || !host.changed) return;
  news.moved.forEach(({ from, to }) => host.changed(from, to));
  host.changed('', '');
});
