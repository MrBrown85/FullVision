// Shapes for teacher/report-questionnaire.ts, the Term Questionnaire's review screen, written so the
// file passes `tsc --strict`. Each lists the fields that file reads or writes, taken from where the
// objects are built: teacher/comment-bank.ts (facts, draft, draftMeta, staleness, context) and this file's
// own rows, claims and own-sentence box. The data getters (getStudents, getStudentTermRating) are untyped,
// so their results are cast at the call site to FvStudent and these. A bank object may carry more than
// is listed (the index signature lets those through). No running code reads this.

/** The pronouns of a student (ReportBlocks.getPronouns). */
type QnPronouns = {
  subj: string;
  obj: string;
  poss: string;
  refl?: string;
  verb?: string;
  capSubj?: string;
  onFile?: boolean;
};

/** Who a comment is about, for the realiser (_whoOf). */
interface QnWho {
  name: string;
  p?: QnPronouns | null;
  onFile: boolean;
}

/** A bank sentence (COMMENT_BANK.sentences) or one the teacher wrote (My Bank, a course set). */
interface QnSentence {
  id: string;
  part?: string | null;
  step?: string;
  group?: string;
  text?: string;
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
interface QnRaw {
  id: string;
  part?: string | null;
  step?: string | null;
  text: string;
  toks?: unknown;
  who?: QnWho;
  classLine?: boolean;
  kept?: boolean;
  /** Set on a row's copy of the sentence; a draft's own has none. */
  edited?: boolean;
}

/** What a draft sentence's claims were checked against (CommentBank.provenance). */
interface QnProv {
  sentenceId?: string;
  part?: string | null;
  claims?: string[];
  factKeys?: string[];
  values?: Record<string, unknown>;
  sources?: Record<string, unknown>;
  classLine?: boolean;
  kept?: boolean;
}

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

/** A comment part (PARTS), each with the draft steps it covers. */
interface QnPart {
  id: string;
  label: string;
  steps: string[];
}

/** One scored competency in the facts (compsOf in teacher/comment-bank.ts). */
interface QnComp {
  id: string;
  name: string;
  level: number;
  start: number;
  now: number;
  since: string;
  scores?: unknown[];
  iCans?: unknown[];
}

/** A piece of marked work in the facts. */
interface QnWork {
  id: string;
  title: string;
  d: string;
  v: number;
  pct: number | null;
  note?: string;
}

/** What the comment says about the grade (facts.grade). */
interface QnGrade {
  mode: string;
  letter: string | null;
  pct: number | string | null;
  next?: { min: number; letter: string } | null;
  basis: string;
  ieDeadline: string;
  ieDeadlineOk: boolean;
  ieAllowed?: boolean;
  marked: { mine: number; all: number };
  ell?: boolean;
  iep?: boolean;
  pieces?: unknown[];
  termPieces?: unknown[];
}

/** What FullVision has for one student's report (CommentBank.facts). */
interface QnFacts {
  cid: string;
  sid: string;
  name: string;
  first: string;
  pronouns: QnPronouns;
  comps: QnComp[];
  work: QnWork[];
  record: { total: number; handed: number; late: number; missing: number };
  notHandedIn: { count?: number; [field: string]: any };
  lastReport: { label: string; endsOn: string } | null;
  grade: QnGrade;
  levelText(v: number): string;
  focusId: string | null;
  habits: Record<string, number>;
  absent: number | null;
  late: number | null;
  voice: {
    goalStatus?: string;
    profile?: Record<string, Record<string, { q?: { teacher_only?: boolean; prompt?: string } }>> | null;
  };
  overall: number;
  family: Record<string, unknown>;
  classLines: Record<string, unknown>;
}

/** The bank's reading of the facts for one student (CommentBank.context). */
interface QnCtx {
  _f?: QnFacts;
  _p?: QnPronouns;
  _who?: QnWho;
  _path?: string | null;
  _extra?: QnSentence[];
  name?: string;
  picture?: unknown;
  _family?: string;
  _bestNote?: boolean;
  _picks?: QnPicks;
  _topSkill?: string;
  _evenWord?: string;
  _highestWord?: string;
  _habits?: Record<string, number>;
  habitsExcellent?: string;
  habitsGood?: string;
  habitToBuild?: string;
  habitsToBuild?: string;
  _nextSkill?: string;
}

/** A draft (CommentBank.draft, redrawHabits). */
interface QnDraft {
  text: string;
  sentences: QnRaw[];
  seed?: number;
  provenance?: QnProv[];
  ids?: string[];
  habits?: { before: string; after: string };
}

/** The record kept with a comment (term_rating.draft_meta, CommentBank.draftMeta). */
interface QnMetaSentence {
  id: string;
  text: string;
  step?: string;
  edited?: boolean;
  kept?: boolean;
  class_line?: boolean;
  earlier?: boolean;
  values?: Record<string, unknown>;
  sources?: Record<string, unknown>;
}
interface QnDraftMeta {
  v?: number;
  sentences?: QnMetaSentence[];
  teacher_text?: string[];
  name?: string;
  pronouns?: QnPronouns | null;
  pronoun_kept?: string[];
  pronoun_ok?: string[];
  name_kept?: string[];
  grade_kept?: string[];
  habit_choice?: unknown;
  approved_at?: string;
  facts_hash?: string;
}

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

/** A change on a draft row, with the row it is on (claimChanges). */
type QnClaim = QnChange & { row: number };

/** A sentence of a saved comment not yet matched to a bank sentence (recoverRows). */
interface QnPending {
  text: string;
  i: number;
  id?: undefined;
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

/** What page-reports.js hands configure(). */
interface QnConfigureOpts {
  activeCourse: string;
  renderReports: () => void;
  onLastStudent?: () => void;
  openEditStudent?: (cid: string, sid: string) => void;
}

/** The classmate whose comment shares sentences with this one (nearTwin). */
interface QnTwin {
  student: FvStudent;
  shared: number;
  pairs: number[][];
}

/** What the Teacher Comment card's switch offers (basisChoices). */
interface QnBasisChoices {
  ie: boolean;
  goals: string[];
  basis: string;
}

/** A Required part of the comment, as _requiredRowHtml draws it. */
interface QnRequiredPart {
  key: string;
  label: string;
  text?: string;
  source?: string;
}

/** A row's length in sentences, with its sentences joined (alignRows). */
interface QnUnitLen {
  len: number;
  text: string;
}

/** The old pronoun words to look for, and the sentences kept as they are (pronounCheck). */
interface QnPronounCheck {
  gone: string[];
  ok: string[];
}

/** The comment as it was, for an Undo toast (_snapshot). */
interface QnSnapshot {
  key: string;
  termId: string;
  text: string;
  rows: QnRow[];
  last: QnDraft | null;
  seed: number | undefined;
}

/** A sentence bank: COMMENT_BANK, or one passed in to draft from. */
interface QnBank {
  sentences: QnSentence[];
  retired?: QnSentence[];
}

/** Browse Sentences while its sheet is open (pageState._browse). */
interface QnBrowse {
  part: string;
  fits: boolean;
  q: string;
  open: Record<string, boolean>;
  openQ: Record<string, boolean>;
  init: Record<string, boolean>;
  gap: number | null;
  timer?: number;
}

/** What browseList takes. */
interface QnBrowseOpts {
  fits?: boolean;
  q?: string;
  usage?: Record<string, number>;
  inUse?: Record<string, boolean>;
  bank?: QnBank;
  own?: string[];
}

/** What a draft is built with beyond the context (_insertOpts, insertChoices). */
interface QnInsertOpts {
  path?: string | null;
  seed?: number;
  comments?: { sid: string; text: string; names: string[] }[];
  exclude?: string[];
  bank?: QnBank;
}

/** One of the student's shared answers a sentence can quote (wordsAnswers). */
interface QnWordsAnswer {
  key: string;
  label: string;
  question: string;
  text: string;
  status: string;
}

/** The control an action came from: only its data attributes and, for a box, its value are read. */
interface QnControl {
  dataset: DOMStringMap;
  value?: string;
}

/** What a sentence of the teacher's own is bound to (_ownCaseBind). */
interface QnBind {
  step?: string | null;
  when?: Record<string, string | number | boolean>;
  needs?: string[];
  group?: string;
  row?: QnRow | null;
}

/** What PersonalBank.compose gives back for the box under the line. */
interface QnCompose {
  template?: unknown;
  preview: string;
  offered: string;
  blocked?: string;
  advice: string[];
}

/** The box for a sentence of the teacher's own while it is open (pageState._own). */
interface QnOwn {
  where: string;
  mode: string;
  index?: number;
  gap?: number;
  step?: string;
  text: string;
  part: string;
  caseKey: string;
  from?: string;
  key: string;
}

/** What _ownOpen reads from its caller. */
interface QnOwnOpts {
  index?: number;
  gap?: string | number;
  step?: string;
  text?: string;
  part?: string;
}

/** A line the class can tick (CommentBank.supportChecklist, languageGoalsChecklist). */
interface QnLine {
  id: string;
  text: string;
  on?: boolean;
}

/** A support line, with what it fits. */
interface QnSupportLine extends QnLine {
  fits: unknown[];
}

/** A step of the draft (CommentBank.DRAFT_STEPS). */
interface QnStep {
  key: string;
  part: string;
  line?: string;
  groups: string[];
  prefer?: string;
  never?: string[];
}

/** Which observations the drawer shows (_obsView). */
interface QnObsView {
  shown: Record<string, boolean>;
  n: number;
  total: number;
  months: Record<string, number>;
  cp: string | null;
  filtering: boolean;
}

/** A sentence the + menu offers at a gap (insertChoices). */
interface QnChoice {
  step: string;
  part: string;
  label: string;
  id: string;
  s: QnSentence | null;
  classLine: boolean;
  text: string;
}

/** A case a Browse Sentences list is grouped under. */
interface QnCase {
  id: string;
  label: string;
}

/** One sentence under one case in Browse Sentences (browseList). */
interface QnBrowseRow {
  id: string;
  text: string;
  fits: boolean;
  used: number;
  mine: boolean;
  general: boolean;
  inUse: boolean;
  case: string;
  at: number;
}

/** A drawn observation in the drawer, with what it is searched by (_obsIndex). */
interface QnObsRow {
  ob: FvObservation;
  day: string;
  month: string;
  hay: string;
}

/** A row built from a bank sentence: it always has the draft sentence and its provenance. */
type QnBankRow = QnRow & { raw: QnRaw; prov: QnProv };
