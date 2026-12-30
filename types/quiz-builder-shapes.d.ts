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

/** One competency of the piece, as the form ticks it. */
interface QzTag {
  id: string;
  code: string;
  name: string;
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

/** One student on the results screen (shared/quiz-model.ts). */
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
type QzTryAnswer = CalcQuizAnswer & { before_change?: boolean };

/** The teacher's review of one answer of a try: Change Points, Count As Right, Doesn't Count, Full Points, and the comment. */
type QzReview = CalcQuizReview & { note_only_me?: boolean };

/** A fix a student sent for one answer after the quiz came back. */
type QzFixSent = CalcQuizFix & { why?: string | null };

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
type QzMarkedTry = CalcQuizTryMark;

/** What quizSuggestions answers for one student's tries, with its tries as calc.js marks them. */
type QzSug = Omit<QzSuggestions, 'tries' | 'counted'> & { tries: QzMarkedTry[]; counted: QzMarkedTry | null };

/** What the results screen draws (shared/quiz-model.ts). */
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
