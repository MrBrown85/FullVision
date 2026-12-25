// What the Mac's web view runs in the page of report and rubric sheets (scripts/build-door-pack.mjs): the web's own
// measuring.
import { readSides, readTalls } from '../../features/print-reports/web/readSides.ts';
import { fitSheets } from '../../features/rubric-print/web/fitSheets.ts';

Object.assign(globalThis, { readSides, readTalls, fitSheets });
