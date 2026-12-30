// Shapes for batch 17 of the strict-types work: the Learner Profile's student-voice parts
// (teacher/learner-profile.ts), the student's evidence page (teacher/student-evidence.ts), the
// personal comment writer (shared/comment-personal.ts) and Returns on the Assignments page
// (teacher/assign-returns.ts). They list the fields those files read, written so they pass
// `tsc --strict`. The data getters are untyped, so each file casts what it reads to these at the
// call site. Types only; no running code reads this file.

// ── learner-profile ──

// ── student-evidence ──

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
