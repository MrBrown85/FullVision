// @ts-check
import { accuracyOf, goalsOf, mazeScore } from '../layer/grades/reading.ts';
import { BC_PERCENTS, LETTERS, pointsPercent, signOn, STEPS, USUAL, valueOf } from '../layer/grades/scale.ts';
import { codeOf, figure, nameOf, percentText, pointsText, signText } from '../layer/grades/words.ts';

export interface Course {
  id: string;
  name: string;
  gradingSystem: 'proficiency' | 'letter' | 'both';
  calcMethod: 'mostRecent' | 'highest' | 'mode' | 'decayingAvg';
  decayWeight: number;
  curriculumTags: string[];
}

export interface LearningTag {
  id: string;
  label: string;
  text: string;
  i_can_statements?: string[];
  color?: string;
  subject?: string;
  shortName?: string;
  name?: string;
  _legacySectionId?: string;
}

export interface LearningSection {
  id: string;
  subject: string;
  name: string;
  shortName: string;
  color: string;
  tags: LearningTag[];
}

export interface Rubric {
  id: string;
  criteria?: FvCriterion[];
}

/**
 * The fields of an assessment this file reads (mode, weight, points, rubric, competencies).
 */
export type AssessmentFields = {
  scoreMode?: string | null;
  score_mode?: string | null;
  weight?: unknown;
  maxPoints?: number | null;
  max_points?: number | null;
  tagIds?: string[];
  tag_ids?: string[];
  rubricId?: string | null;
  rubric_id?: string | null;
  /** What the quiz's questions dropped for everyone are worth (shared/quiz-piece.ts). */
  quizDroppedPoints?: number | null;
};

/**
 * A BC special-education designation, or a support flag.
 */
export type Designation = { name: string; desc: string; level: number; iep: boolean; modified: boolean };

/**
 * What a score entry carries into a level: its whole level in `score`, a + or − in `mod`.
 */
export type ScoreModEntry = { score?: number | string | null; level?: number | null; mod?: unknown };

/**
 * What an observation says about itself for privacy: its context and sentiment.
 */
export type ObsPrivacy = { context?: string | null; sentiment?: string | null };

/* ── Student Display Helpers ───────────────────────────────── */
export const PRONOUNS_OPTIONS = ['he/him', 'she/her', 'they/them', 'prefer not to say'];

/* ── BC Ministry of Education — Special Education Designations ── */
export const BC_DESIGNATIONS: Record<string, Designation> = {
  A: {
    name: 'Physically Dependent',
    desc: 'Completely dependent on others for daily living needs (feeding, dressing, toileting, mobility)',
    level: 1,
    iep: true,
    modified: true,
  },
  B: {
    name: 'Deafblind',
    desc: 'Combined visual and auditory impairment causing significant communication and education difficulties',
    level: 1,
    iep: true,
    modified: true,
  },
  C: {
    name: 'Moderate–Profound Intellectual Disability',
    desc: 'IQ 3+ standard deviations below mean with similar adaptive functioning delays',
    level: 2,
    iep: true,
    modified: true,
  },
  D: {
    name: 'Physical Disability / Chronic Health',
    desc: 'Nervous system impairments, musculoskeletal conditions, or chronic health issues significantly impacting education',
    level: 2,
    iep: true,
    modified: false,
  },
  E: {
    name: 'Visual Impairment',
    desc: 'Vision insufficient for independent participation in daily activities',
    level: 2,
    iep: true,
    modified: false,
  },
  F: {
    name: 'Deaf or Hard of Hearing',
    desc: 'Medically diagnosed hearing loss creating substantial educational difficulty',
    level: 2,
    iep: true,
    modified: false,
  },
  G: {
    name: 'Autism Spectrum Disorder',
    desc: 'Neurodevelopmental disability affecting social relationships, communication, interests, and sensory responsiveness',
    level: 2,
    iep: true,
    modified: false,
  },
  H: {
    name: 'Intensive Behaviour / Serious Mental Illness',
    desc: 'Severe behavioural or mental health needs requiring intensive intervention',
    level: 3,
    iep: true,
    modified: false,
  },
  K: {
    name: 'Mild Intellectual Disability',
    desc: 'IQ 2+ standard deviations below mean (typically 55–69)',
    level: 0,
    iep: true,
    modified: true,
  },
  P: {
    name: 'Gifted',
    desc: 'Exceptionally high capability in intellect, creativity, or discipline-specific skills',
    level: 0,
    iep: true,
    modified: false,
  },
  Q: {
    name: 'Learning Disability',
    desc: 'Difficulties acquiring, organizing, or using verbal/nonverbal information despite average intellect',
    level: 0,
    iep: true,
    modified: false,
  },
  R: {
    name: 'Moderate Behaviour Support / Mental Illness',
    desc: 'Moderate-level behavioural disorders or mental illness affecting school functioning',
    level: 0,
    iep: true,
    modified: false,
  },
};

