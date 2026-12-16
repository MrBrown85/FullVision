// @ts-check
/* gb-constants.js — Shared constants for FullVision */

/**
 * @typedef {Object} Course
 * @property {string} id - Course identifier (e.g. 'sci8')
 * @property {string} name - Display name (e.g. 'Science 8')
 * @property {'proficiency'|'letter'|'both'} gradingSystem - Grading mode (T-UI-02; 'points' retired 2026-04-21)
 * @property {'mostRecent'|'highest'|'mode'|'decayingAvg'} calcMethod - Proficiency calculation method
 * @property {number} decayWeight - Weight for decaying average (0-1)
 * @property {string[]} curriculumTags - Linked curriculum codes (e.g. ['SCI8'])
 */

/**
 * @typedef {Object} LearningTag
 * @property {string} id - Tag identifier (e.g. 'QAP')
 * @property {string} label - Short display label
 * @property {string} text - Description text
 * @property {string[]} [i_can_statements] - Student-facing learning targets
 * @property {string} [color] - Hex color code (promoted from section in flat format)
 * @property {string} [subject] - Parent subject code (promoted from section in flat format)
 * @property {string} [shortName] - Abbreviated name (promoted from section in flat format)
 * @property {string} [name] - Full display name (promoted from section in flat format)
 * @property {string} [_legacySectionId] - Old section ID for migration tracing
 */

/**
 * @typedef {Object} LearningSection
 * @property {string} id - In flat format, equals the tag ID
 * @property {string} subject - Parent subject code
 * @property {string} name - Full display name
 * @property {string} shortName - Abbreviated name
 * @property {string} color - Hex color code
 * @property {LearningTag[]} tags - Single tag in flat format
 */

/**
 * @typedef {Object} Rubric
 * @property {string} id
 * @property {any[]} [criteria] - Each criterion has an id, its levels and its linked competencies
 */

/**
 * The fields of an assessment this file reads (mode, weight, points, rubric, competencies).
 * @typedef {{ scoreMode?: string | null, score_mode?: string | null, weight?: unknown, maxPoints?: number | null, max_points?: number | null, tagIds?: string[], tag_ids?: string[], rubricId?: string | null, rubric_id?: string | null, [field: string]: any }} AssessmentFields
 */

/**
 * A BC special-education designation, or a support flag.
 * @typedef {{ name: string, desc: string, level: number, iep: boolean, modified: boolean }} Designation
 */

/**
 * What a score entry carries into a level: its whole level in `score`, a + or − in `mod`.
 * @typedef {{ score?: number | string | null, level?: number | null, mod?: unknown }} ScoreModEntry
 */

/**
 * What an observation says about itself for privacy: its context and sentiment.
 * @typedef {{ context?: string | null, sentiment?: string | null }} ObsPrivacy
 */

/* ── Student Display Helpers ───────────────────────────────── */
export const PRONOUNS_OPTIONS = ['he/him', 'she/her', 'they/them', 'prefer not to say'];

