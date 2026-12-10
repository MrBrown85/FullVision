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