/* ── Support flags ──────────────────────────────────────────────
   Supports that aren't ministry special-ed designations. They're stored in
   the same enrollment.designations array (as 'ELL'), but kept out of
   BC_DESIGNATIONS so they never count toward IEP or Modified. */
export const SUPPORT_FLAGS: Record<string, Designation> = {
  ELL: {
    name: 'English Language Learner',
    desc: 'Receives English language learning support',
    level: 0,
    iep: false,
    modified: false,
  },
};

// Lookup for any code in student.designations, designation or support flag.
export function designationInfo(code: string): Designation | null {
  return BC_DESIGNATIONS[code] || SUPPORT_FLAGS[code] || null;
}

export const PROF_LABELS: Record<number, string> = {
  0: nameOf(0),
  1: nameOf(1),
  2: nameOf(2),
  3: nameOf(3),
  4: nameOf(4),
};
// A level's short code, as the roster beside the names shows it. 0 is IE,
// Insufficient Evidence, as BC reports say it: nothing scored yet.
export const PROF_CODES: Record<number, string> = {
  0: codeOf(0),
  1: codeOf(1),
  2: codeOf(2),
  3: codeOf(3),
  4: codeOf(4),
};

export function levelOrder(course: { levelOrder?: string; level_order?: string } | null | undefined): number[] {
  const v = course && (course.levelOrder || course.level_order);
  return v === 'asc' ? [1, 2, 3, 4] : [4, 3, 2, 1];
}

// The modifier a level can actually carry: −1, 0 or 1, never on 0, 1− or 4+. A rubric's own level past the end is kept as one.
export function normalizeScoreMod(level: unknown, mod: unknown, onRubric?: boolean): number {
  const m = Number(mod) > 0 ? 1 : Number(mod) < 0 ? -1 : 0;
  const lv = Number(level);
  if (!m || !(lv >= 1 && lv <= 4)) return 0;
  return onRubric ? m : signOn(lv, m);
}

export function scoreModSuffix(mod: number): string {
  return signText(mod);
}

// "3+", "2−", "4" — the level as teachers write it.
export function formatScoreLevel(level: number, mod: unknown): string {
  if (!(level > 0)) return '';
  return String(level) + scoreModSuffix(normalizeScoreMod(level, mod));
}

// "Proficient +", "Developing −", "Extending" — one score's level by name,
// with its + or −. '' with no level.
/**
 * @param level a level; a caller may pass null (the check is `level > 0`)
 **/
export function scoreLevelText(level: unknown, mod?: unknown): string {
  if (!((level as number) > 0) || !PROF_LABELS[level as number]) return '';
  const m = normalizeScoreMod(level as number, mod);
  return PROF_LABELS[level as number] + (m ? ' ' + scoreModSuffix(m) : '');
}

export function isCompletionScored(assessment: AssessmentFields | null | undefined): boolean {
  return !!assessment && (assessment.scoreMode || assessment.score_mode) === 'complete';
}

/* The BC courses whose classes are offered the DIBELS 8 Benchmark type:
   Social Studies 8 and every English Language Arts course, grades 8 to 12
   (the bank's subject "English Language Arts", English First Peoples
   included), so Humanities 8 (ELA 8 + SS 8) has it. Every grade is scored on
   the Grade 8 goals below: DIBELS publishes none past Grade 8. Decided by
   the class's linked courses (curriculumTags), not its name; DIBELS work a
   class already has keeps working whatever it's linked to.
   tests/dibels-offered.test.js checks the list against the bank. */
export const DIBELS_COURSE_TAGS = [
  'SS8',
  'ELA8',
  'ELA9',
  'COMP10',
  'CW10',
  'EFPLS10',
  'EFPNM10',
  'EFPSL10',
  'EFPW10',
  'LS10',
  'NM10',
  'SL10',
  'COMP11',
  'CW11',
  'EFPLSNM11',
  'EFPLSSL11',
  'EFPLSW11',
  'LS11',
  'NMED11',
  'SPKN11',
  'COMP12',
  'CW12',
  'EFP12',
  'ES12',
  'LS12',
  'NMED12',
  'SPKN12',
];
export function courseOffersDibels(course: { curriculumTags?: unknown[] } | null | undefined): boolean {
  const tags = (course && course.curriculumTags) || [];
  return tags.some(function (t) {
    return DIBELS_COURSE_TAGS.indexOf(String(t).toUpperCase()) >= 0;
  });
}

