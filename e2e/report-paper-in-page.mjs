// What e2e/new-report-paper.spec.js runs in Chrome: the web's drawing and measuring of report sheets, as one script.
import { readSides } from '../features/print-reports/web/readSides.ts';
import { reportSheets, reportsToMeasure } from '../features/print-reports/web/paper.ts';

globalThis.reportPaper = { readSides, reportSheets, reportsToMeasure };
