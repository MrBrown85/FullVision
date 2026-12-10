// Shapes for the strict-typing batch 24: shared/obs-card.js, teacher/competency-evidence.js,
// teacher/markup.js, shared/photo-shrink.js, shared/data-student-cards.js, shared/data-feedback-live.js,
// teacher/student-page-students.js and teacher/report-scores.js.
// Types only; no running code reads this.

/** Term ratings as the observation card reads them: student id, then term id, then the observations a rating quotes. */
type OcTermRatings = Record<string, Record<string, { mentionObs?: string[] } | null | undefined> | null | undefined>;

/** The class-wide facts one observation card needs (ObsCard.context). */
interface OcContext {
  cid: string;
  quoted: Record<string, number[]>;
  hasTerms: boolean;
  sameCapture: Record<string, (string | undefined)[]>;
  studentsById: Record<string, FvStudent>;
}

/** Options for ObsCard.context. */
interface OcContextOpts {
  hidden?: Record<string, unknown>;
  all?: FvObservation[];
}

/** What ObsCard.parts works out for one card. */
interface OcParts {
  name: string;
  withText: string;
  quoted: string | null;
  private: boolean;
  context: string;
  assessment: string;
}

/** Options for ObsCard.html. */
interface OcHtmlOpts {
  showStudent?: boolean;
  action?: string | null;
  when?: 'time' | 'date' | 'day';
  readOnly?: boolean;
  tabindex?: number | string;
  className?: string;
  title?: string;
  veiled?: boolean;
  followUps?: boolean;
  filters?: boolean;
}

/** Options for ObsCard.typeBandHtml. */
interface OcBandOpts {
  value?: string | null;
  action?: string;
  right?: string;
  tabAttrs?: (key: string) => string;
}

/** Options for ObsCard.contextMenuHtml. */
interface OcMenuOpts {
  id: string;
  value?: string | null;
  open?: boolean;
  labelledBy?: string;
  toggleAction?: string;
  pickAction?: string;
  toggleAttrs?: string;
  pickAttrs?: (key: string) => string;
}

/** A cached date formatter: Intl's format, with an unreadable date turned into text. */
interface OcFormatter {
  format(d: Date): string;
}

/** A reporting term's date range, as the evidence drawer limits observations to it. */
interface CevTerm {
  startsOn?: string;
  endsOn?: string;
}

/** A score line in the evidence list. */
interface CevScoreRow {
  kind: 'score';
  date: string;
  created?: string;
  score: FvScoreEntry;
  _i?: number;
}

/** An observation line in the evidence list. */
interface CevObsRow {
  kind: 'obs';
  date: string;
  created?: string;
  ob: FvObservation;
  _i?: number;
}

/** One line of a competency's evidence list. */
type CevRow = CevScoreRow | CevObsRow;

/** What the drawer lists for one student's competency. */
interface CevEvidence {
  scores: FvScoreEntry[];
  obs: FvObservation[];
  rows: CevRow[];
}

/** The override that sets a competency's level by hand. */
interface CevOverride {
  level: number;
  reason?: string;
}

/** Options for CompetencyEvidence.drawerHtml. */
interface CevDrawerOpts {
  ev?: CevEvidence;
  map?: Record<string, FvAssessment>;
  later?: boolean;
}

/** The piece and student the grader's work pane shows (teacher/markup.js). */
interface MuCtx {
  cid: string;
  aid: string;
  sid: string;
  version: number | string;
}

/** A set of marks on one page. */
interface MuMarks {
  marks: MkMark[];
}

/** One page's Undo and Redo history (MarkupDraw.history). */
interface MuHist {
  now(): MuMarks;
  push(next: MuMarks): void;
  reset(marks: MuMarks): void;
  canUndo(): boolean;
  canRedo(): boolean;
  undo(): boolean;
  redo(): boolean;
}

/** A pen or eraser drag in progress. */
interface MuDrag {
  fileId: string;
  surface: HTMLElement;
  line?: MkStroke;
  erased?: string[];
}

/** A note being written. */
interface MuPending {
  fileId: string;
  x: number;
  y: number;
}

/** The tools while they are down. */
interface MuState extends MuCtx {
  tool: string;
  color: string;
  hists: Record<string, MuHist>;
  revs: Record<string, number>;
  gens: Record<string, number>;
  chain: Record<string, Promise<void>>;
  at: string | null;
  pending: MuPending | null;
  drag: MuDrag | null;
  msg: string;
  edited: boolean;
}

/** Who sees the marks: a chip and the whole sentence. */
interface MuSees {
  chip: string;
  line: string;
}

/** A note as MarkupDraw.notes lists it. */
interface MuNote {
  id: string;
  n: number;
  x?: number;
  y?: number;
  text?: string;
}

/** An element the pane has marked as bound or drawn (private flags this file keeps on the DOM). */
interface MuFlagged extends HTMLElement {
  _markupBound?: boolean;
  _markupLoad?: boolean;
  _html?: string;
  _at?: MuPending;
}
