// Shapes for teacher/comment-bank.ts, the Comment Bank engine, written so the file passes `tsc --strict`.
// Each lists the fields the file reads or writes, taken from where the objects are built (facts, compsOf,
// context, draft, provenance, draftMeta). The data getters and the sentence bank (COMMENT_BANK) are untyped,
// so their results are cast at the call site. No running code reads this.

/** The pronouns of a student (ReportBlocks.getPronouns). */
type CbPronouns = {
  subj: string;
  obj: string;
  poss: string;
  refl?: string;
  verb?: string;
  capSubj?: string;
  onFile?: boolean;
};

/** Who a comment is about, for the realiser (whoOf). */
interface CbWho {
  name: string;
  p?: CbPronouns | null;
  onFile: boolean;
}

/** A bank sentence (COMMENT_BANK.sentences), a course-set sentence or one the teacher wrote. */
interface CbSentence {
  id: string;
  part?: string | null;
  step?: string;
  group: string;
  text: string;
  needs?: string[];
  claims?: string[];
  when?: Record<string, string | number | boolean>;
  subjects?: string[];
  except?: string[];
  maxWords?: number;
  comps?: Record<string, string[]>;
  counts?: Record<string, string>;
  mine?: boolean;
  browse?: boolean;
  specific?: number;
  src?: string;
  setCase?: string;
  setComp?: string;
  general?: boolean;
  advises?: boolean;
  generate?: boolean;
  afterEven?: boolean;
  habit?: string;
  level?: number;
}

/** The sentence bank (COMMENT_BANK, or a bank passed in opts). */
interface CbBank {
  sentences: CbSentence[];
  retired?: CbSentence[];
  parts: { id: string; title: string }[];
}

/** What a slot was filled with: the words, a number or a switch (provenance, valuesIn). */
type CbValue = string | number | boolean;
type CbValues = Record<string, CbValue>;

/** One dated mark in a competency (compsOf). */
interface CbScore {
  id: string;
  v: number;
  d: string;
  title: string;
}

/** What strongestOf and nextStepOf read of a competency: the student page hands them its own skill objects too. */
interface CbRanked {
  bankId: string | null;
  level: number;
  scores: unknown[];
}

/** One scored competency in the facts (compsOf). */
interface CbComp {
  id: string;
  name: string;
  bankId: string | null;
  scores: CbScore[];
  termScores: CbScore[];
  start: number;
  now: number;
  since: string;
  level: number;
  iCans: string[];
}

/** A piece of marked work in the facts. */
interface CbWork {
  id: string;
  title: string;
  d: string;
  v: number;
  pct: number | null;
  note: unknown;
}

/** What the comment says about the grade (facts.grade). */
interface CbGrade {
  mode: string;
  letter: string | null;
  pct: number | null;
  next: { min: number; letter: string } | null;
  pieces: CbPiece[];
  termPieces: CbPiece[];
  basis: string;
  ieDeadline: string;
  ieDeadlineOk: boolean;
  ieAllowed: boolean;
  marked: { mine: number; all: number };
  ell: boolean;
  iep: boolean;
}

/** A scored piece with its percent (facts.grade.pieces). */
interface CbPiece {
  id: string;
  d: string;
  pct: number;
}

/** The work labelled Missing (notHandedIn). */
interface CbNotHandedIn {
  count: number;
  titles: string[];
  groups: { name: string; count: number }[];
}

/** What FullVision has for one student's report (CommentBank.facts). */
interface CbFacts {
  cid: string;
  sid: string;
  name: string;
  first: string;
  course: string;
  family: string;
  pronouns: CbPronouns & { refl: string };
  pronounsOnFile: boolean;
  comps: CbComp[];
  work: CbWork[];
  record: { total: number; handed: number; late: number; missing: number };
  notHandedIn: CbNotHandedIn;
  missingOutsideTerm: number;
  lastReport: { label: string; endsOn: string } | null;
  voice: CbVoice;
  confidence: { id: string; name: string; c: number }[];
  overall: number;
  standing: string;
  letter: string;
  grade: CbGrade;
  levelText(v: number): string;
  defaultFocusId: string | null;
  focusId: string | null;
  bestPickId: string | null;
  strengthPickId: string | null;
  absent: number | null;
  late: number | null;
  absentTerm?: number | null;
  lateTerm?: number | null;
  habits: Record<string, number>;
  enrolled: string;
  classStart: string;
  termStart: string;
  classLines: CbClassLines;
}

