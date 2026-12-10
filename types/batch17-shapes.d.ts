// Shapes for batch 17 of the strict-types work: the Learner Profile's student-voice parts
// (teacher/learner-profile.js), the student's evidence page (teacher/student-evidence.js), the
// personal comment writer (teacher/comment-personal.js) and Returns on the Assignments page
// (teacher/assign-returns.js). They list the fields those files read, written so they pass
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
