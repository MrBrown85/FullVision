// The Quiz card on the assessment form: the model teacher/quiz-builder.ts keeps and the files beside it
// (teacher/quiz-creator*.ts, teacher/quiz-card-*.ts) read and change, and the results screen's model.

/** One choice (or Ordering item, or Matching extra match) of a question. */
interface QzChoice {
  id: string;
  text: string;
}

/** The spelling and answer rules a Short Answer, Fill in the Blanks, Matching or Ordering key carries. */
interface QzRules {
  ignore_caps?: boolean;
  ignore_spaces?: boolean;
  ignore_accents?: boolean;
  others?: string;
  score?: string;
  unit_required?: boolean;
  missing_unit?: string;
  [rule: string]: unknown;
}

/** One pair of a Matching question: the item, its match, and what the pair had when saved. */
interface QzPair {
  id: string;
  l: string;
  m: string;
  r: string;
  was?: string;
}

/** One question as the open form holds it (teacher/quiz-builder.ts _newQ and _fromReply). The kinds' own fields (from
 *  answers down) are set by each kind's fresh() and fromSaved(), so they are typed as present: read them only for the kind
 *  that owns them. */
interface QzQuestion {
  k: string;
  id: string | null;
  kind: string;
  prompt: string;
  choices: QzChoice[];
  multiple: boolean;
  points: string;
  tag: string | null;
  answer: string | boolean | string[] | null;
  within: string;
  why: string;
  answered: boolean;
  left: boolean;
  answers?: string[] | null;
  rules?: QzRules | null;
  sentence: string;
  alts: string[];
  ids: string[];
  bank?: boolean;
  saved?: number | string;
  pairs: QzPair[];
  decoys: QzChoice[];
  reuse?: boolean;
  score?: string;
  steps?: boolean;
  unit?: string;
  fractions?: boolean;
  unitReq?: boolean;
  missing?: string;
  unitWas?: string;
  fracWas?: boolean;
  long?: boolean;
  byLevel?: boolean;
  levels?: string[] | null;
  levelsOwn?: boolean;
  levelsTag?: string | null;
  levelsReady?: boolean;
  picture: string | null;
  alt?: string | null;
  picBusy?: boolean;
  picOpen?: boolean;
  picErr?: string;
  ps: string | null;
  ptsWas?: string;
  key?: QzKey;
}

/** One passage of the quiz as the form holds it. */
interface QzPassage {
  k: string;
  id: string | null;
  title: string;
  text: string;
  left: boolean;
}

/** What the Undo bar keeps. */
interface QzUndo {
  text: string;
  qs: QzQuestion[];
  k: string;
  unchange?: string;
  ps?: QzPassage[];
}

/** The creator's own state on the form (teacher/quiz-creator.ts ui). */
interface QzUi {
  menu: string;
  undo: QzUndo | null;
  was: { k: string; q: QzQuestion } | null;
  changed: Record<string, string>;
  ev: string;
  set: string;
  reading: boolean;
  unread: boolean;
  pvLv?: boolean;
  psHide?: Record<string, boolean>;
  spelling?: string;
  test?: { k: string; text: string };
}

/** The quiz's settings (shared/data-quizzes.ts quizDefaults, and what a saved quiz adds). */
interface QzSettings {
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  tries: number;
  counts: string;
  shows: string;
  add_total: boolean;
  after_due: string;
  accept_until: string | null;
  corrections: string | null;
  [setting: string]: unknown;
}

/** The open form's quiz (teacher/quiz-builder.ts _fresh). */
interface QzForm {
  cid: string;
  aid: string | null;
  isNew: boolean;
  picked: boolean;
  existed: boolean;
  loading: boolean;
  base: string;
  settings: QzSettings;
  qs: QzQuestion[];
  passages: QzPassage[];
  psOpen?: string | null;
  open: string | null;
  tried: boolean;
  msg: string;
  preview: boolean;
  seq: number;
  dropOk: boolean;
  sig: string;
  note: string;
  ready: QzReady | null;
  modeTouched: boolean;
  maxBefore: string | null;
  updatedAt: string | null;
  stale: boolean;
  fresh: QuizReply | null;
  ui?: QzUi;
  firstPass?: boolean;
  startMode?: string;
  startDue?: string;
  startCollab?: string;
  startTags?: string[];
  pageCard?: boolean;
}

/** A right answer as save_quiz takes it: a choice's ids, a True or False, a number, a Short Answer's accepted
 *  answers, or a blank's or an item's by id. */
type QzAnswer = string | number | boolean | string[] | Record<string, string | string[]> | null;

