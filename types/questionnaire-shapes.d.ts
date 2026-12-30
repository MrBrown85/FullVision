// Shapes for teacher/report-questionnaire.ts, the Term Questionnaire's review screen, written so the
// file passes `tsc --strict`. Each lists the fields that file reads or writes, taken from where the
// objects are built: shared/comment-bank-engine.ts (facts, draft, draftMeta, staleness, context) and this file's
// own rows, claims and own-sentence box. The data getters (getStudents, getStudentTermRating) are untyped,
// so their results are cast at the call site to FvStudent and these. A bank object may carry more than
// is listed (the index signature lets those through). No running code reads this.

/** The pronouns of a student (ReportBlocks.getPronouns). */
type QnPronouns = CbPronouns;

/** A bank sentence (COMMENT_BANK.sentences) or one the teacher wrote (My Bank, a course set). */
interface QnSentence extends CbSentence {
  claims?: string[];
  mine?: boolean;
  needs?: string[];
  habit?: string;
  level?: number;
  when?: Record<string, string | number | boolean>;
  setCase?: string;
  setComp?: string;
  general?: boolean;
  subjects?: string[];
  standing?: string;
  story?: string;
  skill?: string;
}

/** A sentence of a draft (CommentBank.draft's sentences), also kept on its row as `raw`. */
type QnRaw = CbRaw;

/** What a draft sentence's claims were checked against (CommentBank.provenance). */
type QnProv = CbProv;

/** One sentence of the comment on screen, as the Sentences card keeps it (the `_rows` map). */
interface QnRow {
  id: string;
  step: string | null;
  text: string;
  /** The text as the bank filled it; null for the teacher's own. */
  drafted: string | null;
  edited: boolean;
  raw: QnRaw | null;
  prov: QnProv | null;
  s: QnSentence | null | undefined;
  classLine: boolean;
  earlier?: boolean;
  kept?: boolean;
  placeholder?: boolean;
  /** The key of the student's own answer a words row quotes. */
  words?: string;
  /** The bank sentence a typed row was put in from, when it did not fit. */
  from?: string;
  /** The box of the Sentences card a row sits in (ReportWcParts.BOX_STEPS). */
  inBox?: string;
  /** A row the app derived rather than drafted (the "close to" sentence). */
  derived?: boolean;
}

/** One scored competency in the facts (compsOf in shared/comment-bank-engine.ts). */
interface QnComp extends CbComp {}

/** What FullVision has for one student's report (CommentBank.facts). */
interface QnFacts extends CbFacts {}

/** The bank's reading of the facts for one student (CommentBank.context). */
interface QnCtx extends CbCtx {
  habitsExcellent?: string;
  habitsGood?: string;
  habitToBuild?: string;
  habitsToBuild?: string;
}

/** What the rating holds: a record from before a field was added lacks it. */
type QnDraftMeta = Partial<CbMeta>;

/** One change an approved comment or a draft row shows (staleness, pronounChanges, nameChanges, claimChanges). */
interface QnChange {
  kind: string;
  before: string;
  after: string | null;
  id?: string | null;
  i?: number;
  row?: number;
  now?: string;
  keptAsApproved?: boolean;
  /** A class sentence's name (kind 'class'). */
  key?: string;
}

/** An approved comment that no longer matches (staleFor). */
interface QnStale {
  changes: QnChange[];
  pieces?: unknown[];
  hasGrade?: boolean;
  gradeChanged?: boolean;
  renamed?: string | null;
}

/** The student's own term rating, as the getters return it. */
interface QnRating {
  narrative?: string;
  approvedAt?: string;
  habits?: Record<string, number>;
  draftMeta?: QnDraftMeta | null;
  reportingBasis?: string;
  ieDeadline?: string | null;
  focusSectionId?: string | null;
  mentionAssessments?: string[];
  strengths?: string[];
}

/** The attendance totals (getTermAttendance). */
interface QnAttendance {
  absences: number | null;
  lates: number | null;
  prevAbsences?: number | null;
  prevLates?: number | null;
  [field: string]: number | string | boolean | null | undefined; // also each field's PrevTerm and ThisTerm (shared/data-term-ratings.ts getTermAttendance)
}