export const DIBELS_PERIOD_NAMES = { boy: 'Beginning of Year', moy: 'Middle of Year', eoy: 'End of Year' };
export const DIBELS_LEVELS = {
  above: { label: 'Above', tone: 'l4' },
  core: { label: 'Core', tone: 'l3' },
  strategic: { label: 'Strategic', tone: 'l2' },
  intensive: { label: 'Intensive', tone: 'l1' },
};

/* The window a date falls in: Aug–Nov Beginning, Dec–Mar Middle, Apr–Jul End. */
export function dibelsPeriodFor(isoDate: string | null | undefined): string {
  const m = Number(String(isoDate || '').slice(5, 7));
  if (m >= 8 && m <= 11) return 'boy';
  if (m === 12 || m <= 3) return 'moy';
  return 'eoy';
}

export function isPointsScored(assessment: AssessmentFields | null | undefined): boolean {
  const mode = assessment && (assessment.scoreMode || assessment.score_mode);
  return mode === 'points' || mode === 'complete';
}

/* An assessment linked to no competency keeps its score under this key in
   place of a competency id (the server stores it as the assessment's single
   score). It counts toward the assessment and the course grade, never toward
   a competency. Scores hydrated before this key existed used ''. */
export const UNLINKED_TAG_ID = 'overall';

/* Extra credit: a points score can go up to twice the maximum (12/10), as
   Schoology allows. The course % can then pass 100. */
export const POINTS_EXTRA_CREDIT_FACTOR = 2;

/* Points scores take decimals (33.5 / 40), kept to two decimal places. A
   typed 0 is a score of 0; a blank box is null, no score. A comma works as
   the decimal point too. Text that can't be a score (a typo like "abc", a
   number below 0, or 155 for 15.5, above the extra credit limit) is not a
   blank: it gives back `saved`, the score already there, so a slip never
   changes a score. Without `saved` it is null. points-typed.ts says so. */
/**
 *@returns the number, null, or `saved` as the caller gave it
 */
export function parsePointsInput(text: unknown, max: number, saved?: number | null): number | null {
  const str = String(text == null ? '' : text).trim();
  if (str === '') return null;
  const n = parseFloat(str.replace(',', '.'));
  const fits = isFinite(n) && n >= 0 && !(max > 0 && n > max * POINTS_EXTRA_CREDIT_FACTOR);
  if (!fits) return saved === undefined ? null : saved;
  return Math.round(n * 100) / 100 || 0;
}

/* The % beside a points input, marked "bonus" above the maximum. `digits`
   1 prints one decimal (85.9%), anything else a whole % (86%), a half
   rounding up (57.5% is 58%). Returns HTML; empty when there is no score. */
// html-safe: a figure and a % sign
export function pointsPctHtml(v: number | null | undefined, max: number, digits: number | boolean): string {
  if (v == null || !(max > 0)) return '';
  const pct = pointsPercent(v, max);
  const html = digits ? figure(pct) + '%' : percentText(pct);
  return v > max ? html + '<span class="gb-pts-bonus">bonus</span>' : html;
}

/* A points score as people write it: 33.5, 8, 12.25 — never 33.50 or 8.00. */
export function formatPoints(n: unknown): string {
  const v = Number(n);
  if (!isFinite(v)) return '';
  return pointsText(v);
}

/* An assessment's Factor as the app writes it: 2.3×, 1×, 0.5×. Anything
   that isn't more than 0 counts as 1 (getAssessmentWeight). */
export function formatFactor(w: unknown): string {
  const v = Number(w);
  return (v > 0 && isFinite(v) ? formatPoints(v) : '1') + '\u00d7';
}

/* Category pill tint — soft pastel chip palette assigned by index.
   Categories rotate through CATEGORY_PALETTE in the order they were created
   (1st category → palette[0], 2nd → palette[1], …, 11th → palette[0] again).
   Same category id → same color forever. Teachers don't pick colors — the
   palette is fixed.

   Used by Gradebook (`.gb-assess-type-pill`), Assignments (`.type-badge`),
   and Reports questionnaire (`.tq-assignment-type`).

   Caller passes the category's index in its course's category list (or -1
   for "No Category"). Returns { bg, fg } for inline style.

   Helper categoryTintByIndex(idx, name?) is the canonical entry point.
   Name fallback (hash → index) is used when the caller has only a label,
   not its position — keeps the API forgiving. */
