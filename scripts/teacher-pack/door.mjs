// The door (data-api/) as the iPhone app calls it: FullVisionDoor, every read and save by its own name, and the one
// signal, passed on to the app. The browser imports data-api/ itself. Every value here is plain, so it crosses as JSON.
// A page adds what only it asks for in features/<page>/mac/door.ts, not here.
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
import { dataVersion, onChange } from '../../data-api/news.ts';
import { readEveryClass } from '../../data-api/classDetails.ts';
import { readClass, readPicker, readTerms, readTermShown, showTerm } from '../../data-api/classes.ts';
import { countToGrade } from '../../data-api/iconCount.ts';
import { readCellShown, readGrade } from '../../data-api/grades.ts';
import { readMark, setComment, setLevel } from '../../data-api/marks.ts';
import { isDemo, isLocked, openClass, openClassId, openDemo, openFullVision, resetDemo } from '../../data-api/open.ts';
import { addStarter } from '../../data-api/observations.ts';
import { readClassAverage, readClassOverall, readOverall } from '../../data-api/overall.ts';
import { readReturned, returnGrades, takeBackNow } from '../../data-api/returns.ts';
import {
  readRoster,
  readRosterBadges,
  readRosterOrder,
  readRosterShow,
  readRosterShows,
  setRosterOrder,
} from '../../data-api/roster.ts';
import { readClassAgain } from '../../data-api/readAgain.ts';
import { isOffline, readSaving, trySavingAgain } from '../../data-api/saving.ts';
import { readStudents, setFlagged } from '../../data-api/students.ts';
import { hasScore, typeLevel } from '../../data-api/typed.ts';
import { isTooOld } from '../../data-api/updated.ts';
import { undoChange } from '../../data-api/undo.ts';
import { lookForQuizzes } from '../../data-api/waiting.ts';
import { canLook } from '../../data-api/work.ts';

globalThis.FullVisionDoor = {
  accessTo,
  addStarter,
  countToGrade,
  dataVersion,
  forgetClasses,
  hasScore,
  isDemo,
  isLocked,
  isOffline,
  isTooOld,
  lookForQuizzes,
  onChange,
  openClass,
  openClassId,
  openDemo,
  openFullVision,
  openSignedIn,
  readAssessments,
  readCategories,
  readCellShown,
  readClass,
  readClassAgain,
  readClassAverage,
  readClassOverall,
  readDeletionDay,
  readEveryClass,
  readGrade,
  readMark,
  readOverall,
  readPicker,
  readReturned,
  readRoster,
  readRosterBadges,
  readRosterOrder,
  readRosterShow,
  readRosterShows,
  readSaving,
  readStudents,
  readTeacherName,
  readTerms,
  readTermShown,
  resetDemo,
  restoreAccount,
  returnGrades,
  setComment,
  setFlagged,
  setLevel,
  setRosterOrder,
  showTerm,
  signOut,
  takeBackNow,
  trySavingAgain,
  typeLevel,
  undoChange,
};
Object.assign(
  globalThis.FullVisionDoor,
  ...Object.values(import.meta.glob('../../features/*/mac/door.ts', { eager: true })),
);

// What the app asks after every change, in one question: each one waits its turn in the engine, so eight of them
// kept every page waiting. One that fails is reported, and leaves what the screen has.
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
globalThis.FullVisionFrame = { readFrame };

// Where the saves are is told apart: no page shows it, only the sync dot. What is a page's too, as a class that didn't
// load, the door tells as data (data-api/classes.ts).
onChange(news => {
  const host = globalThis.FullVisionHost;
  if (!host || !host.changed) return;
  if (!news.data && !news.moved.length && host.savesMoved) return host.savesMoved();
  news.moved.forEach(({ from, to }) => host.changed(from, to));
  if (!news.moved.length) host.changed('', '');
});