/** A question's key as save_quiz takes it. */
interface QzKey {
  answer: QzAnswer;
  tolerance: number | null;
  why: string | null;
  rules?: QzRules | null;
}

/** The kind's own part of a question as save_quiz takes it. */
interface QzBody {
  parts?: (string | { id: string })[];
  bank?: string[];
  items?: { id: string; text: string }[];
  reuse?: boolean;
  long?: boolean;
  levels?: string[];
  unit?: string;
  fractions?: boolean;
  picture?: string;
}

/** One question of p_quiz, or of list_quiz's shape for calc.js (teacher/quiz-builder.ts _questionOut). */
interface QzOut {
  id?: string | null;
  kind: string;
  prompt: string;
  multiple?: boolean;
  points: number;
  tag_id: string | null;
  key: QzKey;
  choices?: QzChoice[];
  body?: QzBody;
  passage_id?: string | null;
}

/** p_quiz: what save_quiz takes. */
interface QzPayload {
  updated_at: string | null;
  shuffle_questions: boolean;
  shuffle_choices: boolean;
  tries: number;
  counts: string;
  shows: string;
  add_total: boolean;
  after_due: string;
  accept_until: string | null;
  corrections?: string | null;
  questions: QzOut[];
  passages?: { id: string | null; title: string; text: string }[];
}

/** The save as read when the form's check passed. */
interface QzReady {
  payload: QzPayload;
  tags: string[];
}

/** One competency of the piece, as the form ticks it. */
interface QzTag {
  id: string;
  code: string;
  name: string;
}

/** What is wrong with a question, beside its field. */
interface QzProblem {
  field: string;
  text: string;
}

/** The builder's readers, handed to the drawing and each kind's file (teacher/quiz-builder.ts, QuizCreatorDraw.make). */
interface QzReaders {
  state: () => QzForm;
  draw: (focusSel?: string) => void;
  newQ: (kind?: string) => QzQuestion;
  shapeFor: (q: QzQuestion) => void;
  redrawBelow: (k: string, part?: string) => void;
  accepted: (q: QzQuestion) => string[];
  kinds: () => { kind: string; label: string }[];
  tags: () => QzTag[];
  tagOn: (tag: string | null) => boolean;
  mode: () => string;
  collab: () => string;
  scoringOk: () => boolean;
  problems: (q: QzQuestion) => QzProblem[];
  quizProblem: () => string;
  total: () => number;
  pts: (q: QzQuestion) => number;
  limits: () => QuizDataApi['LIMITS'];
  act: { type: string; copy: string; up: string; down: string; del: string };
  minForSuggestion: number;
  due: () => string;
  untilOk: () => boolean;
  afterDueRow: () => string;
  blocked: () => string;
  canAdd: () => boolean;
}

/** The board's 16 px icons by name (teacher/quiz-creator-draw.ts). */
type QzIcons = Record<string, string>;

/** The drawing's shared pieces (teacher/quiz-creator-draw.ts), handed to the kinds' files. */
interface QzPieces {
  err: (q: QzQuestion, field: string) => string;
  bad: (q: QzQuestion, field: string) => string;
  tag: (id: string | null) => QzTag | null;
  menu: (id: string, label: string, items: string, where?: string) => string;
  radio: (qc: string, k: string, v: string, icon: string, label: string, on: boolean) => string;
  qMenu: (where: string, q: QzQuestion, i: number) => string;
  mi: (qc: string, k: string, icon: string, label: string, off: boolean, cls?: string) => string;
}

/** The open results screen (teacher/quiz-results.ts open). */
interface QzResultsScreen {
  cid: string;
  aid: string;
  view: string;
  sel: { sid: string; tagId: string | null } | null;
  changes: Record<string, QuizWant>;
  tryOf: Record<string, number>;
  done: QuizDone | null;
  overlay: HTMLElement;
  opener: HTMLElement | null;
  onClose: (() => void) | null;
  loading: boolean;
}

/** What the creator hands its keys file (teacher/quiz-creator.ts _wire). */
interface QzCreatorActions {
  on: () => boolean;
  state: () => QzForm;
  ui: () => QzUi;
  q: (k: string) => QzQuestion | null;
  draw: (sel?: string) => void;
  api: () => QzReaders;
  open: (k: string) => void;
  add: (kind: string) => void;
  copy: (k: string) => void;
  move: (k: string, d: number) => void;
  remove: (k: string) => void;
  undo: () => void;
  commit: () => string | null;
  rowSel: (k: string) => string;
}

