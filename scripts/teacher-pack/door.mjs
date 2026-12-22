// The door (data-api/) as the Mac and iPad app calls it: FullVisionDoor, every read and save by its own name, and the one
// signal, passed on to the app. The browser imports data-api/ itself. Every value here is plain, so it crosses as JSON.
import { accessTo } from '../../data-api/access.ts';
import {
  forgetClasses,
  openSignedIn,
  readDeletionDay,
  readTeacherName,
  restoreAccount,
  signOut,
} from '../../data-api/account.ts';
import { readAssessments, readCategories } from '../../data-api/assessments.ts';
import { dataVersion, onChange } from '../../data-api/changes.ts';
import { readClass, readPicker, readTerms, readTermShown, showTerm } from '../../data-api/classes.ts';
import { readCompetencies, readModules } from '../../data-api/competencies.ts';
import {
  readNamesWidth,
  readNewestFirst,
  readTitlesHeight,
  setNamesWidth,
  setNewestFirst,
  setTitlesHeight,
} from '../../data-api/gradebook.ts';
import { readCellShown, readGrade } from '../../data-api/grades.ts';
import { readMark, setComment, setComplete, setLevel, setPoints, setStatus } from '../../data-api/marks.ts';
import { isDemo, isLocked, openClass, openClassId, openDemo, openFullVision, resetDemo } from '../../data-api/open.ts';
import { readClassAverage, readClassOverall, readOverall } from '../../data-api/overall.ts';
import {
  readRoster,
  readRosterBadges,
  readRosterOpen,
  readRosterOrder,
  readRosterShow,
  readRosterShows,
  setRosterOpen,
  setRosterOrder,
  setRosterShow,
} from '../../data-api/roster.ts';
import { readSaving, trySavingAgain } from '../../data-api/saving.ts';
import { readStudents } from '../../data-api/students.ts';
import { clearScore, hasScore, pointsProblem, typeLevel, typePoints, undoCell, undoTyped } from '../../data-api/typed.ts';
import { lookForQuizzes, readCellWaiting, readWaiting } from '../../data-api/waiting.ts';

globalThis.FullVisionDoor = {
  accessTo,
  clearScore,
  dataVersion,
  forgetClasses,
  hasScore,
  isDemo,
  isLocked,
  lookForQuizzes,
  onChange,
  openClass,
  openClassId,
  openDemo,
  openFullVision,
  openSignedIn,
  pointsProblem,
  readAssessments,
  readCategories,
  readCellShown,
  readCellWaiting,
  readClass,
  readClassAverage,
  readClassOverall,
  readCompetencies,
  readDeletionDay,
  readGrade,
  readMark,
  readModules,
  readNamesWidth,
  readNewestFirst,
  readOverall,
  readPicker,
  readRoster,
  readRosterBadges,
  readRosterOpen,
  readRosterOrder,
  readRosterShow,
  readRosterShows,
  readSaving,
  readStudents,
  readTeacherName,
  readTerms,
  readTermShown,
  readTitlesHeight,
  readWaiting,
  resetDemo,
  restoreAccount,
  setComment,
  setComplete,
  setLevel,
  setNamesWidth,
  setNewestFirst,
  setPoints,
  setRosterOpen,
  setRosterOrder,
  setRosterShow,
  setStatus,
  setTitlesHeight,
  showTerm,
  signOut,
  trySavingAgain,
  typeLevel,
  typePoints,
  undoCell,
  undoTyped,
};

onChange(news => {
  const host = globalThis.FullVisionHost;
  if (!host || !host.changed) return;
  news.moved.forEach(({ from, to }) => host.changed(from, to));
  host.changed('', '');
});
