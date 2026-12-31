// A rubric as a printed sheet shows it. It is laid out in sheetRubric.ts.

/** The bank's words for its competencies, once. Without them the scale's own are printed. */
export { loadWording as loadLevelWords } from './levelWording.ts';

/** criteria: a rubric of the teacher's own. competencies: work with none, a row for each it is scored on. overall: work
    with none of those either. */
export type SheetRows = 'criteria' | 'competencies' | 'overall';

interface SheetTick {
  readonly words: string;
  readonly isOn: boolean;
}

/** What a row says at one level. */
interface SheetCell {
  readonly key: number;
  readonly words: string;
  readonly ticks: readonly SheetTick[];
}

export interface SheetRow {
  readonly id: string;
  readonly name: string;
  readonly codes: readonly string[];
  readonly cells: readonly SheetCell[];
  /** The level given, by its key. 0 for none, and the lowest where its competencies differ. */
  readonly key: number;
  /** "Proficient +". '' for none. */
  readonly given: string;
  /** "✓+", in the level's box. '' for none. */
  readonly mark: string;
  readonly comment: string;
  /** Went Beyond, on a single-point rubric. */
  readonly beyond: string;
}

interface SheetLevel {
  readonly key: number;
  readonly name: string;
  /** A rubric's own levels are numbered. '' on the four every class has. */
  readonly number: string;
}

export interface SheetRubric {
  readonly name: string;
  readonly rows: SheetRows;
  readonly isSinglePoint: boolean;
  readonly isAdvanced: boolean;
  readonly hasOwnLevels: boolean;
  /** In the class's order. */
  readonly levels: readonly SheetLevel[];
  readonly hasCodes: boolean;
}
