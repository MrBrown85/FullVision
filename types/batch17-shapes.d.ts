// Shapes for batch 17 of the strict-types work: the Learner Profile's student-voice parts
// (teacher/learner-profile.ts), the student's evidence page (teacher/student-evidence.ts), the
// personal comment writer (teacher/comment-personal.ts) and Returns on the Assignments page
// (teacher/assign-returns.ts). They list the fields those files read, written so they pass
// `tsc --strict`. The data getters are untyped, so each file casts what it reads to these at the
// call site. Types only; no running code reads this file.

// ── learner-profile ──

/** A question of a reflection, as the Learner Profile reads it (SdQuestion with its options). */
interface LpQuestion extends SdQuestion {
  options?: { labels?: string[]; subtitle?: string; [field: string]: unknown };
}

/** One question with the answer to it. */
interface LpItem {
  q: LpQuestion;
  v: SdAnswer | null;
}

/** One reflection the student wrote (StudentVoice.profile's reflections). */
interface LpEntry {
  kind: string;
  title?: string;
  theme?: string;
  at?: string;
  items: LpItem[];
}

/** The model StudentVoice.profile gives the Learner Profile. */
interface LpModel {
  about: SdAbout | null;
  checkin: SdCheckin | null;
  reflections: LpEntry[];
}

/** How many competency reflections a student wrote, and when the newest was saved. */
interface LpCompRefl {
  count: number;
  last: string | null;
}

/** One reflection on feedback (getStudentReflections), with the next piece the student sent work for. */
interface LpFeedbackRow {
  id?: string;
  assessment_id: string;
  enrollment_id?: string;
  makes_sense?: string | null;
  question?: string | null;
  plan?: string | null;
  went_well?: string | null;
  sent_at?: string | null;
  answer?: string | null;
  answered_at?: string | null;
  sense_now?: string | null;
  follow_up?: string | null;
  follow_up_answer?: string | null;
  follow_up_answered_at?: string | null;
  next?: { assessment_id: string; followed_plan: string | null } | null;
}

/** A student's newest plan in a class (getStudentLastPlan). */
interface LpLastPlan {
  assessment_id: string;
  plan: string;
  sent_at?: string | null;
}

/** Everything the Reflect on Feedback parts show (LearnerProfile.feedbackOf). */
interface LpFeedback {
  cid: string;
  sid: string;
  list: LpFeedbackRow[];
  count: number;
  pieces: Record<string, FvAssessment>;
  grades: Record<string, { text: string; level: number } | null>;
  returned: number;
  waiting: number;
  lastPlan: LpLastPlan | null;
}

/** What the Learner Profile's parts are drawn from. */
interface LpIn {
  model: LpModel;
  classLabel?: string;
  grade?: string | number;
  initials?: string;
  pronouns?: string;
  first: string;
  courseName?: string;
  goalCount?: number;
  compRefl?: LpCompRefl | null;
  feedback?: LpFeedback | null;
}

/** One entry of the profile's jump links. */
interface LpSection {
  id: string;
  label: string;
  when?: (o: LpIn) => boolean;
  sub: (o: LpIn) => string;
}

/** A competency reflection the student wrote (getReflections). */
interface LpCompReflection {
  text?: string;
  confidence?: unknown;
  date?: string;
}

// ── student-evidence ──

/** What the Observations timeline is laid out from (StudentEvidence's timelineLayout). */
interface SeTimelineOpts {
  today?: string;
  term?: { startsOn?: string; endsOn?: string; label?: string } | null;
  gapDays?: number;
}

/** One note on the timeline strip. */
interface SeMark {
  id: string;
  day: string;
  x: number;
  stack: number;
  shape: string;
  type: string;
}

/** A week or month tick under the strip. */
interface SeTick {
  day: string;
  x: number;
  label: string;
}

/** A stretch with no notes. */
interface SeGap {
  from: string;
  to: string;
  days: number;
  x0: number;
  x1: number;
  toToday: boolean;
}

/** Where every mark, tick and gap sits on the strip, as fractions of its width. */
interface SeLayout {
  start: string;
  end: string;
  spanDays: number;
  weekly: boolean;
  today: number | null;
  marks: SeMark[];
  ticks: SeTick[];
  gaps: SeGap[];
}

/** One entry of ObsCapture.competencyItems: a section break, or a competency. */
interface SeCoverItem {
  type?: string;
  id?: string;
  label?: string;
}

/** A competency with how many notes are linked to it. */
interface SeCover {
  id: string;
  label: string;
  n: number;
}

/** The notes of one month. */
interface SeMonth {
  key: string;
  label: string;
  obs: FvObservation[];
}