/** What calc.js quizSuggestions answers for one student's tries. */
type QzSuggestions = ReturnType<typeof import('../shared/calc.ts').quizSuggestions>;

/** One competency (or the points) cell of a student's row on the results screen, with what the screen adds. */
type QzCell = QzSuggestions['competencies'][number] & {
  held: { level: number; mod: number; outOf?: number | null } | null;
  suggested: { level: number; mod: number } | null;
  shown: { level: number; mod: number } | null;
  changed: boolean;
  newer: boolean;
};

/** One student on the results screen (teacher/quiz-results.ts model). */
interface QzResultsStudent {
  sid: string;
  name: string;
  first: string;
  status: string | null;
  locked: boolean;
  row: { sent: number; tries: QuizTryRow[]; in_progress: boolean; reopened: boolean };
  sug: QzSug;
  cells: QzCell[];
  heldPoints: { value: number | null; outOf: number | null | undefined } | null;
  confirmed: QuizTryRow | null;
  changedSince: boolean;
}

/** What a student gave for one question of a sent try, as list_quiz_tries answers it. */
interface QzTryAnswer {
  question_id: string;
  answer?: QzAnswer;
  given_points?: number | null;
  given_level?: number | null;
  note?: string;
  before_change?: boolean;
}

/** The teacher's review of one answer of a try: Change Points, Count As Right, Doesn't Count, Full Points, and the comment. */
interface QzReview {
  question_id: string;
  reason?: string | null;
  points?: number | null;
  note?: string | null;
  note_only_me?: boolean;
}

/** A fix a student sent for one answer after the quiz came back. */
interface QzFixSent {
  question_id: string;
  answer?: QzAnswer;
  why?: string | null;
}

/** What confirm_quiz keeps for a counted try: its points and how each question went. */
interface QzMarked {
  earned: number;
  possible: number;
  questions?: Record<string, CalcQuizMark>;
}

/** One sent try as list_quiz_tries gives it. */
interface QuizTryRow {
  attempt_id: string;
  try: number;
  sent_at?: string;
  marked?: QzMarked | null;
  answers?: QzTryAnswer[];
  reviews?: QzReview[];
  fixes?: QzFixSent[];
}

/** One try as calc.js's quizSuggestions marks it (_quizMarkTry): points, how each question went, and what waits. */
interface QzMarkedTry {
  attempt_id: string;
  try: number;
  sent_at: string;
  possible: number;
  earned: number;
  waiting: number;
  blank: number;
  questions: Record<string, CalcQuizMark>;
  fixed: Record<string, string>;
}

/** What quizSuggestions answers for one student's tries, with its tries as calc.js marks them. */
type QzSug = Omit<QzSuggestions, 'tries' | 'counted'> & { tries: QzMarkedTry[]; counted: QzMarkedTry | null };

/** An answer in the stored form set_quiz_accepted keeps (a Choice's sorted ids, True or False, a Number, a Short Answer's
 *  words, a Matching or Ordering or Blanks form). */
type QzAcceptedForm = QzAnswer | { id: string; text: string }[];

/** One student's answer to one question, with the student, the try, the review and how it was marked
 *  (teacher/quiz-card-groups.ts entries). */
interface QzEntry {
  s: QzResultsStudent;
  attempt: string;
  a: QzTryAnswer | null;
  v: QzReview | null;
  r: CalcQuizMark;
  text?: string;
}

/** Answers that fold into one row of By Question. */
interface QzBucket {
  k: string;
  who: QzEntry[];
  texts: Record<string, number>;
  form: QzAcceptedForm | null;
  plain?: string;
}

/** One answer the teacher can count as right, as the row holds it. */
interface QzTake {
  raw: string;
  form: QzAcceptedForm | null;
}

/** One row of By Question: the answers it holds and what the teacher can do with it. */
interface QzAnswerRow {
  id: string;
  who: QzEntry[];
  text: string;
  texts: Record<string, number>;
  e: number | null;
  chg: string;
  out: boolean;
  form?: QzAcceptedForm | null;
  accept?: QzTake | null;
  take?: QzTake[];
  right?: boolean;
  other?: boolean;
  others?: QzAnswerRow[];
  fixed?: boolean;
  plain?: string;
}

/** One question's answers folded (teacher/quiz-card-groups.ts layout). */
interface QzLayout {
  es: QzEntry[];
  done: number;
  right: number;
  rows: QzAnswerRow[];
  once: QzAnswerRow[];
}