export const CATEGORY_PALETTE = [
  { bg: 'hsl(220, 75%, 95%)', fg: 'hsl(220, 55%, 32%)' }, // blue
  { bg: 'hsl(160, 60%, 93%)', fg: 'hsl(160, 50%, 26%)' }, // green
  { bg: 'hsl(280, 70%, 95%)', fg: 'hsl(280, 45%, 36%)' }, // purple
  { bg: 'hsl( 25, 80%, 94%)', fg: 'hsl( 25, 65%, 35%)' }, // orange
  { bg: 'hsl(335, 75%, 95%)', fg: 'hsl(335, 50%, 38%)' }, // pink
  { bg: 'hsl(195, 70%, 93%)', fg: 'hsl(195, 55%, 28%)' }, // cyan
  { bg: 'hsl( 50, 75%, 92%)', fg: 'hsl( 45, 55%, 30%)' }, // gold
  { bg: 'hsl(245, 70%, 95%)', fg: 'hsl(245, 50%, 40%)' }, // indigo
  { bg: 'hsl(  5, 75%, 95%)', fg: 'hsl(  5, 55%, 38%)' }, // red
  { bg: 'hsl(115, 55%, 92%)', fg: 'hsl(115, 45%, 26%)' }, // lime
];
export const _CATEGORY_TINT_NEUTRAL = { bg: 'var(--surface-2)', fg: 'var(--text-2)' };

export function categoryTintByIndex(
  idx: number | null | undefined,
  fallbackName: string | undefined,
): { bg: string; fg: string } {
  if (typeof idx === 'number' && idx >= 0) {
    return CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length];
  }
  // Fallback: caller passed only a label (no known position). Hash the
  // string to a palette slot so the same label always lands on the same
  // color, even if no course context is available.
  const label = (fallbackName || '').trim();
  if (!label || /^no category$/i.test(label)) return _CATEGORY_TINT_NEUTRAL;
  let h = 0;
  for (let i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) | 0;
  return CATEGORY_PALETTE[((h % CATEGORY_PALETTE.length) + CATEGORY_PALETTE.length) % CATEGORY_PALETTE.length];
}
/* A class with categories needs one on every scored assessment (data.js
   categoryRequired). The form says why next to its Category field; work
   saved before the rule is marked where it appears. */
/* An assessment's Type, the form's Type field (Colin, Nov 17: "There's no
   oral or presentation, but there are media types"). The kind of task, in
   the order work runs: what students hand in, what they say or do, what
   the teacher sees and hears. Only the teacher sees it (the Student page's
   Group By Type and Where It Shows); no grade reads it. Stored in
   assessment.evidence_type as the lowercase word; a type a teacher adds in
   the form is stored as typed (teacher/assessment-type-field.js). */
export const ASSESSMENT_TYPES = [
  'written',
  'test',
  'quiz',
  'project',
  'lab',
  'presentation',
  'oral',
  'performance',
  'observation',
  'conversation',
];
/* Words the list had before Nov 17. Audio reads as Oral; Video and Photo
   keep their own word on an assessment that has one and are not offered
   for new ones. Nothing stored is rewritten. */
export const ASSESSMENT_TYPES_RETIRED = ['video', 'photo'];
export const ASSESSMENT_TYPE_READS_AS: Record<string, string> = { audio: 'oral' };
export const ASSESSMENT_TYPE_MAX_LENGTH = 30;

/** A stored or typed type as the app reads it: a built-in or retired word
 *  in lowercase (Audio as oral), a teacher's own type as typed with its
 *  spaces tidied, '' for none.
 * */
export function assessmentTypeKey(t: unknown): string {
  const s = String(t == null ? '' : t)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ASSESSMENT_TYPE_MAX_LENGTH)
    .trim();
  const low = s.toLowerCase();
  if (ASSESSMENT_TYPE_READS_AS[low]) return ASSESSMENT_TYPE_READS_AS[low];
  if (ASSESSMENT_TYPES.indexOf(low) >= 0 || ASSESSMENT_TYPES_RETIRED.indexOf(low) >= 0) return low;
  return s;
}

export function assessmentTypeOf(a: { evidenceType?: string } | null | undefined) {
  return assessmentTypeKey(a && a.evidenceType);
}

/** "Oral", "Socratic Seminar", or "No Type".
 * */
export function assessmentTypeLabel(t: unknown) {
  const k = assessmentTypeKey(t);
  return k ? k.charAt(0).toUpperCase() + k.slice(1) : 'No Type';
}

/** True for a type a teacher added (not in the list, not a retired word).
 *  @param k a key from assessmentTypeKey */
