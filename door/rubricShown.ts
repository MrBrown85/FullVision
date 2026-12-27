// A rubric as a printed sheet shows it. It is laid out in sheetRubric.ts.
export type { SheetRow, SheetRows, SheetRubric } from '../data-api/rubricShown.ts';

/** The bank's words for its competencies, once. Without them the scale's own are printed. */
export { loadWording as loadLevelWords } from './levelWording.ts';