// ── comment-personal ──

/** A student on the roster, as the personal bank reads the names. */
interface CpStudent {
  id?: string;
  preferred?: string;
  preferredName?: string;
  firstName?: string;
  lastName?: string;
}

/** The pronouns of a student, as the slots stand for them. */
interface CpPronouns {
  subj: string;
  obj: string;
  poss: string;
  refl: string;
}

/** What the personal bank reads of a student's facts (CommentBank.facts). */
interface CpFacts {
  cid?: string;
  name?: string;
  family?: string;
  pronounsOnFile?: boolean;
  pronouns?: CpPronouns;
  comps?: Array<{ id: string; name?: string }>;
}

/** The options of suggest, compose and fromRows. */
interface CpOpts {
  /** Classmates' names, to keep out of a sentence. */
  others?: string[];
  /** Roster rows (default: the class's other students). */
  classmates?: CpStudent[];
  family?: string;
}

/** The student's details a sentence can be slotted with (entities). */
interface CpEnt {
  names: string[];
  p: CpPronouns | null;
  values: Record<string, string>;
  labels: Record<string, string[]>;
  /** A sentence typed for the bank may name a title without quotes. */
  loose?: boolean;
}

/** A change shown on a chip: what was swapped, and what it stands for. */
interface CpChip {
  from: string;
  to: string;
}

/** A slot found in a sentence, kept while the text is rebuilt. */
interface CpMark {
  slot: string;
  text: string | null;
  role?: string;
  cap?: boolean;
}

/** A sentence made a template (slotify). */
interface CpSlotified {
  text: string;
  slots: string[];
  chips: CpChip[];
  /** Per count slot, 'one' or 'many'. */
  counts: Record<string, string>;
}

/** The condition a template is bound to. */
interface CpCondition {
  step: string;
  part: string;
  group: string;
  family: string;
  when: Record<string, string | number | boolean>;
  needs: string[];
  claims: string[];
  comps?: Record<string, string[]>;
  counts?: Record<string, string>;
  general?: boolean;
  /** Written by the teacher for the bank: the lint was advice. */
  own?: boolean;
}

/** A template with the slots it uses and its condition. */
interface CpTemplate {
  text: string;
  slots: string[];
  condition: CpCondition;
}

/** A row of the Sentences card, as the personal bank reads it. */
interface CpRow {
  text: string;
  step?: string | null;
  s?: CbSentence | null;
  prov?: CbProv | null;
  edited?: boolean;
  classLine?: boolean;
}

/** What a compose() sentence is bound to: a row, or a part and case. */
interface CpBind {
  row?: CpRow | null;
  step?: string | null;
  when?: Record<string, string | number | boolean>;
  needs?: string[];
  claims?: string[];
  group?: string;
}

/** A sentence checked for the bank (suggest): a template with chips, or the reason it was left out. */
interface CpSuggestion {
  text: string;
  template?: CpTemplate;
  chips?: CpChip[];
  offered?: string;
  reason?: string;
}

/** What compose() gives back for the preview under the box. */
interface CpCompose {
  text: string;
  template: CpTemplate | null;
  chips: CpChip[];
  preview: string;
  offered: string;
  advice: string[];
  blocked: string;
}

/** A template kept in the teacher's bank (device copy and server row). */
interface CpKept {
  id: string;
  text: string;
  slots: string[];
  condition: Partial<CpCondition>;
  uses: number;
}

/** A server row of the comment-template table. */
interface CpServerRow {
  id: string;
  text: string;
  slots?: string[];
  condition?: Partial<CpCondition>;
  uses?: number;
}

/** What a window.v2 comment-template call resolves with. */
interface CpV2Res {
  data?: CpServerRow[] | CpServerRow;
}

/** A window.v2 comment-template call. */
type CpV2Fn = (...args: unknown[]) => Promise<CpV2Res | null | undefined>;

/** The suggestions kept on this device for a class's report. */
interface CpState {
  by: Record<string, { name: string; items: CpSuggestion[] }>;
  decided: Record<string, string>;
  status?: string;
  done?: boolean;
}

/** A suggestion waiting on the sheet, with the student it came from. */
interface CpPending extends CpSuggestion {
  key: string;
  sid: string;
  name: string;
  template: CpTemplate;
}

/** What the sheet shows (review). */
interface CpReview {
  pending: CpPending[];
  left: Array<{ text: string; reason: string }>;
  done: boolean;
  status: string;
}

/** What the sheet is opened for. */
interface CpSheetIn {
  cid: string;
  termId: string;
  order?: Array<string | number>;
  course?: string;
  total?: number;
}