export function isAddedAssessmentType(k: string) {
  return !!k && ASSESSMENT_TYPES.indexOf(k) < 0 && ASSESSMENT_TYPES_RETIRED.indexOf(k) < 0;
}

/** The types teachers added in a class's assessments, one per word
 *  whatever its case, A to Z.
 * */
export function addedAssessmentTypes(assessments: Array<{ evidenceType?: string }>): string[] {
  const seen: Record<string, boolean> = {};
  const out: string[] = [];
  (assessments || []).forEach(function (a) {
    const k = assessmentTypeOf(a);
    if (!isAddedAssessmentType(k) || seen[k.toLowerCase()]) return;
    seen[k.toLowerCase()] = true;
    out.push(k);
  });
  return out.sort(function (x, y) {
    return x.localeCompare(y);
  });
}

export const NEEDS_CATEGORY_LABEL = 'Needs a Category';
export const NEEDS_CATEGORY_TIP =
  'This class has categories, so this work needs one. Edit the assignment to choose one.';
export const PROF_COLORS: Record<number, string> = {
  0: '#bbb',
  1: 'var(--score-1)',
  2: 'var(--score-2)',
  3: 'var(--score-3)',
  4: 'var(--score-4)',
};

// A section, subject or competency colour used as text: the same hue mixed
// with the text colour, so small labels stay readable in light and dark mode.
export function tintText(color: string): string {
  return 'color-mix(in srgb, ' + color + ' 65%, var(--text))';
}
export const CORE_COMPETENCIES = [
  { id: 'COM', label: 'Communicating', group: 'Communication', color: '#e67700' },
  { id: 'COL', label: 'Collaborating', group: 'Communication', color: '#e67700' },
  { id: 'CT', label: 'Creative Thinking', group: 'Thinking', color: 'var(--score-4)' },
  { id: 'CRT', label: 'Critical & Reflective Thinking', group: 'Thinking', color: 'var(--score-4)' },
  { id: 'PPI', label: 'Personal & Cultural Identity', group: 'Personal & Social', color: 'var(--score-3)' },
  { id: 'PAR', label: 'Personal Awareness & Responsibility', group: 'Personal & Social', color: 'var(--score-3)' },
  { id: 'SAR', label: 'Social Awareness & Responsibility', group: 'Personal & Social', color: 'var(--score-3)' },
];
export function getCoreCompetency(id: string) {
  return CORE_COMPETENCIES.find(c => c.id === id);
}

/* ── Traditional Gradebook — grading scale, points, weights ── */
/* boundaries: the percent a points score needs for each proficiency. Not the
   letter cutoffs (BC_LETTER_BANDS): 50–59% is a C- but Developing here.
   percents: the percent each proficiency counts as in the course % (Counts
   As). The default is level ÷ 4, so 3 is 75% (docs/DECISIONS.md,
   "Proficiency percents"). */
export const DEFAULT_GRADING_SCALE = {
  boundaries: USUAL.boundaries.map(({ min, proficiency }) => ({
    min: min as number,
    proficiency: proficiency as number,
  })),
  percents: { ...USUAL.percents } as Record<1 | 2 | 3 | 4, number>,
  labels: null,
};

/* The BC letter grades and the course % each starts at (DECISIONS: fixed
   cutoffs). Under 50 is F once the course has ended, IE before
   (percentageToLetter). `level` is the colour a % in that band takes:
   A 4, B 3, C+ and C 2, C- and F 1. layer/grades/ reads every letter cutoff from
   here. DEFAULT_GRADING_SCALE is a different thing: the teacher-editable
   points → proficiency scale, where 50–59% is Developing. */
export const BC_LETTER_BANDS = LETTERS.map(({ letter, min, level }) => ({
  label: letter as string,
  min: min as number,
  level: level as number,
}));

export const SUBJECT_COLOURS = {
  'Applied Design, Skills and Technologies': '#6366f1',
  'Arts Education': '#db2777',
  'Career Education': '#d97706',
  'English Language Arts': '#2563eb',
  Mathematics: '#7c3aed',
  'Physical and Health Education': '#059669',
  Science: '#0891b2',
  'Social Studies': '#dc2626',
};

// Stable avatar colors — hash student ID to a color. Each passes 4.5:1 with
// the white initials drawn on it.
export const _AVATAR_COLORS = [
  '#2e7d32',
  '#1565c0',
  '#7b1fa2',
  '#c62828',
  '#c54600',
  '#283593',
  '#00695c',
  '#ad1457',
  '#4e342e',
  '#00838f',
  '#4a7c2a',
  '#6a1b9a',
  '#bf360c',
  '#1a237e',
  '#004d40',
];

