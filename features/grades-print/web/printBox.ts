// Print Grades for the Mac app, which draws the box itself: what the box says, and each page of the sheet as the web's own
// page (SheetPage.tsx), drawn once to HTML. The Mac shows the pages under the web's own styles
// (scripts/build-door-pack.mjs) and hands them to its print window, so there is one print layout to keep.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server.edge';
import { readClass } from '../../../data-api/classes.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import { keepPrinting, readKeptPrinting, readPrintedClass } from '../../../data-api/printGrades.ts';
import type { PrintChoices, PrintOption, PrintTakes, ShownWork } from '../model/choices.ts';
import { firstChoices, PAPERS, SCORES, SHEETS, SIZES, SORTS, STUDENTS } from '../model/choices.ts';
import { takes, termChoices, workChoices, workToPick } from '../model/choices.ts';
import type { Paper } from '../model/layout.ts';
import { paperOf } from '../model/layout.ts';
import { printSheet } from '../model/sheet.ts';
import { printWords } from '../model/words.ts';
import { SheetPage } from './SheetPage.tsx';

/** What each choice offers, by the choice's own name. */
interface PrintOptions {
  readonly sheet: readonly PrintOption[];
  readonly term: readonly PrintOption[];
  readonly work: readonly PrintOption[];
  readonly scoresAs: readonly PrintOption[];
  readonly students: readonly PrintOption[];
  readonly sortBy: readonly PrintOption[];
  readonly paper: readonly PrintOption[];
  readonly size: readonly PrintOption[];
}

interface PrintPick {
  readonly id: AssessmentId;
  readonly name: string;
  /** "Sep 9". */
  readonly day: string;
}

interface PrintedPage {
  /** "Page 1 of 4". */
  readonly at: string;
  readonly html: string;
}

interface PrintBox {
  /** "Science 8 Block A". */
  readonly className: string;
  readonly options: PrintOptions;
  readonly takes: PrintTakes;
  readonly picks: readonly PrintPick[];
  readonly hasUndated: boolean;
  readonly paper: Paper;
  readonly pages: readonly PrintedPage[];
  readonly summary: string;
  /** "Print 4 Pages on Legal". */
  readonly print: string;
  readonly fileName: string;
}

/** The choices the box opens on. */
export const openPrintBox = (classId: ClassId): PrintChoices =>
  firstChoices(readKeptPrinting(classId), readClass(classId));

export const keepPrintChoices = (classId: ClassId, choices: PrintChoices): void => keepPrinting(classId, choices);

export function readPrintBox(classId: ClassId, choices: PrintChoices, shown: ShownWork): PrintBox {
  const given = readPrintedClass(classId, choices.scoresAs, choices.term);
  const sheet = printSheet(given, choices, shown, Date.now());
  return {
    className: `${given.className} ${given.block}`,
    options: {
      sheet: SHEETS,
      term: termChoices(given.terms),
      work: workChoices(shown),
      scoresAs: SCORES,
      students: STUDENTS,
      sortBy: SORTS,
      paper: PAPERS,
      size: SIZES,
    },
    takes: takes(choices),
    picks: workToPick(given, choices).map(({ id, title, assignedShort }) => ({ id, name: title, day: assignedShort })),
    hasUndated: given.work.some(({ assigned }) => !assigned),
    paper: paperOf(choices),
    pages: sheet.pages.map(page => ({
      at: page.at,
      html: renderToStaticMarkup(createElement(SheetPage, { sheet, page })),
    })),
    summary: sheet.summary,
    print: printWords(sheet),
    fileName: sheet.fileName,
  };
}
