// The door (data-api/) as the Mac and iPad app calls it: FullVisionDoor, every read and save by its own name, and the one
// signal, passed on to the app. The browser imports data-api/ itself. Every value here is plain, so it crosses as JSON.
// A page adds what only it asks for in features/<page>/mac/door.ts, not here.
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
import { readClassDetails, readClassesIn, readEveryClass, saveClassDetail } from '../../data-api/classDetails.ts';
import { readClass, readPicker, readTerms, readTermShown, showTerm } from '../../data-api/classes.ts';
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
import {
  isDemo,
  isLocked,
  leaveArchived,
  openClass,
  openClassId,
  openDemo,
  openFullVision,
  resetDemo,
} from '../../data-api/open.ts';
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
import { readClassAgain } from '../../data-api/readAgain.ts';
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
import { canUndo, lastChange, redoLast, undoChange, undoLast } from '../../data-api/undo.ts';
import { lookForQuizzes, readCellWaiting, readWaiting } from '../../data-api/waiting.ts';
import { canLook } from '../../data-api/work.ts';

globalThis.FullVisionDoor = {
  accessTo,
  addObservation,
  addStarter,
  addTag,
  canUndo,
  clearScore,
  countToGrade,
  dataVersion,
  findCopies,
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
  lookForQuizzes,
  makeAllMyData,
  markBlankCells,
  markRowCells,
  onChange,
  leaveArchived,
  openClass,
  openClassId,
  openDemo,
  openFullVision,
  openSignedIn,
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
  resetDemo,
  restoreAccount,
  returnGrades,
  saveClassDetail,
  setComment,
  setComplete,
  setFlagged,
  setLevel,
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
  unmarkBlankCells,
  unmarkRowCells,
};
Object.assign(
  globalThis.FullVisionDoor,
  ...Object.values(import.meta.glob('../../features/*/mac/door.ts', { eager: true })),
);

// What the Mac's window asks after every change, in one question: each one waits its turn in the engine, so eight of them
// kept every page waiting. One that fails is reported, and leaves what the window has.
const tried = read => {
  try {
    return read();
  } catch (failure) {
    globalThis.Sentry?.captureException(failure);
    return undefined;
  }
};
const readFrame = () => {
  const classId = tried(openClassId);
  return {
    classId,
    classes: classId ? tried(() => readPicker(classId)) : [],
    saving: tried(readSaving),
    isOffline: tried(isOffline),
    isTooOld: tried(isTooOld),
    isLocked: tried(isLocked),
    canLook: tried(canLook),
    teacherName: tried(readTeacherName),
  };
};
const readList = classId => ({
  order: readRosterOrder(classId),
  show: readRosterShow(classId),
  shows: readRosterShows(classId),
  rows: readRosterRows(classId),
});
globalThis.FullVisionFrame = { readFrame, readList };

// Where the saves are is told apart: no page shows it, only the sync dot. What is a page's too, as a class that didn't
// load, the door tells as data (data-api/classes.ts).
onChange(news => {
  const host = globalThis.FullVisionHost;
  if (!host || !host.changed) return;
  if (!news.data && !news.moved.length && host.savesMoved) return host.savesMoved();
  news.moved.forEach(({ from, to }) => host.changed(from, to));
  if (!news.moved.length) host.changed('', '');
});