export const CONFIDENCE_LABELS = { 1: 'Beginning', 2: 'Growing', 3: 'Confident', 4: 'Leading' };

/* ── Learner Profile: Observation dimensions & constants ──── */
/* Two groups: Learning Dispositions (how they learn) + Relational & Identity (who they are) */
export const LEARNING_DIMS = ['engagement', 'curiosity', 'selfRegulation', 'resilience'];
export const RELATIONAL_DIMS = ['belonging', 'identity', 'collaboration', 'respect', 'responsibility'];
export const OBS_LABELS = {
  engagement: 'Engagement',
  curiosity: 'Curiosity & Exploration',
  selfRegulation: 'Self-Regulation & Reflection',
  resilience: 'Resilience',
  belonging: 'Belonging & Connection',
  identity: 'Identity & Self-Knowledge',
  collaboration: 'Collaboration',
  respect: 'Respect',
  responsibility: 'Responsibility & Reciprocity',
};

export const OBS_SENTIMENTS = {
  strength: { label: 'Strength', color: 'var(--score-3)', tint: 'rgba(46,125,50,0.08)', border: '#2e7d32' },
  growth: { label: 'Growth', color: 'var(--active)', tint: 'rgba(0,122,255,0.08)', border: '#007AFF' },
  concern: { label: 'Concern', color: 'var(--score-2)', tint: 'rgba(192,122,0,0.08)', border: '#c07a00' },
  // A neutral note: never counted as a strength. Yellow, with dark text on
  // the solid block (white on yellow fails contrast).
  note: { label: 'Note', color: 'var(--obs-note)', tint: 'rgba(242,194,0,0.14)', border: '#f2c200' },
};

/* An observation saved from a student's reflection on feedback (Save as
   Observation in the grader, S10-F3) holds the student's own words, and a
   reflection stays between the student and the teacher: it is never
   quoted into a report (Colin's ruling 110, "Keep private"). It is marked
   where it is saved by its context, 'reflection' (observation.context_type,
   which takes any text and is sent and read back with the observation; no
   context the teacher picks is called that). The mark holds whatever the
   teacher later makes its type, and for good: the edit screens show the
   context as fixed, and updateQuickOb (shared/data.js) refuses to change
   it. */
export const REFLECTION_OBS_CONTEXT = 'reflection';
export function isReflectionObservation(ob: ObsPrivacy | null | undefined): boolean {
  return !!ob && ob.context === REFLECTION_OBS_CONTEXT;
}
/* Concern and Note observations are private: they can be about a vacation,
   a meeting with parents or a worry, so they never print or go home on any
   report, and the screens that list them say "Private" (Colin, Oct 29). An
   observation from a reflection is private whatever its type (above). */
export const PRIVATE_OBS_SENTIMENTS: (string | null | undefined)[] = ['concern', 'note'];
export function isPrivateObservation(ob: ObsPrivacy | null | undefined): boolean {
  return !!ob && (isReflectionObservation(ob) || PRIVATE_OBS_SENTIMENTS.indexOf(ob.sentiment) >= 0);
}
/* The small "Private" label every observation list shows on a private one
   (styled in shared/obs-capture.css, which the desktop and phone apps
   both load); on one from a reflection it says why it is not offered to a
   report. '' for any other observation. */
export function obsPrivateLabelHtml(ob: ObsPrivacy | null | undefined): string {
  if (!isPrivateObservation(ob)) return '';
  const lock = typeof LINE_ICONS !== 'undefined' ? LINE_ICONS.lock : '';
  if (isReflectionObservation(ob)) {
    return (
      '<span class="obs-private obs-from-reflection" title="Private: never printed or sent home">' +
      lock +
      'From a reflection. Not used in reports.</span>'
    );
  }
  return '<span class="obs-private" title="Private: never printed or sent home">' + lock + 'Private</span>';
}

/* The six sentence starters offered to a class that has none, and Demo
   Mode's Science 8 bank. They reach a teacher's class only when the teacher
   presses "Add these to this class" (docs/DECISIONS.md, "Observations
   (2026-10-18)"). Copy before changing. */