/** The student's own words (StudentVoice) behind the facts. */
interface CbVoice {
  entries: unknown[];
  profile: CbProfile | null;
  good: string;
  hard: string;
  goal: string;
  goalStatus: string;
  plan: string;
  private: string;
}

/** The teacher's lines for a class and a student (classLines). */
interface CbClassLines {
  support: CbLine[];
  pick: string | null;
  languageGoals: CbLine[];
  goalPick: string | null;
  closing: string;
  late: string;
}

/** A line the teacher ticked for a class (supportChecklist, languageGoalsChecklist). */
interface CbLine {
  id: string;
  text: string;
  own: boolean;
  on: boolean;
  fits?: string[];
  families?: string[];
}

/** The teacher's picks for one report (the Term Questionnaire). */
interface CbPicks {
  habits?: Record<string, number>;
  focus?: string | null;
  ican?: number;
  habitChoice?: unknown;
}

/**
 * The bank's reading of the facts for one student (CommentBank.context): the slot values a sentence
 * needs, by slot name, and the underscored fields the engine keeps beside them.
 */
interface CbCtx {
  _f?: CbFacts | null;
  _picks?: CbPicks;
  _p?: CbPronouns | null;
  _who?: CbWho;
  _extra?: CbSentence[];
  _habits?: Record<string, number>;
  _facts?: Record<string, string[]>;
  _compNames?: Record<string, string[]>;
  _toks?: Record<string, unknown>;
  _evenSkills?: CbSkill[];
  _highestSkills?: CbSkill[];
  _bestNote?: boolean;
  _evenWord?: string;
  _family?: string;
  _grade?: string;
  _habitAlone?: string;
  _highestSkill?: string;
  _highestWord?: string;
  _ieProblem?: string;
  _nextSkill?: string;
  _path?: string | null;
  _rated?: Record<string, number>;
  _standing?: string;
  _strengthWord?: string;
  _strongSkill?: string;
  _topSkill?: string;
  closingLine?: string;
  evenResults?: string;
  evenSkill?: string;
  highestSkill?: string;
  languageGoalLine?: string;
  lateLine?: string;
  missingWork?: string;
  name?: string;
  picture?: string;
  pieceComp?: string;
  pieceSkill?: string;
  progressSkill?: string;
  strength?: string;
  strengths?: string;
  supportLine?: string;
}

/** What a sentence asserted and what it was filled from (CommentBank.provenance). */
interface CbProv {
  sentenceId: string;
  part?: string | null;
  claims: string[];
  factKeys: string[];
  values: CbValues;
  /** A class line's record has none. */
  sources?: Record<string, string[]>;
  classLine?: boolean;
  kept?: boolean;
}

/** A course set's wording for a competency (setEntry). */
interface CbSetEntry {
  key: string;
  phrase: string;
  steps: Record<string, string>;
  strength: string[];
  next: Record<string, string>;
  home: string;
  sensitive: boolean;
}

/** The skill a competency stands for, by label or bank id (skillOf, skillFor, bankEntry). */
interface CbSkillRow {
  key: string;
  name: string;
  skill: string;
  steps?: Record<string, string> | null;
  set?: CbSetEntry;
}

/** A skill tied to the competency it was found for (nextSkillOf, strengthSkills, progressOf and the like). */
interface CbSkill extends Omit<CbSkillRow, 'name'> {
  name?: string;
  comp: CbComp;
  word?: string;
  from?: string;
  to?: string;
  gain?: number;
  text?: string;
  label?: string;
  ids?: string[];
  all?: boolean;
}

