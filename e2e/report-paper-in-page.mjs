// What e2e/new-report-paper.spec.js runs in Chrome: the Mac's own measuring script, and the drawing the Mac does in its
// engine instead (rules.mjs).
import '../scripts/teacher-pack/report-page.mjs';
import { reportSheets, reportsToMeasure } from '../features/print-reports/web/paper.ts';

Object.assign(globalThis, { reportSheets, reportsToMeasure });
