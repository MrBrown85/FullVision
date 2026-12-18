// Shapes for shared/work-wall.ts, written so that file passes `tsc --strict`. Types only; no running code reads this.

/** What one student's piece shows on a card (work-wall.js _mark): its text, its 1–4 band (0 for none) and the level to sort by. */
interface WorkWallMark {
  text: string;
  level: number;
  value: number;
  draft: boolean;
  toGrade: boolean;
}

/** One criterion or competency a piece can be looked at by. `obj` is the rubric criterion, for a criterion. */
interface WorkWallBy {
  kind: string;
  id: string;
  name: string;
  obj?: FvCriterion;
}

/** The criteria or competencies of a piece, under one label. */
interface WorkWallViews {
  label: string;
  list: WorkWallBy[];
}

/** One student's card on the wall. */
interface WorkWallRow {
  st: FvStudent;
  order: number;
  sub: FvWorkSubmission | null | undefined;
  pages: FvWorkFile[];
  state: string | null;
  mark: WorkWallMark;
  unit: string | null;
}

/** A group of cards under one heading (or none). */
interface WorkWallGroup {
  key: string;
  level?: number;
  title?: string;
  rows: WorkWallRow[];
}

/** The wall's data for one draw. */
interface WorkWallModel {
  a: FvAssessment;
  rows: WorkWallRow[];
  views: WorkWallViews;
  by: WorkWallBy | null;
  counts: { all: number; tograde: number; notin: number; level: Record<number, number> };
}

/** What WorkWall.open takes: the page's own ways to close and to grade. */
interface WorkWallOpenOpts {
  onClose?: () => void;
  onGrade?: (sid: string, studentIds: string[]) => void;
}

/** What the teacher picked on the Work tab, kept while the same student is shown. */
interface WorkTabPick {
  key: string;
  comp: string;
  state: string;
  cat: string;
  sort: string;
  [field: string]: string;
}

/** One piece with work in, on the Work tab. */
interface WorkTabPiece {
  a: FvAssessment;
  sub: FvWorkSubmission;
  pages: FvWorkFile[];
  at: string;
  secs: string[];
  state: string;
  cat: string;
}

/** The Work tab's data for one draw. */
interface WorkTabModel {
  pieces: WorkTabPiece[];
  sections: FvSection[];
  cats: { id: string; name?: string }[];
  counts: Record<string, number>;
  shown: WorkTabPiece[];
  pick: WorkTabPick;
}