/** One step of a draft (DRAFT_STEPS). */
interface CbStepDef {
  key: string;
  part: string;
  groups?: string[];
  says?: string;
  prefer?: string | string[];
  preferSoft?: boolean;
  line?: string;
  after?: string;
  template?: boolean;
  never?: string[];
  ie?: boolean;
}

/** A realiser token: a word, a student reference, a verb in two forms or a slot's value. */
type CbTok = import('../teacher/comment-realiser.ts').Token;

/** The habits part for families (habitPlan). */
interface CbHabitPlan {
  lead: { slot: string; keys: string[] } | null;
  more: { slot: string; keys: string[] } | null;
  help: string[];
  ie: string[];
}

/** The options the bank's entry points take, each one used by only some of them. */
interface CbOpts {
  bank?: CbBank;
  story?: boolean;
  first?: boolean;
  quiet?: boolean;
  seed?: number;
  prev?: Partial<CbMeta>;
  previous?: string;
  kept?: Record<string, string>;
  exclude?: string[];
  order?: string[];
  steps?: Record<string, boolean>;
  comments?: { sid: string; text: string }[];
  uses?: Record<string, number>;
  angleUses?: Record<string, number>;
  students?: FvStudent[];
  termId?: string;
  more?: Record<string, boolean>;
  approvedAt?: string;
  min?: number;
  lines?: string[];
  cid?: string;
  text?: string;
}

/** What a best-piece sentence is built from (bestPieceTokens, bestPieceSentence). */
interface CbBestPiece {
  title: string;
  note: unknown;
  skill: string;
  name?: string;
  pronouns?: CbPronouns;
  onFile?: boolean;
}

/** What the comment says about the grade (gradeOf). */
interface CbGradeSay {
  kind: string;
  letter?: string;
  standing?: string;
  next?: string;
  word?: string;
}

/** One dated mark or percent, for a trend. */
interface CbPoint {
  d: string;
  v: number;
}

/** What the stories are told from (angleFacts). */
interface CbAngleFacts {
  letter: string;
  ie: boolean;
  scored: number;
  missing: number;
  total: number;
  strongWork: boolean;
  climb: boolean;
  slide: boolean;
  split: boolean;
  growing: number;
  good: boolean;
  high: boolean;
  low: boolean;
  joinedLate: boolean;
}

/** A sentence the teacher asked to keep, by step (_kept). */
interface CbKept {
  id: string;
  text: string;
  s: CbSentence | null;
}

/** A sentence of a draft, as _compose makes it and the realiser returns it. */
interface CbRaw {
  id: string;
  part?: string | null;
  step?: string | null;
  text: string;
  toks?: CbTok[] | null;
  who?: CbWho;
  kept?: boolean;
  classLine?: boolean;
  /** Set on a row's copy of the sentence; a draft's own has none. */
  edited?: boolean;
}

/** What a draft says of a sentence it swapped or dropped (verify). */
interface CbReplaced {
  sentenceId: string;
  failed: string[];
  by: string | null;
}

/** A draft (CommentBank.draft, redrawHabits, verify). */
interface CbDraft {
  text: string;
  sentences: CbRaw[];
  provenance: CbProv[];
  replaced?: CbReplaced[];
  ids?: string[];
  seed?: number;
  angle?: string | null;
  short?: boolean;
  habits?: { before: string; after: string };
}

/** The marks a comment rests on, by fact key (marksOf). */
type CbMarks = Record<string, { t: string; m: string }>;

/** One sentence of the record kept with an approved comment (draftMeta). */
interface CbMetaSentence {
  id: string;
  part: string | null;
  step: string | null;
  text: string;
  edited: boolean;
  kept?: boolean;
  earlier?: boolean;
  class_line?: boolean;
  values?: CbValues;
  sources?: Record<string, string[]>;
}

