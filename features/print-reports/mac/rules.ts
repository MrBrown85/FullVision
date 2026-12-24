export { firstReportChoices } from '../model/choices.ts';
export { readReportParts } from '../model/parts.ts';
export { reportSheets, reportsToMeasure } from '../web/paper.ts';
export {
  copyKept,
  copyOpened,
  draftsReturned,
  readCopiesOf,
  readDraftsLeftOut,
  readGradesTo,
  readPrintedBefore,
} from './copies.ts';
export { readHasOthers, readWordingElsewhere, wordingTakenBack, wordingUsedIn } from './elsewhere.ts';
export { printPage } from './state.ts';
