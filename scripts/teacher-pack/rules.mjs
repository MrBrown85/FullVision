// The page rules (features/*/model) the Mac and iPad app asks for by name: FullVisionRules, beside the door (door.mjs).
// They are the web page's own, so a screen in Swift shows the rows, the columns and the words the web shows. Every value
// here is plain, so it crosses as JSON.
import { exportFile } from '../../features/gradebook/model/exportFile.ts';
import { chips } from '../../features/gradebook/model/filters.ts';
import { sizesOf, titleAt } from '../../features/gradebook/model/gridSize.ts';
import { headingAfter, stepped } from '../../features/gradebook/model/moves.ts';
import { firstChoices, readSheet } from '../../features/gradebook/model/sheet.ts';

import { boxDone, boxLeft, keyPressed, toldBack, toldStands } from '../../features/gradebook/model/act.ts';
import {
  cellChose,
  cellMenuAt,
  returnAsked,
  returnConfirmed,
  takeBackConfirmed,
  titleChose,
  titleMenuAt,
} from '../../features/gradebook/model/menuActs.ts';
import { nameChose, nameMenuAt } from '../../features/gradebook/model/nameActs.ts';
import { nameCardAt } from '../../features/gradebook/model/nameCard.ts';
import { averageCardAt } from '../../features/gradebook/model/averageCard.ts';
import { blockChoices, blockChosen, longestBlock, otherBlock } from '../../features/class-settings/model/blocks.ts';
import { classTabs } from '../../features/class-settings/model/tabs.ts';
import {
  designationCell,
  readStudentTab,
  refusalSays,
  refusalsAfter,
  refusalsLeft,
  says,
  studentBoxes,
} from '../../features/class-settings/model/students.ts';
import { classBadge, classLine, readClassHeader } from '../../features/class-settings/model/words.ts';
import { resultsAt } from '../../features/class-results/model/shown.ts';
import { keepPrintChoices, openPrintBox, readPrintBox } from '../../features/grades-print/web/printBox.ts';
import { noteShown, offersAt, offerTook, starterTook } from '../../features/observations/model/box.ts';
import {
  draftAdded,
  draftTyped,
  isBegun,
  keyOf,
  openDraft,
  starterKept,
  starterOf,
  withNewTag,
} from '../../features/observations/model/draft.ts';
import { flaggedWords, refusedWords } from '../../features/observations/model/note.ts';
import { readBulletinsPage } from '../../features/bulletins/model/feed.ts';
import {
  boxTicked,
  cellNow,
  commentLeft,
  levelPicked,
  markPicked,
  notSaved,
  numberLeft,
  plusMinusPicked,
  scoreLeft,
  shownAfter,
  statusPicked,
} from '../../features/grader/model/act.ts';
import { readGrader } from '../../features/grader/model/grader.ts';
import { openOn } from '../../features/grader/model/queue.ts';
import { graderKeyDoes } from '../../features/grader/model/keys.ts';
import { report, reportTyped } from '../../features/report/model/report.ts';
import { changeTyped } from '../../features/settings/model/changes.ts';
globalThis.FullVisionRules = {
  firstChoices,
  readSheet,
  chips,
  sizesOf,
  stepped,
  headingAfter,
  titleAt,
  keyPressed,
  boxDone,
  boxLeft,
  toldStands,
  toldBack,
  cellMenuAt,
  cellChose,
  titleMenuAt,
  titleChose,
  takeBackConfirmed,
  returnAsked,
  returnConfirmed,
  nameMenuAt,
  nameChose,
  nameCardAt,
  exportFile,
  averageCardAt,
  resultsAt,
  classTabs,
  blockChoices,
  blockChosen,
  longestBlock,
  otherBlock,
  classBadge,
  readClassHeader,
  classLine,
  says,
  studentBoxes,
  readStudentTab,
  designationCell,
  refusalSays,
  refusalsAfter,
  refusalsLeft,
  openPrintBox,
  keepPrintChoices,
  readPrintBox,
  changeTyped,
  keyOf,
  openDraft,
  isBegun,
  draftTyped,
  draftAdded,
  withNewTag,
  noteShown,
  offersAt,
  offerTook,
  starterTook,
  starterOf,
  starterKept,
  refusedWords,
  flaggedWords,
  reportTyped,
  report,
  readBulletinsPage,
  openOn,
  readGrader,
  levelPicked,
  plusMinusPicked,
  boxTicked,
  markPicked,
  statusPicked,
  scoreLeft,
  numberLeft,
  commentLeft,
  cellNow,
  notSaved,
  shownAfter,
  graderKeyDoes,
};