/** The record kept with an approved comment (draftMeta, term_rating.draft_meta). */
interface CbMeta {
  v: number;
  sentences: CbMetaSentence[];
  slots: CbValues;
  class_sentences: Record<string, string>;
  facts_hash: string;
  marks: CbMarks;
  approved_at: string | null;
  pronouns?: CbPronouns;
  name?: string;
  class_seen?: Record<string, string>;
  teacher_text?: string[];
  pronoun_kept?: string[];
  pronoun_ok?: string[];
  name_kept?: string[];
  grade_kept?: string[];
  habit_choice?: unknown;
}

/** One of the six habits (HABITS): its names, and each `form` of its wording (build, does, do, and `say`). */
interface CbHabit {
  key: string;
  name: string;
  hint: string;
  desc: string;
  say: Record<string, string>;
  [form: string]: string | Record<string, string>;
}

/** A comment as the bank is given it: a string, or the comment of one student (usedBy, classUsage). */
type CbCommentIn = string | { sid?: unknown; text?: unknown } | null | undefined;

/** One sentence of the comment on screen, as the Term Questionnaire keeps it (draftMeta reads these). */
interface CbRow {
  id: unknown;
  step: string | null;
  text: unknown;
  edited: boolean;
  raw?: CbRaw | null;
  prov?: CbProv | null;
  classLine?: boolean;
  kept?: boolean;
  earlier?: boolean;
}

/** One change an approved comment shows (staleness). */
interface CbChange {
  kind: string;
  /** The sentence's place in the kept record; a class sentence has none. */
  i?: number;
  row?: number;
  key?: string;
  before: string;
  after?: string | null;
  id?: string | null;
  now?: string;
  keptAsApproved?: boolean;
}

/** An approved comment that no longer matches the facts (staleness). */
interface CbStale {
  changes: CbChange[];
  pieces?: unknown[];
  hasGrade?: boolean;
  gradeChanged?: boolean;
  renamed?: string | null;
}

/** A support line the bank offers (SUPPORT_LINES). */
interface CbSupportDef {
  id: string;
  text: string;
  fits: string[];
  families?: string[];
  src?: string;
}

/** A Language Goals line the bank offers (LANGUAGE_GOAL_LINES). */
interface CbGoalDef {
  id: string;
  text: string;
  src?: string;
}

/** One answer in the student's voice profile (StudentVoice.profile). */
interface CbAnswer {
  v?: { text?: unknown } | null;
  /** The question it answers (the Learner Profile's, with who may read it). */
  q?: { prompt?: string; teacher_only?: boolean } | null;
}

/** What StudentVoice.profile reads out of a student's entries. */
interface CbProfile {
  about?: Record<string, CbAnswer>;
  checkin?: Record<string, CbAnswer>;
}

/** The attendance totals for a report (getTermAttendance). */
interface CbAttendance {
  absences: number | null;
  lates: number | null;
  termUnknown?: boolean;
  absencesThisTerm?: number | null;
  latesThisTerm?: number | null;
}

/** A skill, or a plain label, named for a piece or an alternative strength (bestPieceSkillOf, altStrengthOf). */
interface CbPieceSkill {
  comp: CbComp;
  key: string;
  skill?: string;
  label?: string;
}

/** One classmate's comment, for the near-identical check (nearIdentical). */
interface CbComment {
  sid: string;
  text: string;
  names?: string[];
  name?: string;
}

/** How far a competency rose over the term, said as a skill (progressOf). */
interface CbProgress extends CbSkill {
  from: string;
  to: string;
  gain: number;
}

/** The parts of a draft verify() reads, and a draft is made from. */
type CbDraftParts = Pick<CbDraft, 'sentences' | 'provenance'>;

/** One sentence offered in the Comment Bank column (parts). */
interface CbBankRow {
  id: string;
  group: string;
  text: string;
  added: boolean;
  used: number;
  crowded: boolean;
  at: number;
  first?: boolean;
  meta?: string;
}

/** CommentBank.facts as the grader calls it: the scoped wrapper hides its arguments, and the term is left to the class's current one. */
type CommentBankFacts = typeof CommentBank & { facts(cid: string, student: FvStudent, termId?: string): CbFacts };