/* ── BC Ministry of Education — Special Education Designations ── */
/** @type {Record<string, Designation>} */
export const BC_DESIGNATIONS = {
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
/** @type {Record<string, Designation>} */
export const SUPPORT_FLAGS = {
  ELL: {
    name: 'English Language Learner',
    desc: 'Receives English language learning support',
    level: 0,
    iep: false,
    modified: false,
  },
};

// Lookup for any code in student.designations, designation or support flag.
/**
 * @param {string} code
 * @returns {Designation | null}
 */
export function designationInfo(code) {
  return BC_DESIGNATIONS[code] || SUPPORT_FLAGS[code] || null;
}

/** @type {Record<number, string>} */
export const PROF_LABELS = { 0: 'No Evidence', 1: 'Emerging', 2: 'Developing', 3: 'Proficient', 4: 'Extending' };
// A level's short code, as the roster beside the names shows it. 0 is IE,
// Insufficient Evidence, as BC reports say it: nothing scored yet.
/** @type {Record<number, string>} */
export const PROF_CODES = { 0: 'IE', 1: 'EMG', 2: 'DEV', 3: 'PRF', 4: 'EXT' };

/* Rubric Levels: the order a class draws the four levels, wherever it draws
   them (scoring cards, the rubric editor, printed rubrics, reports, the
   phone). 'desc' puts Extending first (left or top), the default; 'asc'
   puts Emerging first. Per class: course.level_order on the server,
   `levelOrder` in the class's course config here. Math in calc.js and the
   stored shape of a rubric never follow it; only what is drawn does.
   Keyboard shortcuts stay tied to the level: 1 is always Emerging and 4
   always Extending, wherever the button sits. */
export const LEVEL_ORDER_DEFAULT = 'desc';
/**
 * @param {{ levelOrder?: string, level_order?: string } | null | undefined} course
 * @returns {number[]}
 */
export function levelOrder(course) {
  var v = course && (course.levelOrder || course.level_order);
  return v === 'asc' ? [1, 2, 3, 4] : [4, 3, 2, 1];
}
/* The order for a class by id: its course config, else the course row. */
/**
 * @param {string | null | undefined} cid
 * @returns {number[]}
 */
export function levelOrderFor(cid) {
  var cfg = cid && typeof getCourseConfig === 'function' ? getCourseConfig(cid) : null;
  if (cfg && (cfg.levelOrder === 'asc' || cfg.levelOrder === 'desc')) return levelOrder(cfg);
  var course = cid && typeof COURSES !== 'undefined' && COURSES ? COURSES[cid] : null;
  return levelOrder(course);
}

/* ── + and − on proficiency levels ───────────────────────────────────────
   A score entry keeps its whole-number level in `score` and its + or − in
   `mod` (1 or −1). A + or − is worth a third of a level (3+ = 3.33); 1− and
   4+ don't exist, so values stay within 1–4. */
export const SCORE_MOD_STEP = 1 / 3;

// The modifier a level can actually carry: −1, 0 or 1, never on 0, 1− or 4+.
/**
 * @param {unknown} level
 * @param {unknown} mod
 * @returns {number}
 */
export function normalizeScoreMod(level, mod) {
  var m = Number(mod) > 0 ? 1 : Number(mod) < 0 ? -1 : 0;
  var lv = Number(level);
  if (!m || !(lv >= 1 && lv <= 4)) return 0;
  if ((lv === 1 && m < 0) || (lv === 4 && m > 0)) return 0;
  return m;
}

// The value an entry counts as in averages. Entries from getTagScores already
// carry it in `score` (with the whole level in `level`).
/**
 * @param {ScoreModEntry | null | undefined} entry
 * @returns {number}
 */
export function scoreModValue(entry) {
  if (!entry) return 0;
  if (entry.level != null) return Number(entry.score) || 0;
  var level = Number(entry.score) || 0;
  return level + normalizeScoreMod(level, entry.mod) * SCORE_MOD_STEP;
}

/**
 * @param {number} mod
 * @returns {string}
 */
export function scoreModSuffix(mod) {
  return mod > 0 ? '+' : mod < 0 ? '\u2212' : '';
}

// "3+", "2−", "4" — the level as teachers write it.
/**
 * @param {number} level
 * @param {unknown} [mod]
 * @returns {string}
 */
export function formatScoreLevel(level, mod) {
  if (!(level > 0)) return '';
  return String(level) + scoreModSuffix(normalizeScoreMod(level, mod));
}

// "Proficient +", "Developing −", "Extending" — one score's level by name,
// with its + or −. '' with no level.
/**
 * @param {any} level a level; a caller may pass null (the check is `level > 0`)
 * @param {unknown} [mod]
 * @returns {string}
 */
export function scoreLevelText(level, mod) {
  if (!(level > 0) || !PROF_LABELS[level]) return '';
  var m = normalizeScoreMod(level, mod);
  return PROF_LABELS[level] + (m ? ' ' + scoreModSuffix(m) : '');
}

/* Complete/Incomplete assessments are scored like a 1-point assessment:
   Complete = 1 (100%), Incomplete = 0 (0%), unmarked = no score. Every
   calculation that handles points handles them through isPointsScored. */
export const COMPLETE_MAX_POINTS = 1;

/**
 * @param {AssessmentFields | null | undefined} assessment
 * @returns {boolean}
 */
export function isCompletionScored(assessment) {
  return !!assessment && (assessment.scoreMode || assessment.score_mode) === 'complete';
}

/* A DIBELS 8 benchmark: raw reading scores in three windows (dibels_score),
   kept for the reading record and counted toward no grade. */
/**
 * @param {AssessmentFields | null | undefined} assessment
 * @returns {boolean}
 */
export function isDibelsScored(assessment) {
  return !!assessment && (assessment.scoreMode || assessment.score_mode) === 'dibels';
}

/* The BC courses whose classes are offered the DIBELS 8 Benchmark type:
   Social Studies 8 and every English Language Arts course, grades 8 to 12
   (the bank's subject "English Language Arts", English First Peoples
   included), so Humanities 8 (ELA 8 + SS 8) has it. Every grade is scored on
   the Grade 8 goals below: DIBELS publishes none past Grade 8. Decided by
   the class's linked courses (curriculumTags), not its name; DIBELS work a
   class already has keeps working whatever it's linked to.
   tests/dibels-offered.test.js checks the list against the bank. */
export var DIBELS_COURSE_TAGS = [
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
/**
 * @param {{ curriculumTags?: unknown[] } | null | undefined} course
 * @returns {boolean}
 */
export function courseOffersDibels(course) {
  var tags = (course && course.curriculumTags) || [];
  return tags.some(function (t) {
    return DIBELS_COURSE_TAGS.indexOf(String(t).toUpperCase()) >= 0;
  });
}

/* DIBELS 8th Edition Grade 8 benchmark goals (University of Oregon, goals
   updated July 2020, reformatted October 2025): the lowest score in each
   support level, per window. Above = Blue (core support, negligible risk),
   Core = Green (core support, minimal risk), Strategic = Yellow (some risk);
   anything lower is Intensive = Red (at risk). Maze is the adjusted score. */
/** @type {Record<string, Record<string, { above: number, core: number, strategic: number }>>} */
export var DIBELS_CUTS = {
  orf: {
    boy: { above: 142, core: 125, strategic: 110 },
    moy: { above: 156, core: 131, strategic: 116 },
    eoy: { above: 159, core: 135, strategic: 121 },
  },
  maze: {
    boy: { above: 24.5, core: 20, strategic: 16.5 },
    moy: { above: 32, core: 26, strategic: 19.5 },
    eoy: { above: 38, core: 28, strategic: 24.5 },
  },
};
export var DIBELS_PERIOD_NAMES = { boy: 'Beginning of Year', moy: 'Middle of Year', eoy: 'End of Year' };
export var DIBELS_LEVELS = {
  above: { label: 'Above', tone: 'l4' },
  core: { label: 'Core', tone: 'l3' },
  strategic: { label: 'Strategic', tone: 'l2' },
  intensive: { label: 'Intensive', tone: 'l1' },
};

/* Words read correctly as a percent of words attempted, to one decimal. */
/**
 * @param {unknown} wordsCorrect
 * @param {unknown} errors
 * @returns {number | null}
 */
export function dibelsAccuracy(wordsCorrect, errors) {
  if (wordsCorrect == null || errors == null) return null;
  var total = Number(wordsCorrect) + Number(errors);
  return total > 0 ? Math.round((Number(wordsCorrect) / total) * 1000) / 10 : null;
}
/* The Maze score the goals use: correct − incorrect ÷ 2, never below 0. */
/**
 * @param {unknown} correct
 * @param {unknown} incorrect
 * @returns {number | null}
 */
export function dibelsMazeAdjusted(correct, incorrect) {
  if (correct == null) return null;
  return Math.max(0, Number(correct) - Number(incorrect || 0) / 2);
}
/* The support level for an ORF words-correct or adjusted Maze score in a
   window: 'above' | 'core' | 'strategic' | 'intensive', or null. */
/**
 * @param {string} measure
 * @param {string} period
 * @param {unknown} value
 * @returns {string | null}
 */
export function dibelsLevel(measure, period, value) {
  var cut = DIBELS_CUTS[measure] && DIBELS_CUTS[measure][period];
  if (!cut || value == null || !isFinite(Number(value))) return null;
  var v = Number(value);
  if (v >= cut.above) return 'above';
  if (v >= cut.core) return 'core';
  if (v >= cut.strategic) return 'strategic';
  return 'intensive';
}
/* The window a date falls in: Aug–Nov Beginning, Dec–Mar Middle, Apr–Jul End. */
/**
 * @param {string | null | undefined} isoDate
 * @returns {string}
 */
export function dibelsPeriodFor(isoDate) {
  var m = Number(String(isoDate || '').slice(5, 7));
  if (m >= 8 && m <= 11) return 'boy';
  if (m === 12 || m <= 3) return 'moy';
  return 'eoy';
}

/**
 * @param {AssessmentFields | null | undefined} assessment
 * @returns {boolean}
 */
export function isPointsScored(assessment) {
  var mode = assessment && (assessment.scoreMode || assessment.score_mode);
  return mode === 'points' || mode === 'complete';
}

// Whether an entry counts as graded. On points and Complete/Incomplete work
// a 0 is a score (Incomplete is stored as 0); on proficiency work 0 means no
// score.
/**
 * @param {AssessmentFields | null | undefined} assessment
 * @param {{ score?: unknown } | null | undefined} entry
 * @returns {boolean}
 */
export function isScoreEntered(assessment, entry) {
  if (!entry) return false;
  if (isPointsScored(assessment)) return entry.score != null && entry.score !== '' && isFinite(Number(entry.score));
  return Number(entry.score) > 0;
}

/* An assessment linked to no competency keeps its score under this key in
   place of a competency id (the server stores it as the assessment's single
   score). It counts toward the assessment and the course grade, never toward
   a competency. Scores hydrated before this key existed used ''. */
export const UNLINKED_TAG_ID = 'overall';

/**
 * @param {string} tagId
 * @returns {boolean}
 */
export function isUnlinkedTag(tagId) {
  return tagId === UNLINKED_TAG_ID || tagId === '';
}

/* A rubric criterion's score is kept under the criterion's own id, whatever
   competencies it feeds, so two criteria on one competency each keep their
   own level. The score rolls up to each of the criterion's competencies in
   getTagScores (docs/DECISIONS.md, "Rubric criteria score on their own"). */
/**
 * @param {{ id?: string } | null | undefined} criterion
 * @returns {string[]}
 */
export function rubricCriterionScoreKeys(criterion) {
  return criterion && criterion.id ? [criterion.id] : [];
}

/* The keys an assessment's scores are stored under: its competencies, plus
   the id of each rubric criterion that has none, or the one unlinked key
   when there are neither. Rubric criteria are only found when `cid` is
   given. An assessment graded by criterion ids never uses the unlinked key
   as well, so one score is never counted twice. */
/**
 * @param {AssessmentFields | null | undefined} assessment
 * @param {string | null} [cid]
 * @returns {any} a list of keys; left open because shared/data-group-rows.js hands it on with null
 */
export function scoreTagIds(assessment, cid) {
  var ids = (assessment && (assessment.tagIds || assessment.tag_ids)) || [];
  // A competency removed from the class keeps its link to the assessment
  // (so Re-link can put it back) but is no longer scored or counted
  // (Colin, 2026-10-22). Only the class's own competencies are listed.
  // Points work keeps its one score under its first competency, and a
  // rubric scores through its criteria, so both keep the full list.
  var rubricLinked = !!(assessment && (assessment.rubricId || assessment.rubric_id));
  if (
    cid &&
    ids.length &&
    !isPointsScored(assessment) &&
    !rubricLinked &&
    typeof getSectionForTag === 'function' &&
    typeof getAllTags === 'function'
  ) {
    if (getAllTags(cid).length > 0) {
      ids = ids.filter(function (id) {
        return !!getSectionForTag(cid, id);
      });
    }
  }
  var rubricId = assessment && (assessment.rubricId || assessment.rubric_id);
  /** @type {Rubric | null | undefined} */
  var rubric = null;
  if (cid && rubricId && !isPointsScored(assessment) && typeof getRubricById === 'function') {
    rubric = getRubricById(cid, rubricId);
  }
  if (rubric) {
    // Rubric work is scored by criterion: its keys are the criterion ids.
    var criterionIds = (rubric.criteria || [])
      .filter(function (c) {
        return c && c.id;
      })
      .map(function (c) {
        return c.id;
      });
    if (criterionIds.length) ids = criterionIds;
  }
  return ids.length ? ids : [UNLINKED_TAG_ID];
}

/* A rubric assessment's criteria as gradebook columns, one per criterion:
   { criterion, keys } where keys are the score keys the criterion stores
   under (its competencies, or its own id when it has none). The first key
   is the one a cell shows. Empty for a points assessment or one with no
   rubric, so the caller falls back to one column per competency. */
/**
 * @param {AssessmentFields | null | undefined} assessment
 * @param {string | null} [cid]
 * @returns {{ criterion: FvCriterion, keys: string[] }[]}
 */
export function rubricCriterionColumns(assessment, cid) {
  var rubricId = assessment && (assessment.rubricId || assessment.rubric_id);
  if (!cid || !rubricId || isPointsScored(assessment) || typeof getRubricById !== 'function') return [];
  var rubric = getRubricById(cid, rubricId);
  var criteria = /** @type {FvCriterion[]} */ ((rubric && rubric.criteria) || []);
  /** @type {{ criterion: FvCriterion, keys: string[] }[]} */
  var out = [];
  criteria.forEach(function (criterion) {
    if (!criterion || !criterion.id) return;
    var keys = rubricCriterionScoreKeys(criterion);
    if (!keys.length) return;
    out.push({ criterion: criterion, keys: keys });
  });
  return out;
}

/* Extra credit: a points score can go up to twice the maximum (12/10), as
   Schoology allows. The course % can then pass 100. */
export const POINTS_EXTRA_CREDIT_FACTOR = 2;

/* Points scores take decimals (33.5 / 40). A typed value is kept to two
   decimal places and held between 0 and twice the assessment's maximum. A
   typed 0 is a score of 0; a blank box is null, no score. A comma works as
   the decimal point too. Text that isn't a number (a typo like "abc") is
   not a blank: it gives back `saved`, the score already there, so a slip
   never deletes a score. Without `saved` it is null. */
/**
 * @param {unknown} text
 * @param {number} max
 * @param {number | null} [saved]
 * @returns {any} the number, null, or `saved` as the caller gave it
 */
export function parsePointsInput(text, max, saved) {
  var str = String(text == null ? '' : text).trim();
  if (str === '') return null;
  var n = parseFloat(str.replace(',', '.'));
  if (!isFinite(n)) return saved === undefined ? null : saved;
  n = Math.max(0, n);
  if (max > 0) n = Math.min(max * POINTS_EXTRA_CREDIT_FACTOR, n);
  return Math.round(n * 100) / 100;
}

/* The % beside a points input, marked "bonus" above the maximum. `digits`
   1 prints one decimal (85.9%), anything else a whole % (86%), each as
   calc.js prints a %: on paper, a half rounding up (57.5% is 58%). Returns
   HTML; empty when there is no score. */
/**
 * @param {number | null | undefined} v
 * @param {number} max
 * @param {number | boolean} [digits]
 * @returns {string}
 */
export function pointsPctHtml(v, max, digits) {
  if (v == null || !(max > 0)) return '';
  var pct = (v / max) * 100;
  var html = (digits ? oneDecimal(pct).toFixed(1) : String(wholePercent(pct))) + '%';
  return v > max ? html + '<span class="gb-pts-bonus">bonus</span>' : html;
}

/* A points score as people write it: 33.5, 8, 12.25 — never 33.50 or 8.00. */
/**
 * @param {unknown} n
 * @returns {string}
 */
export function formatPoints(n) {
  var v = Number(n);
  if (!isFinite(v)) return '';
  return String(Math.round(v * 100) / 100);
}

/* An assessment's Factor as the app writes it: 2.3×, 1×, 0.5×. Anything
   that isn't more than 0 counts as 1 (getAssessmentWeight). */
/**
 * @param {unknown} w
 * @returns {string}
 */
export function formatFactor(w) {
  var v = Number(w);
  return (v > 0 && isFinite(v) ? formatPoints(v) : '1') + '\u00d7';
}

/* A points score times its assessment's Factor, for display only
   (DECISIONS, "The factored score"): 5 of 6 at Factor 4× is 20 of 24. The
   stored score stays the one entered and the course % is unchanged; the
   percent is the same either way. { points, outOf, factor }, or null where
   it means nothing: not points work (Complete/Incomplete included), a
   Factor of 1× (anything not more than 0 counts as 1, as
   getAssessmentWeight), or no score. maxPoints defaults to the
   assessment's own. */
/**
 * @param {AssessmentFields | null | undefined} a
 * @param {unknown} points
 * @param {number | null} [maxPoints]
 * @returns {{ points: number, outOf: number, factor: number } | null}
 */
export function factoredPoints(a, points, maxPoints) {
  if (!a || !isPointsScored(a) || isCompletionScored(a)) return null;
  var factor = Number(a.weight) > 0 ? Number(a.weight) : 1;
  if (factor === 1) return null;
  if (points == null || points === '' || !isFinite(Number(points))) return null;
  var most = maxPoints != null ? maxPoints : a.maxPoints != null ? a.maxPoints : a.max_points;
  var max = Number(most) || 100;
  return { points: Number(points) * factor, outOf: max * factor, factor: factor };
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

/**
 * @param {number | null | undefined} idx
 * @param {string} [fallbackName]
 * @returns {{ bg: string, fg: string }}
 */
export function categoryTintByIndex(idx, fallbackName) {
  if (typeof idx === 'number' && idx >= 0) {
    return CATEGORY_PALETTE[idx % CATEGORY_PALETTE.length];
  }
  // Fallback: caller passed only a label (no known position). Hash the
  // string to a palette slot so the same label always lands on the same
  // color, even if no course context is available.
  var label = (fallbackName || '').trim();
  if (!label || /^no category$/i.test(label)) return _CATEGORY_TINT_NEUTRAL;
  var h = 0;
  for (var i = 0; i < label.length; i++) h = (h * 31 + label.charCodeAt(i)) | 0;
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
/** @type {Record<string, string>} */
export const ASSESSMENT_TYPE_READS_AS = { audio: 'oral' };
export const ASSESSMENT_TYPE_MAX_LENGTH = 30;

/** A stored or typed type as the app reads it: a built-in or retired word
 *  in lowercase (Audio as oral), a teacher's own type as typed with its
 *  spaces tidied, '' for none.
 *  @param {unknown} t
 *  @returns {string} */
export function assessmentTypeKey(t) {
  var s = String(t == null ? '' : t)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, ASSESSMENT_TYPE_MAX_LENGTH)
    .trim();
  var low = s.toLowerCase();
  if (ASSESSMENT_TYPE_READS_AS[low]) return ASSESSMENT_TYPE_READS_AS[low];
  if (ASSESSMENT_TYPES.indexOf(low) >= 0 || ASSESSMENT_TYPES_RETIRED.indexOf(low) >= 0) return low;
  return s;
}

/** @param {{ evidenceType?: string } | null | undefined} a */
export function assessmentTypeOf(a) {
  return assessmentTypeKey(a && a.evidenceType);
}

/** "Oral", "Socratic Seminar", or "No Type".
 *  @param {unknown} t */
export function assessmentTypeLabel(t) {
  var k = assessmentTypeKey(t);
  return k ? k.charAt(0).toUpperCase() + k.slice(1) : 'No Type';
}

/** True for a type a teacher added (not in the list, not a retired word).
 *  @param {string} k a key from assessmentTypeKey */
export function isAddedAssessmentType(k) {
  return !!k && ASSESSMENT_TYPES.indexOf(k) < 0 && ASSESSMENT_TYPES_RETIRED.indexOf(k) < 0;
}

/** The types teachers added in a class's assessments, one per word
 *  whatever its case, A to Z.
 *  @param {Array<{ evidenceType?: string }>} assessments
 *  @returns {string[]} */
export function addedAssessmentTypes(assessments) {
  /** @type {Record<string, boolean>} */
  var seen = {};
  /** @type {string[]} */
  var out = [];
  (assessments || []).forEach(function (a) {
    var k = assessmentTypeOf(a);
    if (!isAddedAssessmentType(k) || seen[k.toLowerCase()]) return;
    seen[k.toLowerCase()] = true;
    out.push(k);
  });
  return out.sort(function (x, y) {
    return x.localeCompare(y);
  });
}

export const CATEGORY_REQUIRED_HINT =
  'This class has categories, so each assignment needs one to count toward the grade.';
export const NEEDS_CATEGORY_LABEL = 'Needs a Category';
export const NEEDS_CATEGORY_TIP =
  'This class has categories, so this work needs one. Edit the assignment to choose one.';
if (typeof window !== 'undefined') {
  window.categoryTintByIndex = categoryTintByIndex;
}
export const PROF_COLORS = {
  0: '#bbb',
  1: 'var(--score-1)',
  2: 'var(--score-2)',
  3: 'var(--score-3)',
  4: 'var(--score-4)',
};

// A section, subject or competency colour used as text: the same hue mixed
// with the text colour, so small labels stay readable in light and dark mode.
/**
 * @param {string} color
 * @returns {string}
 */
export function tintText(color) {
  return 'color-mix(in srgb, ' + color + ' 65%, var(--text))';
}
export const PROF_TINT = {
  0: 'rgba(187,187,187,0.12)',
  1: 'rgba(211,47,47,0.10)',
  2: 'rgba(192,122,0,0.10)',
  3: 'rgba(46,125,50,0.10)',
  4: 'rgba(21,101,192,0.12)',
};
export const CORE_COMPETENCIES = [
  { id: 'COM', label: 'Communicating', group: 'Communication', color: '#e67700' },
  { id: 'COL', label: 'Collaborating', group: 'Communication', color: '#e67700' },
  { id: 'CT', label: 'Creative Thinking', group: 'Thinking', color: 'var(--score-4)' },
  { id: 'CRT', label: 'Critical & Reflective Thinking', group: 'Thinking', color: 'var(--score-4)' },
  { id: 'PPI', label: 'Personal & Cultural Identity', group: 'Personal & Social', color: 'var(--score-3)' },
  { id: 'PAR', label: 'Personal Awareness & Responsibility', group: 'Personal & Social', color: 'var(--score-3)' },
  { id: 'SAR', label: 'Social Awareness & Responsibility', group: 'Personal & Social', color: 'var(--score-3)' },
];
/**
 * @param {string} id
 */
export function getCoreCompetency(id) {
  return CORE_COMPETENCIES.find(c => c.id === id);
}

/* ── Traditional Gradebook — grading scale, points, weights ── */
/* boundaries: the percent a points score needs for each proficiency. Not the
   letter cutoffs (BC_LETTER_BANDS): 50–59% is a C- but Developing here.
   percents: the percent each proficiency counts as in the course % (Counts
   As). The default is level ÷ 4, so 3 is 75% (docs/DECISIONS.md,
   "Proficiency percents"). */
export const DEFAULT_GRADING_SCALE = {
  boundaries: [
    { min: 86, proficiency: 4 },
    { min: 73, proficiency: 3 },
    { min: 50, proficiency: 2 },
    { min: 0, proficiency: 1 },
  ],
  percents: { 4: 100, 3: 75, 2: 50, 1: 25 },
  labels: null,
};

/* The steps a level can be scored at (no 1− or 4+, DECISIONS D8), lowest
   first, and where each sits on the 0–4 scale: a + or − is a third of a
   level, so 3+ is 3.33. Counts As can give each its own percent
   (grading_scale.percents, keyed as here); a step left out sits a third of
   the way between its whole levels. */
export const COUNTS_AS_STEPS = [
  { key: '1', at: 1 },
  { key: '1+', at: 4 / 3 },
  { key: '2-', at: 5 / 3 },
  { key: '2', at: 2 },
  { key: '2+', at: 7 / 3 },
  { key: '3-', at: 8 / 3 },
  { key: '3', at: 3 },
  { key: '3+', at: 10 / 3 },
  { key: '4-', at: 11 / 3 },
  { key: '4', at: 4 },
];

/* The BC letter grades and the course % each starts at (DECISIONS: fixed
   cutoffs). Under 50 is F once the course has ended, IE before
   (percentageToLetter). `level` is the colour a % in that band takes:
   A 4, B 3, C+ and C 2, C- and F 1. calc.js reads every letter cutoff from
   here. DEFAULT_GRADING_SCALE is a different thing: the teacher-editable
   points → proficiency scale, where 50–59% is Developing. */
export const BC_LETTER_BANDS = [
  { label: 'A', min: 86, level: 4 },
  { label: 'B', min: 73, level: 3 },
  { label: 'C+', min: 67, level: 2 },
  { label: 'C', min: 60, level: 2 },
  { label: 'C-', min: 50, level: 1 },
  { label: 'F', min: 0, level: 1 },
];

/* Counts As preset: each step on a BC letter band (A 86, B 73, C+ 67, C 60,
   C- 50). Extending is an A, Proficient a B that reaches A with a +,
   Developing a passing C range, and only plain Emerging fails (Colin,
   2026-10-29: 3+ is 86, Emerging 45). */
export const BC_LETTER_BAND_PERCENTS = {
  4: 100,
  '4-': 92,
  '3+': 86,
  3: 80,
  '3-': 73,
  '2+': 67,
  2: 63,
  '2-': 55,
  '1+': 50,
  1: 45,
};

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
export const CONFIDENCE_COLORS = { 1: 'var(--score-1)', 2: 'var(--score-2)', 3: 'var(--score-3)', 4: 'var(--score-4)' };

/* ── Learner Profile: Observation dimensions & constants ──── */
/* Two groups: Learning Dispositions (how they learn) + Relational & Identity (who they are) */
export const LEARNING_DIMS = ['engagement', 'curiosity', 'selfRegulation', 'resilience'];
export const RELATIONAL_DIMS = ['belonging', 'identity', 'collaboration', 'respect', 'responsibility'];
export const OBS_DIMS = LEARNING_DIMS.concat(RELATIONAL_DIMS);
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
export const OBS_SHORT = {
  engagement: 'Eng',
  curiosity: 'Curious',
  selfRegulation: 'Self-Reg',
  resilience: 'Resil',
  belonging: 'Belong',
  identity: 'Identity',
  collaboration: 'Collab',
  respect: 'Respect',
  responsibility: 'Respons.',
};
/* How often a student shows a disposition: one scale, used by the Term
   Questionnaire's pills and the printed report. Developing means proficiency
   only (DECISIONS "Report forms" 12). */
export const OBS_LEVEL_LABELS = { 0: 'Not Rated', 1: 'Rarely', 2: 'Sometimes', 3: 'Usually', 4: 'Consistently' };
export const OBS_LEVEL_COLORS = {
  0: 'var(--text-3)',
  1: 'var(--score-1)',
  2: 'var(--score-2)',
  3: 'var(--score-3)',
  4: 'var(--score-4)',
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
/**
 * @param {ObsPrivacy | null | undefined} ob
 * @returns {boolean}
 */
export function isReflectionObservation(ob) {
  return !!ob && ob.context === REFLECTION_OBS_CONTEXT;
}
/* Concern and Note observations are private: they can be about a vacation,
   a meeting with parents or a worry, so they never print or go home on any
   report, and the screens that list them say "Private" (Colin, Oct 29). An
   observation from a reflection is private whatever its type (above). */
/** @type {(string | null | undefined)[]} */
export const PRIVATE_OBS_SENTIMENTS = ['concern', 'note'];
/**
 * @param {ObsPrivacy | null | undefined} ob
 * @returns {boolean}
 */
export function isPrivateObservation(ob) {
  return !!ob && (isReflectionObservation(ob) || PRIVATE_OBS_SENTIMENTS.indexOf(ob.sentiment) >= 0);
}
/* The small "Private" label every observation list shows on a private one
   (styled in teacher/obs-capture.css, which the desktop and phone apps
   both load); on one from a reflection it says why it is not offered to a
   report. '' for any other observation. */
/**
 * @param {ObsPrivacy | null | undefined} ob
 * @returns {string}
 */
export function obsPrivateLabelHtml(ob) {
  if (!isPrivateObservation(ob)) return '';
  var lock = typeof LINE_ICONS !== 'undefined' ? LINE_ICONS.lock : '';
  if (isReflectionObservation(ob)) {
    return (
      '<span class="obs-private obs-from-reflection" title="Private: never printed or sent home">' +
      lock +
      'From a reflection. Not used in reports.</span>'
    );
  }
  return '<span class="obs-private" title="Private: never printed or sent home">' + lock + 'Private</span>';
}

export const OBS_CONTEXTS = {
  'whole-class': { label: 'Whole class' },
  'small-group': { label: 'Small group' },
  independent: { label: 'Independent' },
  presentation: { label: 'Presentation' },
  discussion: { label: 'Discussion' },
};

/* A follow-up's quick choices, in the order the chips show (Colin, Nov 17).
   Resolved closes a Concern. The keys are observation.follow_up_kind. */
export const OBS_FOLLOW_UP_KINDS = {
  called_home: { label: 'Called Home' },
  spoke_with_student: { label: 'Spoke With Student' },
  still_happening: { label: 'Still Happening' },
  resolved: { label: 'Resolved' },
};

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
/** @type {Record<string, string>} */
export const OBS_TAG_COLORS = {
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
/**
 * @param {unknown} key
 * @returns {string}
 */
export function obsTagColor(key) {
  var k = String(key || '');
  if (k.indexOf('cc:') === 0) return OBS_CC_COLOR;
  if (k.indexOf('tag:') === 0) return OBS_CUSTOM_COLOR;
  return OBS_TAG_COLORS[k] || '#999';
}

/* ── Card Widget Registry ─────────────────────────────────── */
export const WIDGET_REGISTRY = [
  { key: 'hero', label: 'Name & Proficiency', defaultOn: true },
  { key: 'toGrade', label: 'To Grade', defaultOn: true },
  { key: 'sectionBars', label: 'Section Progress', defaultOn: true },
  { key: 'completion', label: 'Evidence Coverage', defaultOn: true },
  { key: 'missingWork', label: 'Missing Work', defaultOn: false },
  { key: 'growth', label: 'Growth Journey', defaultOn: true },
  { key: 'obsSnippet', label: 'Latest Observation', defaultOn: true },
  { key: 'obsSummary', label: 'Observation Insights', defaultOn: false },
  { key: 'flagStatus', label: 'Flag', defaultOn: false },
  { key: 'reflection', label: 'Student Voice', defaultOn: false },
  { key: 'dispositions', label: 'Learner Dispositions', defaultOn: true },
  { key: 'traits', label: 'Character Strengths', defaultOn: false },
  { key: 'concerns', label: 'Concerns', defaultOn: false },
  { key: 'workHabits', label: 'Work Habits & Participation', defaultOn: false },
  { key: 'growthAreas', label: 'Growth Areas', defaultOn: false },
  { key: 'narrative', label: 'Teacher Comment', defaultOn: false },
  { key: 'actions', label: 'Action Buttons', defaultOn: true },
];
export const WIDGET_KEYS = WIDGET_REGISTRY.map(function (w) {
  return w.key;
});

/* ── Social / Character Traits ────────────────────────────── */
export const SOCIAL_TRAITS_POSITIVE = [
  { id: 'leader', label: 'Leader' },
  { id: 'collaborative', label: 'Collaborative' },
  { id: 'independent', label: 'Independent' },
  { id: 'peer-mentor', label: 'Peer Mentor' },
  { id: 'risk-taker', label: 'Risk Taker' },
  { id: 'reflective', label: 'Reflective' },
  { id: 'creative', label: 'Creative Thinker' },
  { id: 'persistent', label: 'Persistent' },
  { id: 'organized', label: 'Organized' },
  { id: 'empathetic', label: 'Empathetic' },
  { id: 'curious', label: 'Curious' },
  { id: 'respectful', label: 'Respectful' },
  { id: 'positive-attitude', label: 'Positive Attitude' },
  { id: 'detail-oriented', label: 'Detail-Oriented' },
  { id: 'advocate', label: 'Self-Advocate' },
];
export const SOCIAL_TRAITS_CONCERN = [
  { id: 'needs-support', label: 'Needs Support' },
  { id: 'often-late', label: 'Often Late' },
  { id: 'device-issue', label: 'Device Issue' },
  { id: 'reminders-focus', label: 'Reminders to Focus' },
  { id: 'often-absent', label: 'Often Absent' },
  { id: 'incomplete-work', label: 'Incomplete Work' },
  { id: 'disorganized', label: 'Disorganized' },
  { id: 'off-task', label: 'Off-Task Behaviour' },
  { id: 'social-conflicts', label: 'Social Conflicts' },
  { id: 'low-confidence', label: 'Low Confidence' },
  { id: 'avoids-challenges', label: 'Avoids Challenges' },
  { id: 'rushed-work', label: 'Rushes Work' },
];
export const SOCIAL_TRAITS_POSITIVE_IDS = new Set(
  SOCIAL_TRAITS_POSITIVE.map(function (t) {
    return t.id;
  }),
);
export const SOCIAL_TRAITS_CONCERN_IDS = new Set(
  SOCIAL_TRAITS_CONCERN.map(function (t) {
    return t.id;
  }),
);

/* ── Shared HTML: Unified Toolbar ──────────────────────────── */
export const TB_SIDEBAR_SVG = `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="2.5" width="13" height="11" rx="2"/><line x1="5.5" y1="2.5" x2="5.5" y2="13.5"/></svg>`;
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
export const TB_PAGES = [
  { id: 'dashboard', label: 'Dashboard', href: '/dashboard' },
  { id: 'assignments', label: 'Assignments', href: '/assignments' },
  // Drawn only while the build switch is on (renderDock in teacher/ui.js).
  { id: 'bulletins', label: 'Bulletins', href: '/bulletins', flag: 'bulletins' },
  { id: 'observations', label: 'Observations', href: '/observations' },
  { id: 'spreadsheet', label: 'Gradebook', href: '/gradebook' },
  { id: 'reports', label: 'Reporting', href: '/reports' },
];

/* ── Idempotent write RPCs ──────────────────────────────────── */
/* Server-side write paths that accept an optional `p_idempotency_key uuid`
   (migration 20260423_write_path_idempotency). Each caches its result per
   (key, teacher, endpoint) through fv_idem_check / fv_idem_store, so a retry
   of a call that committed server-side but whose response never reached the
   client returns the original row instead of inserting a duplicate.

   IMPORTANT: this list must stay in lockstep with the server. Naming an
   endpoint here that has not had the parameter added makes every call to it
   fail with "function … does not exist", because PostgREST resolves overloads
   by argument name. Verify against the database before adding one:

     select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and exists (select 1 from unnest(p.proargnames) a where a = 'p_idempotency_key');

   Read by shared/data.js (direct online writes) and shared/offline-queue.js
   (queued writes replayed on reconnect). save_term_rating, save_report_config,
   update_course, upsert_goal, upsert_core_self_assessment, upsert_reflection and
   save_term_attendance took theirs in migrations/2026121501_idempotency_keys_seven.sql; set_no_school_day,
   note_quiz_written and the three set_bank_ functions were made with theirs (2026121602 to 2026121604). */
export const FV_IDEMPOTENT_RPCS = {
  move_rubric_scores: true,
  add_criterion_comment: true,
  add_rubric_overall_comment: true,
  answer_team_request: true,
  change_groups: true,
  create_assessment: true,
  create_course: true,
  create_custom_tag: true,
  create_observation: true,
  create_observation_follow_up: true,
  create_report_issue: true,
  create_student_and_enroll: true,
  delete_comment_template: true,
  delete_guardian: true,
  delete_push_subscription: true,
  delete_questionnaire: true,
  delete_report_issue: true,
  delete_report_template: true,
  delete_withdrawn_student: true,
  duplicate_assessment: true,
  duplicate_course: true,
  import_json_restore: true,
  import_roster_csv: true,
  note_course_opened: true,
  note_quiz_written: true,
  patch_teacher_preferences: true,
  reenrol_student: true,
  remove_section: true,
  restore_section: true,
  save_comment_template: true,
  save_push_subscription: true,
  save_report_template: true,
  save_recording_comments: true,
  save_recording_transcript: true,
  save_report_config: true,
  save_score_report_note: true,
  save_term_attendance: true,
  save_term_rating: true,
  set_assessment_recording: true,
  set_bank_answer: true,
  set_bank_offer: true,
  set_bank_review_status: true,
  set_no_school_day: true,
  set_questionnaire_on: true,
  set_rubric_printed: true,
  set_student_note: true,
  submit_support_report: true,
  update_course: true,
  update_observation_follow_up: true,
  upsert_category: true,
  upsert_competency_group: true,
  upsert_core_self_assessment: true,
  upsert_goal: true,
  upsert_guardian: true,
  upsert_module: true,
  upsert_note: true,
  upsert_observation_template: true,
  upsert_questionnaire: true,
  upsert_reflection: true,
  upsert_rubric: true,
  upsert_section: true,
  upsert_subject: true,
  upsert_tag: true,
  withdraw_student: true,
};

/* Open a class from this device's saved copy and check the server in the
   background (docs/class-loading-plan.md, Phase 4). false loads every class
   from the server first, as before. */
export const FV_CACHE_FIRST = true;

/* Every keyboard shortcut the app declares through aria-keyshortcuts, one
   row each: where it works, what it does, and the aria-keyshortcuts value
   word for word (alternatives separated by spaces: Control for Windows,
   Meta for the Mac's ⌘). The Help panel's Keyboard Shortcuts sheet and the
   help site's Keyboard Shortcuts article are both built from this list, and
   tests/keyboard-shortcuts.test.js fails when an aria-keyshortcuts in the
   app is missing here. */
export const KEYBOARD_SHORTCUTS = [
  { context: 'Any Page', action: 'Show Keyboard Shortcuts', keys: '?' },
  { context: 'Help', action: 'Close Help', keys: 'Escape' },
  { context: 'New Assessment', action: 'Create and Add Another', keys: 'Control+Shift+Enter Meta+Shift+Enter' },
  { context: 'Grading With a Rubric', action: 'Comment on the Selected Criterion', keys: 'C' },
  { context: 'Comment on a Criterion', action: 'Next Criterion', keys: 'Enter' },
];

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  PRONOUNS_OPTIONS,
  BC_DESIGNATIONS,
  SUPPORT_FLAGS,
  designationInfo,
  PROF_LABELS,
  PROF_CODES,
  LEVEL_ORDER_DEFAULT,
  levelOrderFor,
  SCORE_MOD_STEP,
  normalizeScoreMod,
  scoreModValue,
  scoreModSuffix,
  formatScoreLevel,
  COMPLETE_MAX_POINTS,
  isCompletionScored,
  isDibelsScored,
  DIBELS_COURSE_TAGS,
  courseOffersDibels,
  DIBELS_CUTS,
  DIBELS_PERIOD_NAMES,
  DIBELS_LEVELS,
  dibelsAccuracy,
  dibelsMazeAdjusted,
  dibelsLevel,
  dibelsPeriodFor,
  isPointsScored,
  isScoreEntered,
  UNLINKED_TAG_ID,
  isUnlinkedTag,
  rubricCriterionScoreKeys,
  scoreTagIds,
  rubricCriterionColumns,
  POINTS_EXTRA_CREDIT_FACTOR,
  parsePointsInput,
  pointsPctHtml,
  formatFactor,
  factoredPoints,
  CATEGORY_PALETTE,
  _CATEGORY_TINT_NEUTRAL,
  ASSESSMENT_TYPES,
  ASSESSMENT_TYPES_RETIRED,
  ASSESSMENT_TYPE_READS_AS,
  ASSESSMENT_TYPE_MAX_LENGTH,
  assessmentTypeKey,
  assessmentTypeOf,
  assessmentTypeLabel,
  isAddedAssessmentType,
  addedAssessmentTypes,
  CATEGORY_REQUIRED_HINT,
  NEEDS_CATEGORY_LABEL,
  NEEDS_CATEGORY_TIP,
  PROF_COLORS,
  tintText,
  PROF_TINT,
  CORE_COMPETENCIES,
  getCoreCompetency,
  DEFAULT_GRADING_SCALE,
  COUNTS_AS_STEPS,
  BC_LETTER_BANDS,
  BC_LETTER_BAND_PERCENTS,
  SUBJECT_COLOURS,
  _AVATAR_COLORS,
  CONFIDENCE_LABELS,
  CONFIDENCE_COLORS,
  LEARNING_DIMS,
  RELATIONAL_DIMS,
  OBS_DIMS,
  OBS_LABELS,
  OBS_SHORT,
  OBS_LEVEL_LABELS,
  OBS_LEVEL_COLORS,
  OBS_SENTIMENTS,
  REFLECTION_OBS_CONTEXT,
  isReflectionObservation,
  PRIVATE_OBS_SENTIMENTS,
  isPrivateObservation,
  obsPrivateLabelHtml,
  OBS_CONTEXTS,
  OBS_FOLLOW_UP_KINDS,
  OBS_STARTER_SUGGESTIONS,
  OBS_TAG_COLORS,
  OBS_CC_COLOR,
  OBS_CUSTOM_COLOR,
  obsTagColor,
  WIDGET_REGISTRY,
  WIDGET_KEYS,
  SOCIAL_TRAITS_POSITIVE,
  SOCIAL_TRAITS_CONCERN,
  SOCIAL_TRAITS_POSITIVE_IDS,
  SOCIAL_TRAITS_CONCERN_IDS,
  TB_SIDEBAR_SVG,
  _LINE_SVG,
  LINE_ICONS,
  TB_PAGES,
  FV_IDEMPOTENT_RPCS,
  FV_CACHE_FIRST,
  KEYBOARD_SHORTCUTS,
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
