// The door (data-api/) as the Mac and iPad app calls it: FullVisionDoor, every read and save by its own name, and the one
// signal, passed on to the app. The browser imports data-api/ itself. Every value here is plain, so it crosses as JSON.
import { accessTo } from '../../data-api/access.ts';
import { readAssessments, readCategories } from '../../data-api/assessments.ts';
import { dataVersion, onChange } from '../../data-api/changes.ts';
import { readClass, readPicker, readTerms, readTermShown, showTerm } from '../../data-api/classes.ts';
import { readCellShown, readGrade } from '../../data-api/grades.ts';
import { readMark, setComment, setComplete, setLevel, setPoints, setStatus } from '../../data-api/marks.ts';
import { openClass, openClassId, openDemo, openFullVision } from '../../data-api/open.ts';
import { readSaving, trySavingAgain } from '../../data-api/saving.ts';
import { readStudents } from '../../data-api/students.ts';

globalThis.FullVisionDoor = {
  accessTo,
  dataVersion,
  onChange,
  openClass,
  openClassId,
  openDemo,
  openFullVision,
  readAssessments,
  readCategories,
  readCellShown,
  readClass,
  readGrade,
  readMark,
  readPicker,
  readSaving,
  readStudents,
  readTerms,
  readTermShown,
  setComment,
  setComplete,
  setLevel,
  setPoints,
  setStatus,
  showTerm,
  trySavingAgain,
};

onChange(news => {
  const host = globalThis.FullVisionHost;
  if (!host || !host.changed) return;
  news.moved.forEach(({ from, to }) => host.changed(from, to));
  host.changed('', '');
});