/** What the results screen draws (teacher/quiz-results.ts model). */
interface QzResultsModel {
  cid: string;
  aid: string;
  a: FvAssessment;
  points: boolean;
  quiz: NonNullable<QuizReply['quiz']>;
  questions: QuizQuestion[];
  tags: QzTag[];
  students: QzResultsStudent[];
  sent: number;
  toAssess: number;
}

/** One student's entry of list_quiz_tries. */
interface QzTriesStudent {
  enrollment_id: string;
  sent: number;
  in_progress: boolean;
  reopened: boolean;
  tries: QuizTryRow[];
}

/** What a quiz's card has open on a card (teacher/quiz-card-grade.ts S). */
interface QzCardState {
  sid: string;
  done: QuizDone | null;
  view: string;
  qid?: string;
  open: Record<string, boolean>;
  only: Record<string, boolean>;
  edit: Record<string, boolean>;
}

/** What By Question has open on a card (teacher/quiz-card-question.ts Z). */
interface QzQuestionState {
  n: number;
  open: Record<string, boolean>;
  only: Record<string, boolean>;
  ps?: boolean;
}

/** One answer of the shown try on By Student, with the question, the review and the fix (teacher/quiz-card-grade.ts _answers). */
interface QzCardAnswer {
  q: QuizQuestion;
  n: number;
  r: CalcQuizMark;
  a: QzTryAnswer | null;
  review: QzReview | null;
  plain: string;
  noteOpen: boolean;
  edit: boolean;
  onlyMe: boolean;
  fix: QzFixSent | null;
  fixed: string;
}

/** The confirm plan split into what Confirm writes and what an Update moves (teacher/quiz-card-update.ts quizPlan). */
interface QzPlanSplit {
  confirm: QuizPlan;
  update: QuizPlan;
  changed: string[];
}

/** What the card draws: the model, the student shown and their answers, what Confirm would confirm (teacher/quiz-card-grade.ts read). */
interface QzCardView {
  split: QzPlanSplit;
  m: QzResultsModel;
  list: QzResultsStudent[];
  s: QzResultsStudent;
  kind: string;
  view: string;
  attempt: string;
  answers: QzCardAnswer[];
  firstWait: number;
  confirm: number;
  plan: QuizPlan;
  undo: QuizDone | null;
  prev: QzResultsStudent | null;
  next: QzResultsStudent | null;
}

/** One question of By Question's list of questions, with how many are done (teacher/quiz-card-question.ts read). */
interface QzQuestionTally {
  q: QuizQuestion;
  dropped: boolean;
  full: boolean;
  wait: number;
  done: number;
  right: number;
  level: boolean;
}

/** What By Question draws: one question, its folded answers and the card's state for it (teacher/quiz-card-question.ts read). */
interface QzQuestionView {
  aid: string;
  m: QzResultsModel;
  q: QuizQuestion;
  passage: ReturnType<typeof quizPassageOf>;
  psShown: boolean;
  at: number;
  questions: QzQuestionTally[];
  layout: QzLayout;
  total: number;
  open: Record<string, boolean>;
  opened: Record<string, boolean>;
  only: (r: QzAnswerRow) => boolean;
  note: (r: QzAnswerRow) => string;
  onlyOne: (x: QzEntry) => boolean;
}

/** One question as list_quiz answers it, or as a kept unsent save is laid back over it (teacher/quiz-builder.ts
 *  _payloadAsReply), which has no position, answered or archived_at. */
type QzSavedQuestion = Pick<
  QuizQuestion,
  'kind' | 'prompt' | 'points' | 'tag_id' | 'key' | 'choices' | 'multiple' | 'body' | 'passage_id'
> &
  Partial<Pick<QuizQuestion, 'id' | 'position' | 'answered' | 'archived_at' | 'for_everyone'>>;

/** One passage as list_quiz answers it, or as a save sends it. */
interface QzSavedPassage {
  id: string | null;
  title?: string;
  text?: string;
}

/** A quiz as the form takes it in: list_quiz's reply, or a kept save laid back in its shape. */
interface QzReplyIn {
  quiz?: QuizReply['quiz'];
  questions?: QzSavedQuestion[];
  passages?: QzSavedPassage[];
}

/** A question of the form with the place it holds in the quiz. */
type QzPlaced = [QzQuestion, number];

/** The Assignments page's own pieces the quiz card draws through (teacher/page-assignments.ts, QuizBuilder.redrawWith). */
interface QzPageTools {
  afterDueRow: (due: string, chosen: string, until: string, to: AssignAfterDueTo) => string;
  untilDefault: (cid: string) => string;
}