export const OBS_STARTER_SUGGESTIONS = [
  { text: 'Strong collaboration with peers', sentiment: 'strength', context: null, dims: ['collaboration'] },
  { text: 'Asked a great question in class', sentiment: 'strength', context: null, dims: ['curiosity'] },
  {
    text: 'Focused and on-task during independent work',
    sentiment: 'strength',
    context: null,
    dims: ['selfRegulation'],
  },
  { text: 'Needed additional support to stay on task', sentiment: 'growth', context: null, dims: ['selfRegulation'] },
  { text: 'Showed resilience working through a challenge', sentiment: 'strength', context: null, dims: ['resilience'] },
  { text: 'Demonstrated respect for diverse perspectives', sentiment: 'strength', context: null, dims: ['respect'] },
];

/* Observation UI shows type, context and tags as text pills, with no emoji
   (docs/DECISIONS.md, "Observations (2026-10-18)"). Tag pills keep a colour
   dot: one colour per disposition, one for Core Competencies, one for custom
   tags. */
export const OBS_TAG_COLORS: Record<string, string> = {
  engagement: '#3b82f6',
  curiosity: '#9333ea',
  selfRegulation: '#f59e0b',
  resilience: '#ef4444',
  belonging: '#0ea5e9',
  identity: '#d946ef',
  collaboration: '#22c55e',
  respect: '#059669',
  responsibility: '#84cc16',
};
export const OBS_CC_COLOR = '#e67700';
export const OBS_CUSTOM_COLOR = '#8b5cf6';
export function obsTagColor(key: unknown): string {
  const k = String(key || '');
  if (k.indexOf('cc:') === 0) return OBS_CC_COLOR;
  if (k.indexOf('tag:') === 0) return OBS_CUSTOM_COLOR;
  return OBS_TAG_COLORS[k] || '#999';
}

/* Line icons for buttons and search fields. The app uses no emoji: text
   labels first, these where a control needs a glyph. */
export const _LINE_SVG =
  '<svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">';
export const LINE_ICONS = {
  search: _LINE_SVG + '<circle cx="7" cy="7" r="4.5"/><line x1="10.5" y1="10.5" x2="14" y2="14"/></svg>',
  edit: _LINE_SVG + '<path d="M11.5 1.5l3 3L5 14H2v-3L11.5 1.5z"/></svg>',
  copy:
    _LINE_SVG +
    '<rect x="5.5" y="5.5" width="8.5" height="8.5" rx="1.5"/><path d="M10.5 5.5V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h2.5"/></svg>',
  trash: _LINE_SVG + '<path d="M2 4h12"/><path d="M5.5 4V2.5h5V4"/><path d="M3.5 4l.8 9.5h7.4l.8-9.5"/></svg>',
  lock: _LINE_SVG + '<rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
  flag: _LINE_SVG + '<path d="M3.5 14.5v-12"/><path d="M3.5 2.5h8.5l-2 3 2 3H3.5"/></svg>',
  print:
    _LINE_SVG +
    '<path d="M4.5 6V2h7v4"/><rect x="1.5" y="6" width="13" height="5.5" rx="1"/><path d="M4.5 9.5h7V14h-7z"/></svg>',
  grade: _LINE_SVG + '<rect x="2" y="2" width="12" height="12" rx="2.5"/><path d="M5 8.2l2 2 4-4.4"/></svg>',
  results:
    _LINE_SVG + '<path d="M3 13.5V11"/><path d="M6.5 13.5V8"/><path d="M10 13.5V5.5"/><path d="M13.5 13.5v-11"/></svg>',
  missing:
    _LINE_SVG +
    '<path d="M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5z"/><path d="M9.5 1.5V5H13"/><path d="M6.5 8.5l3 3M9.5 8.5l-3 3"/></svg>',
  excused: _LINE_SVG + '<circle cx="8" cy="8" r="6"/><path d="M3.8 12.2l8.4-8.4"/></svg>',
  late: _LINE_SVG + '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/></svg>',
  undo: _LINE_SVG + '<path d="M5.5 3L2.5 6l3 3"/><path d="M2.5 6h7a4 4 0 0 1 0 8H7"/></svg>',
  clear: _LINE_SVG + '<circle cx="8" cy="8" r="6"/><path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4"/></svg>',
  observe:
    _LINE_SVG +
    '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>',
  send: _LINE_SVG + '<path d="M14.5 1.5L7 9"/><path d="M14.5 1.5l-4.5 13-3-5.5-5.5-3z"/></svg>',
  work:
    _LINE_SVG +
    '<path d="M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5z"/><path d="M9.5 1.5V5H13"/><path d="M5.5 8.5h5M5.5 11h3.5"/></svg>',
  plus: _LINE_SVG + '<path d="M8 3v10M3 8h10"/></svg>',
  student: _LINE_SVG + '<circle cx="8" cy="5.25" r="2.75"/><path d="M2.5 14a5.5 5.5 0 0 1 11 0"/></svg>',
  filter: _LINE_SVG + '<path d="M2 3h12l-4.5 5.5V13l-3 1.5V8.5z"/></svg>',
  image:
    _LINE_SVG +
    '<rect x="1.5" y="2.5" width="13" height="11" rx="1.5"/><circle cx="5.5" cy="6.5" r="1.25"/><path d="M14.5 10.5l-3.5-3.5-6.5 6.5"/></svg>',
  link:
    _LINE_SVG +
    '<path d="M6.8 9.2a2.8 2.8 0 0 0 4 0l2.4-2.4a2.8 2.8 0 0 0-4-4l-.9.9"/><path d="M9.2 6.8a2.8 2.8 0 0 0-4 0l-2.4 2.4a2.8 2.8 0 0 0 4 4l.9-.9"/></svg>',
  // The toolbars' ⋯ menus (Nov 25): one icon before each item, as a card's ⋯ has.
  expand: _LINE_SVG + '<path d="M5 6l3-3 3 3"/><path d="M5 10l3 3 3-3"/></svg>',
  collapse: _LINE_SVG + '<path d="M5 2.5l3 3 3-3"/><path d="M5 13.5l3-3 3 3"/></svg>',
  checklist:
    _LINE_SVG +
    '<path d="M1.5 4.5l1.5 1.5 2.5-3"/><path d="M1.5 11l1.5 1.5 2.5-3"/><path d="M8 4.5h6.5M8 11h6.5"/></svg>',
  // The book the rubric badge on a card shows.
  rubric:
    _LINE_SVG + '<path d="M3 3.5A1.5 1.5 0 0 1 4.5 2H13v10.5H4.5A1.5 1.5 0 0 0 3 14z"/><path d="M3 14V3.5"/></svg>',
  quiz:
    _LINE_SVG +
    '<circle cx="8" cy="8" r="6.5"/><path d="M6.1 6.2a2 2 0 0 1 3.8.8c0 1.3-1.9 1.6-1.9 2.8"/><path d="M8 11.9v.1"/></svg>',
  bringIn:
    _LINE_SVG +
    '<path d="M9.5 2h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-3"/><path d="M2 8h8.5M7.5 5l3 3-3 3"/></svg>',
  info: _LINE_SVG + '<circle cx="8" cy="8" r="6.5"/><path d="M8 7.3V11"/><path d="M8 4.9v.1"/></svg>',
  download: _LINE_SVG + '<path d="M8 2v8M4.5 6.5L8 10l3.5-3.5"/><path d="M2 11v2.5h12V11"/></svg>',
  export: _LINE_SVG + '<path d="M8 10V2M4.5 5.5L8 2l3.5 3.5"/><path d="M2 11v2.5h12V11"/></svg>',
  archive:
    _LINE_SVG +
    '<rect x="1.5" y="2.5" width="13" height="3.5" rx="1"/><path d="M2.5 6v6.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V6"/><path d="M6.5 9h3"/></svg>',
};

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  BC_DESIGNATIONS,
  designationInfo,
  PROF_LABELS,
  PROF_CODES,
  normalizeScoreMod,
  scoreModSuffix,
  formatScoreLevel,
  isCompletionScored,
  courseOffersDibels,
  DIBELS_LEVELS,
  dibelsPeriodFor,
  isPointsScored,
  UNLINKED_TAG_ID,
  POINTS_EXTRA_CREDIT_FACTOR,
  parsePointsInput,
  pointsPctHtml,
  formatFactor,
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPES_RETIRED,
  ASSESSMENT_TYPE_MAX_LENGTH,
  assessmentTypeKey,
  assessmentTypeOf,
  assessmentTypeLabel,
  addedAssessmentTypes,
  NEEDS_CATEGORY_TIP,
  PROF_COLORS,
  CORE_COMPETENCIES,
  getCoreCompetency,
  DEFAULT_GRADING_SCALE,
  BC_LETTER_BANDS,
  SUBJECT_COLOURS,
  _AVATAR_COLORS,
  LEARNING_DIMS,
  RELATIONAL_DIMS,
  OBS_LABELS,
  OBS_SENTIMENTS,
  REFLECTION_OBS_CONTEXT,
  isPrivateObservation,
  obsPrivateLabelHtml,
  OBS_STARTER_SUGGESTIONS,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  levelOrder: { get: () => levelOrder, set: value => (levelOrder = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  scoreLevelText: { get: () => scoreLevelText, set: value => (scoreLevelText = value), configurable: true },
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  formatPoints: { get: () => formatPoints, set: value => (formatPoints = value), configurable: true },
});
