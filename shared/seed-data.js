/* gb-seed-data.js — Demo seed data for FullVision (extracted from gb-common.js) */

/* The demo class is written as one school term ending SEED_LAST_DAY. When it
   is seeded, every date moves by the same number of days so SEED_LAST_DAY
   lands on yesterday and the class always looks current. No date in this
   file may be later than SEED_LAST_DAY. */
import { ClassCopies } from './class-copies.js';
import { COMPLETE_MAX_POINTS, CORE_COMPETENCIES, UNLINKED_TAG_ID, normalizeScoreMod } from './constants.js';
import { Grader } from './grader.js';
import { QuizPiece } from './quiz-piece.js';
import { _quizDemoKey, _quizDemoLoad, quizDefaults } from './data-quizzes.js';
import { quizBlankIds, quizBlanksForm } from './quiz-blanks.js';
import { quizByLevel } from './calc.js';
import { quizItemOrder } from './quiz-try-rules.js';
import { quizMatchForm } from './quiz-match.js';
import { saveCategories } from './data-categories.js';
import { saveLearningMap } from './data-learning-map.js';
import { saveModules } from './data-student-records.js';
import { saveQuickObs } from './data-observations.js';
import { saveStudents } from './data-roster.js';
import { saveTermRatings } from './data-term-ratings.js';
import { studentWorkGradingStarted } from './data-student-work.js';
import { uid } from './data-utilities.js';

export const SEED_LAST_DAY = '2026-03-21';

export const _DATE_RE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/;

/* ── The demo class ─────────────────────────────────────────────
   Demo Mode's Science 8 class and its built-in learning map, the map used
   only when the curriculum bank cannot load. They lived in constants.js,
   which every page loads; they belong with the rest of the sample data
   (S5-F5). Declared with var so this file can be run again in a page that
   has already run it (the tests do). */
export var DEFAULT_COURSES = {
  sci8: {
    id: 'sci8',
    name: 'Science 8',
    block: 'A',
    // Demo Mode's class: Proficiency, Mean, Emerging First (Colin, 2026-10-26).
    gradingSystem: 'proficiency',
    calcMethod: 'average',
    decayWeight: 0.65,
    levelOrder: 'asc',
    curriculumTags: ['SCI8'],
  },
};

/* ── Learning Map: Learning Standards (flat format) ─────────── */
/** @type {Record<string, any>} */
export var LEARNING_MAP = {
  sci8: {
    _flatVersion: 2,
    subjects: [{ id: 'SCI8', name: 'Science 8', color: '#0891b2' }],
    sections: [
      {
        id: 'QAP',
        subject: 'SCI8',
        name: 'Questioning and Predicting',
        shortName: 'Questioning',
        color: '#0891b2',
        tags: [
          {
            id: 'QAP',
            label: 'Question and Predict',
            text: '',
            color: '#0891b2',
            subject: 'SCI8',
            name: 'Questioning and Predicting',
            shortName: 'Questioning',
            i_can_statements: [
              'I can identify a scientific question that genuinely interests me and pursue it with curiosity.',
              'I can make careful observations of the natural world and generate questions based on what I notice.',
              'I can formulate a hypothesis and predict what I think will happen in an investigation.',
            ],
          },
        ],
      },
      {
        id: 'PI',
        subject: 'SCI8',
        name: 'Planning and Conducting',
        shortName: 'Planning',
        color: '#0891b2',
        tags: [
          {
            id: 'PI',
            label: 'Plan Investigations',
            text: '',
            color: '#0891b2',
            subject: 'SCI8',
            name: 'Planning and Conducting',
            shortName: 'Planning',
            i_can_statements: [
              'I can plan a fair test by identifying and controlling variables.',
              'I can choose the right tools and methods to collect accurate and reliable data.',
              'I can use appropriate SI units and convert between units when needed.',
              'I can follow safety and ethical guidelines during investigations.',
            ],
          },
        ],
      },
      {
        id: 'IP',
        subject: 'SCI8',
        name: 'Processing and Analyzing Data and Information',
        shortName: 'Processing',
        color: '#0891b2',
        tags: [
          {
            id: 'IP',
            label: 'Identify Patterns',
            text: '',
            color: '#0891b2',
            subject: 'SCI8',
            name: 'Processing and Analyzing Data and Information',
            shortName: 'Processing',
            i_can_statements: [
              'I can organize data into tables and graphs to reveal patterns.',
              'I can analyze my data to identify trends, patterns, and relationships.',
              'I can apply First Peoples knowledge and perspectives as valid sources of scientific understanding.',
              'I can use scientific understanding to draw conclusions supported by evidence.',
            ],
          },
        ],
      },
      {
        id: 'EM',
        subject: 'SCI8',
        name: 'Evaluating',
        shortName: 'Evaluating',
        color: '#0891b2',
        tags: [
          {
            id: 'EM',
            label: 'Evaluate Methods',
            text: '',
            color: '#0891b2',
            subject: 'SCI8',
            name: 'Evaluating',
            shortName: 'Evaluating',
            i_can_statements: [
              'I can identify sources of error in my investigation and suggest specific improvements.',
              'I can evaluate the quality of my data and explain how it could be made more reliable.',
              'I can consider the social, ethical, and environmental implications of a scientific issue.',
              'I can exercise informed skepticism \u2014 questioning claims and demanding evidence.',
            ],
          },
        ],
      },
      {
        id: 'CA',
        subject: 'SCI8',
        name: 'Applying and Innovating',
        shortName: 'Applying',
        color: '#0891b2',
        tags: [
          {
            id: 'CA',
            label: 'Community Applications',
            text: '',
            color: '#0891b2',
            subject: 'SCI8',
            name: 'Applying and Innovating',
            shortName: 'Applying',
            i_can_statements: [
              "I can apply what I've learned in science to a new situation or problem.",
              'I can design a project or solution that addresses a real need in my community or the world.',
              'I can generate and refine creative ideas when problem-solving.',
            ],
          },
        ],
      },
      {
        id: 'SC',
        subject: 'SCI8',
        name: 'Communicating',
        shortName: 'Communicating',
        color: '#0891b2',
        tags: [
          {
            id: 'SC',
            label: 'Scientific Communication',
            text: '',
            color: '#0891b2',
            subject: 'SCI8',
            name: 'Communicating',
            shortName: 'Communicating',
            i_can_statements: [
              'I can communicate my scientific findings clearly using appropriate scientific vocabulary.',
              'I can use digital tools to represent and share scientific information.',
              "I can express how my local environment and First Peoples perspectives relate to the science I'm learning.",
            ],
          },
        ],
      },
    ],
  },
};

export function _seedShiftDays() {
  var today = Date.parse(getTodayStr() + 'T00:00:00Z');
  var last = Date.parse(SEED_LAST_DAY + 'T00:00:00Z');
  return Math.round((today - last) / 86400000) - 1;
}

// The June 30 on or after today: the end of the demo's school year.
export function _seedSchoolYearEnd() {
  var today = getTodayStr();
  var year = Number(today.slice(0, 4));
  return today.slice(5) > '06-30' ? year + 1 + '-06-30' : year + '-06-30';
}

// A deep copy of value with every date string moved by days.
export function shiftSeedDates(value, days) {
  if (typeof value === 'string') {
    if (!_DATE_RE.test(value)) return value;
    if (value.length === 10) {
      return new Date(Date.parse(value + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
    }
    return new Date(Date.parse(value) + days * 86400000).toISOString();
  }
  if (Array.isArray(value)) {
    return value.map(function (v) {
      return shiftSeedDates(v, days);
    });
  }
  if (value && typeof value === 'object') {
    var out = {};
    Object.keys(value).forEach(function (k) {
      out[k] = shiftSeedDates(value[k], days);
    });
    return out;
  }
  return value;
}

export function seedIfNeeded() {
  // Don't re-seed if user deliberately deleted all data
  if (localStorage.getItem('gb-data-wiped') === '1') return;
  var _didSeed = false;
  var shift = _seedShiftDays();
  var current = function (value) {
    return shiftSeedDates(value, shift);
  };
  /* ────────────────────────────────────────────────────────────
     Student roster: Science 8
     ──────────────────────────────────────────────────────────── */
  const SHARED_ROSTER = [
    {
      id: 'st1',
      firstName: 'Cece',
      lastName: 'Adeyemi',
      preferred: 'Cece',
      pronouns: 'she/her',
      studentNumber: 'STU-201',
      dateOfBirth: '2012-04-11',
      email: 'cece.adeyemi@students.example.ca',
      attendance: [],
      sortName: 'Adeyemi Cece',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st2',
      firstName: 'Noor',
      lastName: 'Al-Rashid',
      preferred: 'Noor',
      pronouns: 'she/her',
      studentNumber: 'STU-202',
      dateOfBirth: '2012-08-23',
      email: 'noor.alrashid@students.example.ca',
      attendance: [],
      sortName: 'Al-Rashid Noor',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st3',
      firstName: 'Sam',
      lastName: 'Blackwood',
      preferred: 'Sam',
      pronouns: 'they/them',
      studentNumber: 'STU-203',
      dateOfBirth: '2012-01-07',
      email: 'sam.blackwood@students.example.ca',
      attendance: [],
      sortName: 'Blackwood Sam',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st4',
      firstName: 'Liam',
      lastName: 'Chen',
      preferred: 'Liam',
      pronouns: 'he/him',
      studentNumber: 'STU-204',
      dateOfBirth: '2012-06-19',
      email: 'liam.chen@students.example.ca',
      attendance: [],
      sortName: 'Chen Liam',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st5',
      firstName: 'Mateo',
      lastName: 'Cruz',
      preferred: 'Mateo',
      pronouns: 'he/him',
      studentNumber: 'STU-205',
      dateOfBirth: '2012-11-02',
      email: 'mateo.cruz@students.example.ca',
      attendance: [],
      sortName: 'Cruz Mateo',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st6',
      firstName: 'Ethan',
      lastName: 'Dubois',
      preferred: 'Ethan',
      pronouns: 'he/him',
      studentNumber: 'STU-206',
      dateOfBirth: '2012-03-30',
      email: 'ethan.dubois@students.example.ca',
      attendance: [],
      sortName: 'Dubois Ethan',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st7',
      firstName: 'Jasper',
      lastName: 'Gill',
      preferred: 'Jas',
      pronouns: 'he/him',
      studentNumber: 'STU-207',
      dateOfBirth: '2012-09-14',
      email: 'jasper.gill@students.example.ca',
      attendance: [],
      sortName: 'Gill Jasper',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st8',
      firstName: 'Fatima',
      lastName: 'Hassan',
      preferred: 'Fatima',
      pronouns: 'she/her',
      studentNumber: 'STU-208',
      dateOfBirth: '2012-12-05',
      email: 'fatima.hassan@students.example.ca',
      attendance: [],
      sortName: 'Hassan Fatima',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st9',
      firstName: 'Priya',
      lastName: 'Kaur',
      preferred: 'Priya',
      pronouns: 'she/her',
      studentNumber: 'STU-209',
      dateOfBirth: '2012-02-17',
      email: 'priya.kaur@students.example.ca',
      attendance: [],
      sortName: 'Kaur Priya',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st10',
      firstName: 'Jordan',
      lastName: 'Kim',
      preferred: 'Jordan',
      pronouns: 'he/him',
      studentNumber: 'STU-210',
      dateOfBirth: '2012-07-08',
      email: 'jordan.kim@students.example.ca',
      attendance: [],
      sortName: 'Kim Jordan',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st11',
      firstName: 'Ines',
      lastName: 'Larsen',
      preferred: 'Ines',
      pronouns: 'she/her',
      studentNumber: 'STU-211',
      dateOfBirth: '2012-05-25',
      email: 'ines.larsen@students.example.ca',
      attendance: [],
      sortName: 'Larsen Ines',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st12',
      firstName: 'Marcus',
      lastName: 'Lee',
      preferred: 'Marcus',
      pronouns: 'he/him',
      studentNumber: 'STU-212',
      dateOfBirth: '2012-10-13',
      email: 'marcus.lee@students.example.ca',
      attendance: [],
      sortName: 'Lee Marcus',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st13',
      firstName: 'Amara',
      lastName: 'Osei',
      preferred: 'Amara',
      pronouns: 'she/her',
      studentNumber: 'STU-213',
      dateOfBirth: '2012-01-29',
      email: 'amara.osei@students.example.ca',
      attendance: [],
      sortName: 'Osei Amara',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st14',
      firstName: 'Sofia',
      lastName: 'Petrov',
      preferred: 'Sofia',
      pronouns: 'she/her',
      studentNumber: 'STU-214',
      dateOfBirth: '2012-08-04',
      email: 'sofia.petrov@students.example.ca',
      attendance: [],
      sortName: 'Petrov Sofia',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st15',
      firstName: 'Tyler',
      lastName: 'Rowe',
      preferred: 'Tyler',
      pronouns: 'he/him',
      studentNumber: 'STU-215',
      dateOfBirth: '2012-04-22',
      email: 'tyler.rowe@students.example.ca',
      attendance: [],
      sortName: 'Rowe Tyler',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st16',
      firstName: 'Aiden',
      lastName: 'Singh',
      preferred: 'Aiden',
      pronouns: 'he/him',
      studentNumber: 'STU-216',
      dateOfBirth: '2012-06-30',
      email: 'aiden.singh@students.example.ca',
      attendance: [],
      sortName: 'Singh Aiden',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st17',
      firstName: 'Olivia',
      lastName: 'Tam',
      preferred: 'Olivia',
      pronouns: 'she/her',
      studentNumber: 'STU-217',
      dateOfBirth: '2012-11-18',
      email: 'olivia.tam@students.example.ca',
      attendance: [],
      sortName: 'Tam Olivia',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st18',
      firstName: 'Raj',
      lastName: 'Venkatesh',
      preferred: 'Raj',
      pronouns: 'he/him',
      studentNumber: 'STU-218',
      dateOfBirth: '2012-03-09',
      email: 'raj.venkatesh@students.example.ca',
      attendance: [],
      sortName: 'Venkatesh Raj',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st19',
      firstName: 'Maya',
      lastName: 'Wilson',
      preferred: 'Maya',
      pronouns: 'she/her',
      studentNumber: 'STU-219',
      dateOfBirth: '2012-09-27',
      email: 'maya.wilson@students.example.ca',
      attendance: [],
      sortName: 'Wilson Maya',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st20',
      firstName: 'Liv',
      lastName: 'Zhao',
      preferred: 'Liv',
      pronouns: 'she/her',
      studentNumber: 'STU-220',
      dateOfBirth: '2012-12-16',
      email: 'liv.zhao@students.example.ca',
      attendance: [],
      sortName: 'Zhao Liv',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st21',
      firstName: 'Hannah',
      lastName: 'Berg',
      preferred: 'Hannah',
      pronouns: 'she/her',
      studentNumber: 'STU-221',
      dateOfBirth: '2012-07-14',
      email: 'hannah.berg@students.example.ca',
      attendance: [],
      sortName: 'Berg Hannah',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st22',
      firstName: 'Darius',
      lastName: 'Thompson',
      preferred: 'Darius',
      pronouns: 'he/him',
      studentNumber: 'STU-222',
      dateOfBirth: '2012-02-08',
      email: 'darius.thompson@students.example.ca',
      attendance: [],
      sortName: 'Thompson Darius',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st23',
      firstName: 'Mei',
      lastName: 'Wong',
      preferred: 'Mei',
      pronouns: 'she/her',
      studentNumber: 'STU-223',
      dateOfBirth: '2012-11-30',
      email: 'mei.wong@students.example.ca',
      attendance: [],
      sortName: 'Wong Mei',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st24',
      firstName: 'Caleb',
      lastName: 'Firth',
      preferred: 'Caleb',
      pronouns: 'he/him',
      studentNumber: 'STU-224',
      dateOfBirth: '2012-05-17',
      email: 'caleb.firth@students.example.ca',
      attendance: [],
      sortName: 'Firth Caleb',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st25',
      firstName: 'Anisa',
      lastName: 'Jama',
      preferred: 'Anisa',
      pronouns: 'she/her',
      studentNumber: 'STU-225',
      dateOfBirth: '2012-09-03',
      email: 'anisa.jama@students.example.ca',
      attendance: [],
      sortName: 'Jama Anisa',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st26',
      firstName: 'Leo',
      lastName: 'Martineau',
      preferred: 'Leo',
      pronouns: 'he/him',
      studentNumber: 'STU-226',
      dateOfBirth: '2012-01-22',
      email: 'leo.martineau@students.example.ca',
      attendance: [],
      sortName: 'Martineau Leo',
      enrolledDate: '2025-09-02',
    },
    {
      id: 'st27',
      firstName: 'Tessa',
      lastName: 'Ironside',
      preferred: 'Tessa',
      pronouns: 'she/her',
      studentNumber: 'STU-227',
      dateOfBirth: '2012-06-09',
      email: 'tessa.ironside@students.example.ca',
      attendance: [],
      sortName: 'Ironside Tessa',
      enrolledDate: '2025-09-02',
    },
  ];

  const STIDS = SHARED_ROSTER.map(s => s.id);
  const SCI8_CATEGORIES = [
    { id: 'sci8-cat-labs', name: 'Labs & Investigations', weight: 40, displayOrder: 0 },
    { id: 'sci8-cat-projects', name: 'Projects & Communication', weight: 35, displayOrder: 1 },
    { id: 'sci8-cat-checks', name: 'Quizzes & Checks', weight: 25, displayOrder: 2 },
  ];
  const SCI8_CATEGORY_IDS = SCI8_CATEGORIES.reduce((acc, category) => {
    acc[category.id] = category.id;
    return acc;
  }, {});

  function getSci8CategoryId(assessment) {
    if (!assessment) return null;
    if (assessment.scoreMode === 'points' || assessment.scoreMode === 'complete' || assessment.evidenceType === 'quiz')
      return SCI8_CATEGORY_IDS['sci8-cat-checks'];
    if (assessment.evidenceType === 'lab' || assessment.evidenceType === 'observation')
      return SCI8_CATEGORY_IDS['sci8-cat-labs'];
    return SCI8_CATEGORY_IDS['sci8-cat-projects'];
  }

  function normalizeSci8Assessments(assessments) {
    return (assessments || []).map(assessment => {
      const out = Object.assign({}, assessment);
      const categoryId = getSci8CategoryId(out);
      out.categoryId = categoryId;
      out.category_id = categoryId;
      delete out.type;
      return out;
    });
  }

  /* helper: a + or − for about a quarter of proficiency scores, fixed per
     student, assessment and tag so the demo looks the same every time. A
     rubric gets one sign for the whole assessment: a competency can sit in
     two criteria, and its score is shared by both. */
  function seedScoreMod(sid, a, row, level) {
    if (a.scoreMode === 'points' || a.scoreMode === 'complete') return 0;
    var key = sid + '|' + a.id + '|' + row;
    var h = 0;
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    var pick = h % 100;
    var mod = pick < 12 ? 1 : pick < 24 ? -1 : 0;
    return normalizeScoreMod(level, mod);
  }

  /* helper: build score entries from a compact map */
  function buildScores(studentIds, assessments, scoreMap, rubrics) {
    const sc = {};
    const rubricById = {};
    (rubrics || []).forEach(r => {
      rubricById[r.id] = r;
    });
    studentIds.forEach((sid, idx) => {
      sc[sid] = [];
      assessments.forEach(a => {
        let baseScore = scoreMap[a.id] ? scoreMap[a.id][idx] : 0;
        if (baseScore === 0) return; // blank — not yet assessed
        // Complete/Incomplete work: 1 is Complete, -1 is Incomplete (a 0).
        if (a.scoreMode === 'complete') baseScore = baseScore > 0 ? COMPLETE_MAX_POINTS : 0;
        // Rubric work is scored per criterion, under the criterion's id.
        const rubric = a.rubricId ? rubricById[a.rubricId] : null;
        // Untagged work scores under the class-wide key, as scoreTagIds does.
        const tagged = a.tagIds && a.tagIds.length ? a.tagIds : [UNLINKED_TAG_ID];
        const keys = rubric ? rubric.criteria.map(c => c.id) : tagged;
        keys.forEach(tagId => {
          const mod = seedScoreMod(sid, a, a.rubricId ? 'rubric' : tagId, baseScore);
          sc[sid].push({
            id: uid(),
            assessmentId: a.id,
            tagId,
            score: baseScore,
            ...(mod ? { mod } : {}),
            date: a.date,
            categoryId: a.categoryId || a.category_id || null,
            category_id: a.categoryId || a.category_id || null,
            note: '',
            created: a.created,
          });
        });
      });
    });
    return sc;
  }

  /* helper: build quick obs from compact list */
  function buildObs(entries) {
    const obs = {};
    entries.forEach(s => {
      if (!obs[s.sid]) obs[s.sid] = [];
      const ts = new Date(s.date + 'T12:00:00');
      const id = 'qo_seed_' + s.sid + '_' + obs[s.sid].length;
      obs[s.sid].push({
        id: id,
        text: s.text,
        dims: s.dims || [],
        sentiment: s.sentiment || null,
        context: s.context || null,
        created: ts.toISOString(),
        date: s.date,
        ...(s.assessmentId
          ? { assignmentContext: { assessmentId: s.assessmentId, assessmentTitle: s.assessmentTitle } }
          : {}),
        // Follow-ups under it (docs/DECISIONS.md, "Observation follow-ups").
        ...(s.followUps
          ? {
              followUps: s.followUps.map((f, i) => ({
                id: 'fu_seed_' + id.slice(8) + '_' + i,
                kind: f.kind || null,
                text: f.text || '',
                created: new Date(f.date + 'T12:00:00').toISOString(),
                date: f.date,
              })),
            }
          : {}),
      });
    });
    return current(obs);
  }

  /* ── The demo's competencies ──────────────────────────────────
     The sample work below was written against six broad areas of Science 8
     (QAP, PI, IP, EM, CA, SC), one per Ministry folder. With the bank loaded,
     rubric work becomes one competency from each area's folder (DEMO_AREAS),
     its assessments and criteria alike, and other work gets the competencies
     picked for it (DEMO_WORK). */
  const demoBankMap =
    typeof buildLearningMapFromTags === 'function' && typeof CURRICULUM_INDEX !== 'undefined' && CURRICULUM_INDEX
      ? buildLearningMapFromTags(['SCI8'])
      : null;
  // Rubric work: each area becomes the competency at the rubric's place in
  // DEMO_RUBRICS, for its assessments and its criteria alike.
  const DEMO_AREAS = {
    QAP: ['QP3', 'QP4', 'QP5', 'QP2'],
    PI: ['PC2', 'PC3', 'PC1', 'PC5'],
    IP: ['PA4', 'PA5', 'PA3', 'PA1'],
    EM: ['EV2', 'EV1', 'EV4', 'EV3'],
    CA: ['AP3', 'AP4', 'AP1', 'AP2'],
    SC: ['CM1', 'CM2', 'CM1', 'CM2'],
  };
  // Other work: the competencies each piece assesses, picked for its title.
  // With the rubric work they reach every competency
  // (tests/demo-seed-bank.test.js).
  const DEMO_WORK = {
    sci8a2: ['PA5', 'CM1'], // Immune System Quick Check
    sci8a7: ['PA3', 'EV5'], // Atomic Theory & Elements Quiz
    sci8a10: ['PC3', 'PC4'], // Mid-Year Lab Skills Check
    sci8a17: ['PC4', 'EV2'], // Forces & Motion Quick Check
    sci8q1: ['PA5'], // Cell Structure Quiz
    sci8q2: ['PA3'], // Periodic Table Quiz
    sci8q3: ['CM1'], // KMT Vocabulary Check
    sci8q5: ['PA1'], // Ecology Matching Quiz
    sci8q6: ['PA4'], // Chemical Formulas Quiz
    sci8q7: ['QP1'], // Plate Tectonics Quiz
    sci8q8: ['PA4'], // Energy Forms Quiz
    sci8q9: ['PC3'], // Microscope Skills Check
    sci8q10: ['QP2'], // Scientific Method Quiz
    sci8q11: ['PA5'], // Body Systems Quiz
    sci8q12: ['PA3'], // Data Reading Quiz
    sci8t1: ['PA5', 'CM1'], // Cells & Body Systems Unit Test
    sci8t2: ['PA4', 'EV1'], // Chemistry & Matter Unit Test
    sci8t3: ['PA1', 'EV6'], // Earth Science Unit Test
    sci8t4: ['PA1', 'PA2', 'AP1'], // Ecology & Environment Unit Test
    sci8t5: ['QP1', 'PA3', 'EV5'], // Mid-Year Comprehensive Exam
  };
  // The rubrics in order; the four the sample work uses come first.
  const DEMO_RUBRICS = [
    'rub_sci8_lab',
    'rub_sci8_research',
    'rub_sci8_report',
    'rub_sci8_expdesign',
    'rub_sci8_grouppres',
    'rub_sci8_datagraph',
    'rub_sci8_reflect',
    'rub_sci8_debate',
    'rub_sci8_model',
    'rub_sci8_fieldwork',
    'rub_sci8_techdesign',
    'rub_sci8_peerreview',
  ];
  const demoCodes = Object.values(DEMO_AREAS)
    .concat(Object.values(DEMO_WORK))
    .reduce((all, list) => all.concat(list), []);
  const demoUsesBank = !!demoBankMap && demoCodes.every(code => demoBankMap.sections.some(sec => sec.id === code));
  function demoTagIds(ids, rubricId, assessmentId) {
    if (!demoUsesBank) return ids;
    if (!rubricId && DEMO_WORK[assessmentId]) return DEMO_WORK[assessmentId].slice();
    const place = Math.max(0, DEMO_RUBRICS.indexOf(rubricId));
    return (ids || []).map(id => (DEMO_AREAS[id] ? DEMO_AREAS[id][place % DEMO_AREAS[id].length] : id));
  }

  /* ════════════════════════════════════════════════════════════
     SCIENCE 8 — SCI8
     ════════════════════════════════════════════════════════════ */
  // Ensure default course exists before seeding
  if (!COURSES.sci8 && Object.keys(COURSES).length === 0) {
    Object.assign(COURSES, structuredClone(DEFAULT_COURSES));
    saveCourses(COURSES);
  }
  // A class whose students were all withdrawn is not empty.
  if (COURSES.sci8 && getStudents('sci8').length === 0 && getWithdrawnStudents('sci8').length === 0) {
    _didSeed = true;
    saveStudents('sci8', current(SHARED_ROSTER));
    // The learning map comes from the curriculum bank, as the New Class
    // wizard builds it: Science 8's 27 competencies in six Ministry folders,
    // with the Ministry's wording and the bank's I Can statements and levels.
    // Only if the bank can't load does it fall back to the old built-in map.
    if (demoBankMap) {
      saveLearningMap('sci8', demoBankMap);
    } else if (LEARNING_MAP && LEARNING_MAP.sci8) {
      saveLearningMap('sci8', structuredClone(LEARNING_MAP.sci8));
    }
    saveCategories('sci8', structuredClone(SCI8_CATEGORIES));
    // Two reporting terms, so the term picker visibly changes the grades.
    saveCourseConfig(
      'sci8',
      Object.assign({}, getCourseConfig('sci8') || {}, {
        reportingTerms: current([
          { ordinal: 1, label: 'Term 1', starts_on: '2025-09-01', ends_on: '2025-11-30' },
          { ordinal: 2, label: 'Term 2', starts_on: '2025-12-01', ends_on: SEED_LAST_DAY },
        ]).map(function (term) {
          // Term 2 runs to the end of the school year, so the class isn't
          // over and a failing grade shows IE, not F.
          return term.ordinal === 2 ? Object.assign(term, { ends_on: _seedSchoolYearEnd() }) : term;
        }),
      }),
    );

    const sci8Assessments = [
      {
        id: 'sci8a1',
        title: 'Cell Microscope Lab',
        date: '2025-10-03',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'lab',
        notes: 'Prepared and examined onion and cheek cells under 400x magnification.',
        coreCompetencyIds: ['CRT', 'COM'],
        rubricId: 'rub_sci8_lab',
        created: new Date('2025-10-03').toISOString(),
      },
      {
        id: 'sci8a2',
        title: 'Immune System Quick Check',
        date: '2025-10-17',
        type: 'formative',
        tagIds: ['IP', 'SC'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        created: new Date('2025-10-17').toISOString(),
      },
      {
        id: 'sci8a3',
        title: 'Disease Research Poster',
        date: '2025-10-31',
        type: 'summative',
        tagIds: ['QAP', 'IP', 'CA', 'SC', 'EM'],
        evidenceType: 'project',
        notes: 'Research poster on a communicable disease — cause, transmission, immune response, prevention.',
        coreCompetencyIds: ['COM', 'CRT', 'PAR'],
        rubricId: 'rub_sci8_research',
        created: new Date('2025-10-31').toISOString(),
      },
      {
        id: 'sci8a4',
        title: 'KMT & States of Matter Lab',
        date: '2025-11-14',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'lab',
        notes: 'Heating/cooling curves and particle diagrams.',
        coreCompetencyIds: ['CRT', 'COM'],
        rubricId: 'rub_sci8_lab',
        created: new Date('2025-11-14').toISOString(),
      },
      {
        id: 'sci8a5',
        title: 'Plate Tectonics Presentation',
        date: '2025-12-05',
        type: 'summative',
        tagIds: ['QAP', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'observation',
        notes: 'Group presentations on tectonic features.',
        coreCompetencyIds: ['COM', 'COL', 'CRT'],
        rubricId: 'rub_sci8_research',
        created: new Date('2025-12-05').toISOString(),
      },
      {
        id: 'sci8a6',
        title: 'Data Analysis Project',
        date: '2025-12-19',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'project',
        notes: 'Students collected real data, created graphs, calculated central tendency, and drew conclusions.',
        coreCompetencyIds: ['CT', 'CRT', 'COM'],
        rubricId: 'rub_sci8_lab',
        created: new Date('2025-12-19').toISOString(),
      },
      {
        id: 'sci8a7',
        title: 'Atomic Theory & Elements Quiz',
        date: '2026-01-16',
        type: 'formative',
        tagIds: ['IP', 'EM'],
        evidenceType: 'quiz',
        notes: 'Quick check on periodic table reading and element vs compound identification.',
        coreCompetencyIds: ['CRT'],
        created: new Date('2026-01-16').toISOString(),
      },
      {
        id: 'sci8a8',
        title: 'Energy Transfer Investigation',
        date: '2026-02-06',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'lab',
        notes: 'Thermal energy transfer experiment using calorimetry.',
        coreCompetencyIds: ['CRT', 'CT'],
        rubricId: 'rub_sci8_lab',
        created: new Date('2026-02-06').toISOString(),
      },
      {
        id: 'sci8a9',
        title: 'Ecosystem Connections Essay',
        date: '2026-02-27',
        type: 'summative',
        tagIds: ['QAP', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'written',
        notes: 'Connecting cellular processes to ecosystem interactions.',
        coreCompetencyIds: ['COM', 'CRT'],
        rubricId: 'rub_sci8_research',
        created: new Date('2026-02-27').toISOString(),
      },
      {
        id: 'sci8a10',
        title: 'Mid-Year Lab Skills Check',
        date: '2026-03-14',
        type: 'formative',
        tagIds: ['PI', 'EM'],
        evidenceType: 'observation',
        notes: 'Observed lab technique during independent investigation.',
        coreCompetencyIds: ['PAR'],
        created: new Date('2026-03-14').toISOString(),
      },
      {
        id: 'sci8a11',
        title: 'Photosynthesis vs Respiration Comparison',
        date: '2025-09-19',
        type: 'summative',
        tagIds: ['QAP', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'project',
        notes: 'Compare and contrast photosynthesis and cellular respiration using diagrams and written explanation.',
        coreCompetencyIds: ['CRT', 'COM'],
        rubricId: 'rub_sci8_research',
        created: new Date('2025-09-19').toISOString(),
      },
      {
        id: 'sci8a12',
        title: 'Water Quality Field Study',
        date: '2025-10-10',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'lab',
        notes: 'Field sampling at Burnaby Lake — tested pH, turbidity, dissolved oxygen.',
        coreCompetencyIds: ['CRT', 'CT', 'COM'],
        rubricId: 'rub_sci8_lab',
        created: new Date('2025-10-10').toISOString(),
      },
      {
        id: 'sci8a13',
        title: 'Periodic Table Scavenger Hunt',
        date: '2025-11-07',
        type: 'formative',
        // Complete/Incomplete work carries no competency: a mark is 100% or
        // 0%, which would read as Extending or nothing on a competency.
        tagIds: [],
        evidenceType: 'quiz',
        notes: 'Interactive activity matching elements to everyday uses.',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'complete',
        maxPoints: COMPLETE_MAX_POINTS,
        created: new Date('2025-11-07').toISOString(),
      },
      {
        id: 'sci8a14',
        title: 'Circuit Design Challenge',
        date: '2025-11-28',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'EM', 'CA'],
        evidenceType: 'project',
        notes: 'Design and build a working circuit with switch, resistor, and LED.',
        coreCompetencyIds: ['CRT', 'CT'],
        rubricId: 'rub_sci8_expdesign',
        created: new Date('2025-11-28').toISOString(),
      },
      {
        id: 'sci8a15',
        title: 'Mineral Identification Lab',
        date: '2025-12-12',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'lab',
        notes: 'Used hardness, lustre, streak, and cleavage tests to identify 12 mineral samples.',
        coreCompetencyIds: ['CRT', 'COM'],
        rubricId: 'rub_sci8_lab',
        created: new Date('2025-12-12').toISOString(),
      },
      {
        id: 'sci8a16',
        title: 'Climate Change Infographic',
        date: '2026-01-10',
        type: 'summative',
        tagIds: ['QAP', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'project',
        notes: 'Research-based infographic on causes, effects, and mitigation of climate change.',
        coreCompetencyIds: ['COM', 'CRT', 'PAR'],
        rubricId: 'rub_sci8_research',
        created: new Date('2026-01-10').toISOString(),
      },
      {
        id: 'sci8a17',
        title: 'Forces & Motion Quick Check',
        date: '2026-01-31',
        type: 'formative',
        tagIds: ['PI', 'EM'],
        evidenceType: 'quiz',
        notes: "Short quiz on Newton's laws and force diagrams.",
        coreCompetencyIds: ['CRT'],
        created: new Date('2026-01-31').toISOString(),
      },
      {
        id: 'sci8a18',
        title: 'Biodiversity Field Journal',
        date: '2026-02-14',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'written',
        notes: 'Week-long field journal documenting species observations in school grounds.',
        coreCompetencyIds: ['COM', 'CRT'],
        rubricId: 'rub_sci8_report',
        created: new Date('2026-02-14').toISOString(),
      },
      {
        id: 'sci8a19',
        title: 'Chemical Reactions Lab',
        date: '2026-03-07',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
        evidenceType: 'lab',
        notes: 'Conducted five reaction types and classified products using observation and chemical equations.',
        coreCompetencyIds: ['CRT', 'CT'],
        rubricId: 'rub_sci8_lab',
        created: new Date('2026-03-07').toISOString(),
      },
      {
        id: 'sci8a20',
        title: 'Science Fair Proposal',
        date: '2026-03-21',
        type: 'summative',
        tagIds: ['QAP', 'PI', 'EM', 'CA'],
        evidenceType: 'written',
        notes: 'Written proposal for science fair including question, hypothesis, procedure, and materials list.',
        coreCompetencyIds: ['CRT', 'COM'],
        rubricId: 'rub_sci8_expdesign',
        created: new Date('2026-03-21').toISOString(),
      },
    ];
    // ── Science 8 Points-Based Quizzes (12) ──
    sci8Assessments.push(
      {
        id: 'sci8q1',
        title: 'Cell Structure Quiz',
        date: '2025-09-26',
        type: 'formative',
        tagIds: ['IP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2025-09-26').toISOString(),
      },
      {
        id: 'sci8q2',
        title: 'Periodic Table Quiz',
        date: '2025-10-08',
        type: 'formative',
        tagIds: ['IP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 15,
        created: new Date('2025-10-08').toISOString(),
      },
      {
        id: 'sci8q3',
        title: 'KMT Vocabulary Check',
        date: '2025-10-22',
        type: 'formative',
        tagIds: ['SC'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['COM'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2025-10-22').toISOString(),
      },
      {
        id: 'sci8q4',
        title: 'Lab Safety Contract',
        date: '2025-11-05',
        type: 'formative',
        tagIds: [],
        evidenceType: 'quiz',
        notes: 'Signed safety contract, returned with a family signature.',
        coreCompetencyIds: ['PAR'],
        scoreMode: 'complete',
        maxPoints: COMPLETE_MAX_POINTS,
        created: new Date('2025-11-05').toISOString(),
      },
      {
        id: 'sci8q5',
        title: 'Ecology Matching Quiz',
        date: '2025-11-19',
        type: 'formative',
        tagIds: ['IP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2025-11-19').toISOString(),
      },
      {
        id: 'sci8q6',
        title: 'Chemical Formulas Quiz',
        date: '2025-12-03',
        type: 'formative',
        tagIds: ['IP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 15,
        created: new Date('2025-12-03').toISOString(),
      },
      {
        id: 'sci8q7',
        title: 'Plate Tectonics Quiz',
        date: '2025-12-17',
        type: 'formative',
        tagIds: ['QAP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2025-12-17').toISOString(),
      },
      {
        id: 'sci8q8',
        title: 'Energy Forms Quiz',
        date: '2026-01-14',
        type: 'formative',
        tagIds: ['IP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2026-01-14').toISOString(),
      },
      {
        id: 'sci8q9',
        title: 'Microscope Skills Check',
        date: '2026-01-28',
        type: 'formative',
        tagIds: ['PI'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['PAR'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2026-01-28').toISOString(),
      },
      {
        id: 'sci8q10',
        title: 'Scientific Method Quiz',
        date: '2026-02-11',
        type: 'formative',
        tagIds: ['QAP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 15,
        created: new Date('2026-02-11').toISOString(),
      },
      {
        id: 'sci8q11',
        title: 'Body Systems Quiz',
        date: '2026-02-25',
        type: 'formative',
        tagIds: ['IP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2026-02-25').toISOString(),
      },
      {
        id: 'sci8q12',
        title: 'Data Reading Quiz',
        date: '2026-03-11',
        type: 'formative',
        tagIds: ['IP'],
        evidenceType: 'quiz',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 10,
        created: new Date('2026-03-11').toISOString(),
      },
    );
    // ── Science 8 Points-Based Unit Tests (5) ──
    sci8Assessments.push(
      {
        id: 'sci8t1',
        title: 'Cells & Body Systems Unit Test',
        date: '2025-10-15',
        type: 'summative',
        tagIds: ['IP', 'SC'],
        evidenceType: 'written',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 60,
        created: new Date('2025-10-15').toISOString(),
      },
      {
        id: 'sci8t2',
        title: 'Chemistry & Matter Unit Test',
        date: '2025-11-26',
        type: 'summative',
        tagIds: ['IP', 'EM'],
        evidenceType: 'written',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 50,
        created: new Date('2025-11-26').toISOString(),
      },
      {
        id: 'sci8t3',
        title: 'Earth Science Unit Test',
        date: '2025-12-10',
        type: 'summative',
        tagIds: ['QAP', 'IP'],
        evidenceType: 'written',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 50,
        created: new Date('2025-12-10').toISOString(),
      },
      {
        id: 'sci8t4',
        title: 'Ecology & Environment Unit Test',
        date: '2026-02-04',
        type: 'summative',
        tagIds: ['IP', 'CA'],
        evidenceType: 'written',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 60,
        created: new Date('2026-02-04').toISOString(),
      },
      {
        id: 'sci8t5',
        title: 'Mid-Year Comprehensive Exam',
        date: '2026-03-04',
        type: 'summative',
        tagIds: ['QAP', 'IP', 'EM'],
        evidenceType: 'written',
        notes: '',
        coreCompetencyIds: ['CRT'],
        scoreMode: 'points',
        maxPoints: 80,
        created: new Date('2026-03-04').toISOString(),
      },
    );
    // ── The piece with work waiting (ruling 115, "Add one piece") ──
    // Light Refraction Lab takes photos (seedDemoStudentWork, below). Only
    // a few students have sent work; most have no grade on it yet and two
    // are graded as drafts, so To Grade and To Return have something in
    // them. Aiden and Olivia work as a pair. It is listed last so that
    // every other piece, and every grade on one, is seeded as before.
    sci8Assessments.push({
      id: 'sci8a21',
      title: 'Light Refraction Lab',
      date: '2026-03-16',
      dueDate: '2026-03-18',
      type: 'summative',
      tagIds: ['QAP', 'PI', 'IP', 'EM', 'CA', 'SC'],
      evidenceType: 'lab',
      notes: 'Traced a light ray through a glass block and measured the angle going in and the angle in the glass.',
      coreCompetencyIds: ['CRT', 'COM'],
      rubricId: 'rub_sci8_lab',
      collaboration: 'pair',
      pairs: [['st16', 'st17']],
      created: new Date('2026-03-16').toISOString(),
    });
    sci8Assessments.forEach(a => {
      if (a.tagIds && a.tagIds.length) a.tagIds = demoTagIds(a.tagIds, a.rubricId, a.id);
    });
    // Units: the Assignments page groups work into coloured unit folders. A few
    // cross-unit pieces stay ungrouped so the page shows both. Grouping only;
    // no grade reads a unit. Colours come from the page's colour picker.
    const sci8Units = [
      {
        id: 'sci8-mod-cells',
        name: 'Cells & Body Systems',
        color: '#ec4899',
        ids: ['sci8a1', 'sci8a2', 'sci8a3', 'sci8q1', 'sci8q11', 'sci8q9', 'sci8t1'],
      },
      {
        id: 'sci8-mod-chem',
        name: 'Chemistry & Matter',
        color: '#8b5cf6',
        ids: ['sci8a4', 'sci8a7', 'sci8a13', 'sci8q2', 'sci8q3', 'sci8q6', 'sci8a19', 'sci8t2'],
      },
      { id: 'sci8-mod-earth', name: 'Earth Science', color: '#f59e0b', ids: ['sci8a5', 'sci8q7', 'sci8a15', 'sci8t3'] },
      {
        id: 'sci8-mod-ecology',
        name: 'Ecology & Environment',
        color: '#10b981',
        ids: ['sci8a9', 'sci8q5', 'sci8a12', 'sci8a18', 'sci8a16', 'sci8a11', 'sci8t4'],
      },
      {
        id: 'sci8-mod-energy',
        name: 'Energy, Forces & Light',
        color: '#06b6d4',
        ids: ['sci8a8', 'sci8q8', 'sci8a14', 'sci8a17', 'sci8a21'],
      },
    ];
    const sci8UnitOf = {};
    sci8Units.forEach(u => u.ids.forEach(id => (sci8UnitOf[id] = u.id)));
    sci8Assessments.forEach(a => {
      if (sci8UnitOf[a.id]) a.moduleId = sci8UnitOf[a.id];
    });
    saveModules(
      'sci8',
      sci8Units.map((u, i) => ({
        id: u.id,
        name: u.name,
        color: u.color,
        sortOrder: i,
        created: new Date('2025-09-01').toISOString(),
      })),
    );
    // Every unit folder starts open (Colin, Nov 11: "the demo units can be open").
    const sci8SeedAssessments = normalizeSci8Assessments(sci8Assessments);
    saveAssessments('sci8', current(sci8SeedAssessments));

    /* ── Science 8 Rubrics ── */
    const sci8Rubrics = [
      {
        id: 'rub_sci8_lab',
        name: 'Lab Investigation Rubric',
        // An Advanced Rubric: a checklist inside each level (the checks on each criterion below).
        style: 'advanced',
        overallComments: [
          'You planned a fair test and recorded what happened. Next, explain your result using the science words from class.',
          '[Name], your lab was complete and careful. Choose one change to test next.',
        ],
        criteria: [
          {
            id: 'crit_sci8_lab_inquiry',
            name: 'Scientific Inquiry',
            tagIds: ['QAP', 'PI'],
            comments: [
              {
                level: 2,
                text: 'You followed the steps. Next time, name the one variable you are changing before you start.',
              },
              { level: 3, text: 'Your question was testable and you kept the other variables the same.' },
              { level: 3, text: '[Name], your safety steps were complete and you followed them without reminders.' },
              { level: 4, text: 'You tested more than one variable and explained why your design was fair.' },
            ],
            levels: {
              4: 'Independently designs controlled experiments with multiple variables, demonstrating sophisticated understanding of scientific method.',
              3: 'Plans and conducts fair tests with identified variables and appropriate safety procedures.',
              2: 'Follows a provided experimental procedure with some support in identifying variables.',
              1: 'Participates in experiments with significant teacher guidance; struggles to identify variables independently.',
            },
            checks: [
              { id: 'crit_sci8_lab_inquiry_1a', level: 1, label: 'Follows the steps with help', displayOrder: 0 },
              { id: 'crit_sci8_lab_inquiry_2a', level: 2, label: 'Names the variable being tested', displayOrder: 0 },
              {
                id: 'crit_sci8_lab_inquiry_2b',
                level: 2,
                label: 'Follows the procedure on their own',
                displayOrder: 1,
              },
              { id: 'crit_sci8_lab_inquiry_3a', level: 3, label: 'Writes a testable question', displayOrder: 0 },
              { id: 'crit_sci8_lab_inquiry_3b', level: 3, label: 'Keeps other variables the same', displayOrder: 1 },
              { id: 'crit_sci8_lab_inquiry_3c', level: 3, label: 'Follows the safety steps', displayOrder: 2 },
              { id: 'crit_sci8_lab_inquiry_4a', level: 4, label: 'Tests more than one variable', displayOrder: 0 },
              { id: 'crit_sci8_lab_inquiry_4b', level: 4, label: 'Explains why the design is fair', displayOrder: 1 },
            ],
          },
          {
            id: 'crit_sci8_lab_data',
            name: 'Data & Analysis',
            tagIds: ['IP', 'EM'],
            comments: [
              { level: 2, text: 'Your table is clear. Describe the main pattern in a sentence.' },
              { level: 3, text: 'Your data has units and you described the main pattern. Name one source of error.' },
              { level: 4, text: 'You explained why one result surprised you and how you would reduce the error.' },
            ],
            levels: {
              4: 'Collects precise data, identifies subtle patterns, and provides insightful error analysis that extends beyond expected conclusions.',
              3: 'Collects accurate data, identifies major patterns, and provides reasonable error analysis.',
              2: 'Collects data with some inaccuracies; identifies obvious patterns but error analysis is incomplete.',
              1: 'Data collection is unreliable; struggles to identify patterns or sources of error without direct support.',
            },
            checks: [
              { id: 'crit_sci8_lab_data_1a', level: 1, label: 'Records some data', displayOrder: 0 },
              { id: 'crit_sci8_lab_data_2a', level: 2, label: 'Records data in a table', displayOrder: 0 },
              { id: 'crit_sci8_lab_data_2b', level: 2, label: 'Spots one pattern', displayOrder: 1 },
              { id: 'crit_sci8_lab_data_3a', level: 3, label: 'Records accurate data with units', displayOrder: 0 },
              { id: 'crit_sci8_lab_data_3b', level: 3, label: 'Describes the main pattern', displayOrder: 1 },
              { id: 'crit_sci8_lab_data_3c', level: 3, label: 'Names a source of error', displayOrder: 2 },
              { id: 'crit_sci8_lab_data_4a', level: 4, label: 'Explains a surprising result', displayOrder: 0 },
              { id: 'crit_sci8_lab_data_4b', level: 4, label: 'Suggests how to reduce error', displayOrder: 1 },
            ],
          },
          {
            id: 'crit_sci8_lab_comm',
            name: 'Communication',
            tagIds: ['CA', 'SC'],
            comments: [
              { level: 2, text: 'State your result in one full sentence, then use the science words from class.' },
              { level: 3, text: 'You stated your result clearly and used the science words correctly.' },
            ],
            levels: {
              4: 'Presents findings with clarity and precision, using sophisticated scientific vocabulary and making meaningful real-world connections.',
              3: 'Presents findings clearly using appropriate scientific vocabulary and connects results to relevant contexts.',
              2: 'Presents basic findings with limited scientific vocabulary; connections to real-world applications are surface-level.',
              1: 'Struggles to present findings coherently; scientific vocabulary is absent or misused.',
            },
            checks: [
              { id: 'crit_sci8_lab_comm_1a', level: 1, label: 'Shares a result', displayOrder: 0 },
              { id: 'crit_sci8_lab_comm_2a', level: 2, label: 'States the result in a sentence', displayOrder: 0 },
              { id: 'crit_sci8_lab_comm_2b', level: 2, label: 'Uses some science words', displayOrder: 1 },
              { id: 'crit_sci8_lab_comm_3a', level: 3, label: 'Explains the results clearly', displayOrder: 0 },
              { id: 'crit_sci8_lab_comm_3b', level: 3, label: 'Uses science vocabulary correctly', displayOrder: 1 },
              { id: 'crit_sci8_lab_comm_3c', level: 3, label: 'Connects to a real situation', displayOrder: 2 },
              { id: 'crit_sci8_lab_comm_4a', level: 4, label: 'Explains with precision', displayOrder: 0 },
              { id: 'crit_sci8_lab_comm_4b', level: 4, label: 'Makes a new real-world connection', displayOrder: 1 },
            ],
          },
        ],
      },
      {
        id: 'rub_sci8_research',
        name: 'Research Project Rubric',
        criteria: [
          {
            id: 'crit_sci8_res_quality',
            name: 'Research Quality',
            tagIds: ['QAP', 'IP'],
            levels: {
              4: 'Evaluates multiple credible sources critically, synthesizing information to build a nuanced understanding of the topic.',
              3: 'Uses several credible sources and demonstrates solid understanding of the research topic.',
              2: 'Uses a limited number of sources with minimal evaluation of credibility; understanding remains surface-level.',
              1: 'Relies on a single source or unreliable sources; research lacks depth and accuracy.',
            },
          },
          {
            id: 'crit_sci8_res_analysis',
            name: 'Critical Analysis',
            tagIds: ['EM', 'CA'],
            levels: {
              4: 'Draws insightful connections between evidence and broader implications, evaluating significance with originality.',
              3: 'Connects evidence to key implications and evaluates the significance of findings appropriately.',
              2: 'Makes basic connections between evidence and conclusions but does not explore broader implications.',
              1: 'Restates information without analysis; does not connect evidence to conclusions.',
            },
          },
          {
            id: 'crit_sci8_res_present',
            name: 'Presentation',
            tagIds: ['SC'],
            levels: {
              4: 'Communicates with exceptional clarity, precise scientific vocabulary, and compelling visual design that enhances understanding.',
              3: 'Communicates clearly with appropriate scientific vocabulary and effective visual elements.',
              2: 'Communication is understandable but lacks scientific vocabulary; visual design is basic or unclear.',
              1: 'Presentation is disorganized and difficult to follow; scientific vocabulary and visuals are largely absent.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_report',
        name: 'Scientific Report Rubric',
        // A Single-Point Rubric: only the Proficient wording shows.
        style: 'single_point',
        criteria: [
          {
            id: 'crit_sci8_report_hyp',
            name: 'Hypothesis & Method',
            tagIds: ['QAP', 'PI'],
            levels: {
              4: 'Crafts a precise, testable hypothesis and designs a method that anticipates confounding variables with clear scientific reasoning.',
              3: 'States a testable hypothesis and outlines a logical method with appropriate controls.',
              2: 'Hypothesis is present but vague; method is partially developed and missing key controls.',
              1: 'Hypothesis is untestable or absent; method lacks logical structure and needs significant teacher support.',
            },
          },
          {
            id: 'crit_sci8_report_results',
            name: 'Results & Discussion',
            tagIds: ['IP', 'EM'],
            levels: {
              4: 'Results are organized with precision and the discussion draws insightful connections to theory, acknowledging limitations thoughtfully.',
              3: 'Results are clearly presented and the discussion connects findings to the hypothesis with reasonable interpretation.',
              2: 'Results are present but disorganized; discussion restates findings without meaningful interpretation.',
              1: 'Results are incomplete or inaccurate; discussion is absent or does not relate to the original hypothesis.',
            },
          },
          {
            id: 'crit_sci8_report_writing',
            name: 'Scientific Writing',
            tagIds: ['SC'],
            levels: {
              4: 'Writing is polished and precise, using discipline-specific terminology naturally and maintaining a formal scientific tone throughout.',
              3: 'Writing is clear and organized with appropriate scientific vocabulary and a consistent formal tone.',
              2: 'Writing is understandable but informal in places; scientific vocabulary is used inconsistently.',
              1: 'Writing is disorganized and lacks scientific vocabulary; tone is conversational rather than formal.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_grouppres',
        name: 'Group Presentation Rubric',
        criteria: [
          {
            id: 'crit_sci8_grouppres_content',
            name: 'Content Knowledge',
            tagIds: ['IP', 'CA'],
            levels: {
              4: 'Demonstrates thorough, accurate content knowledge and extends ideas beyond the curriculum with creative real-world connections.',
              3: 'Demonstrates solid content knowledge and makes relevant connections to real-world contexts.',
              2: 'Content is mostly accurate but shallow; connections to broader contexts are limited or forced.',
              1: 'Content contains significant inaccuracies; understanding of key concepts is not evident.',
            },
          },
          {
            id: 'crit_sci8_grouppres_delivery',
            name: 'Delivery & Engagement',
            tagIds: ['SC'],
            levels: {
              4: 'Speaks with confidence and engages the audience through compelling visuals, pacing, and interaction that enhances understanding.',
              3: 'Speaks clearly, maintains audience attention, and uses visuals effectively to support key points.',
              2: 'Delivery is understandable but relies heavily on reading notes; visuals are present but do not enhance the message.',
              1: 'Delivery is difficult to follow; lacks eye contact and visuals are missing or distracting.',
            },
          },
          {
            id: 'crit_sci8_grouppres_collab',
            name: 'Collaboration',
            tagIds: ['QAP'],
            levels: {
              4: "All group members contribute meaningfully, building on each other's ideas and demonstrating a seamless, well-rehearsed presentation.",
              3: 'Group members share responsibilities fairly and support one another during the presentation.',
              2: 'Contributions are uneven across the group; some members dominate while others are passive.',
              1: 'Little evidence of group collaboration; presentation feels like disconnected individual parts.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_datagraph',
        name: 'Data Collection & Graphing Rubric',
        criteria: [
          {
            id: 'crit_sci8_datagraph_accuracy',
            name: 'Data Accuracy',
            tagIds: ['PI', 'IP'],
            levels: {
              4: 'Collects data with meticulous precision, records appropriate units and significant figures, and identifies anomalies independently.',
              3: 'Collects accurate data with correct units and reasonable precision; notes obvious anomalies.',
              2: 'Data is mostly complete but contains errors in recording or units; anomalies go unnoticed.',
              1: 'Data is incomplete or unreliable; units are missing and precision is not considered.',
            },
          },
          {
            id: 'crit_sci8_datagraph_graph',
            name: 'Graph Construction & Interpretation',
            tagIds: ['IP', 'SC'],
            levels: {
              4: 'Constructs publication-quality graphs with appropriate scales, labels, and trend lines, and interprets patterns with sophisticated reasoning.',
              3: 'Constructs clear, correctly labelled graphs with appropriate scales and interprets major trends accurately.',
              2: 'Graphs are present but have errors in scale, labelling, or type; interpretation of trends is superficial.',
              1: 'Graphs are missing key elements or are inappropriate for the data; unable to interpret trends without support.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_expdesign',
        name: 'Experimental Design Rubric',
        criteria: [
          {
            id: 'crit_sci8_expdesign_vars',
            name: 'Variable Identification',
            tagIds: ['QAP', 'PI'],
            levels: {
              4: 'Identifies all variables with precision, explains the rationale for controls, and anticipates potential confounds in the design.',
              3: 'Correctly identifies independent, dependent, and controlled variables with clear explanations.',
              2: 'Identifies some variables but confuses their roles or overlooks important controlled variables.',
              1: 'Cannot distinguish between variable types without direct teacher guidance.',
            },
          },
          {
            id: 'crit_sci8_expdesign_procedure',
            name: 'Procedure & Safety',
            tagIds: ['PI', 'EM'],
            levels: {
              4: 'Writes a detailed, replicable procedure that proactively addresses safety risks and includes thoughtful contingency steps.',
              3: 'Writes a clear, step-by-step procedure with appropriate safety precautions identified.',
              2: 'Procedure is present but lacks detail for replication; safety precautions are mentioned but incomplete.',
              1: 'Procedure is vague or missing steps; safety considerations are absent.',
            },
          },
          {
            id: 'crit_sci8_expdesign_predict',
            name: 'Prediction & Reasoning',
            tagIds: ['QAP', 'CA'],
            levels: {
              4: 'Makes well-reasoned predictions grounded in scientific theory and explains the reasoning with depth and originality.',
              3: 'Makes logical predictions supported by prior knowledge and provides clear scientific reasoning.',
              2: 'Makes a prediction but the reasoning behind it is weak or not clearly connected to science concepts.',
              1: 'Prediction is a guess without scientific reasoning; cannot explain why the outcome is expected.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_reflect',
        name: 'Science Reflection Rubric',
        criteria: [
          {
            id: 'crit_sci8_reflect_self',
            name: 'Self-Assessment',
            tagIds: ['EM', 'CA'],
            levels: {
              4: 'Provides honest, detailed self-assessment with specific evidence, demonstrating strong metacognitive awareness of personal learning.',
              3: 'Accurately self-assesses strengths and areas for growth with supporting examples from their work.',
              2: 'Self-assessment is present but generic; lacks specific evidence or meaningful insight into learning.',
              1: 'Self-assessment is superficial or inaccurate; does not identify meaningful strengths or areas for growth.',
            },
          },
          {
            id: 'crit_sci8_reflect_growth',
            name: 'Growth Identification',
            tagIds: ['SC'],
            levels: {
              4: 'Articulates a clear growth trajectory with specific goals and strategies, connecting learning to future scientific pursuits.',
              3: 'Identifies areas of growth and sets reasonable goals for continued improvement in science.',
              2: 'Mentions growth in general terms but goals are vague and lack actionable strategies.',
              1: 'Does not identify growth or set goals; reflection is a summary rather than a forward-looking analysis.',
            },
          },
        ],
      },
    ];
    // ── Extra rubrics in the bank (not yet assigned to assessments) ──
    sci8Rubrics.push(
      {
        id: 'rub_sci8_debate',
        name: 'Science Debate Rubric',
        criteria: [
          {
            id: 'crit_debate_claim',
            name: 'Claim & Evidence',
            tagIds: ['IP', 'EM'],
            levels: {
              4: 'Constructs a compelling, evidence-based argument that anticipates and refutes counterarguments with scientific precision.',
              3: 'Presents a clear claim supported by relevant evidence and addresses at least one counterargument.',
              2: 'States a claim with some evidence but does not address counterarguments or relies on opinion.',
              1: 'Claim is unclear or unsupported; argument relies on personal belief rather than evidence.',
            },
          },
          {
            id: 'crit_debate_delivery',
            name: 'Oral Delivery',
            tagIds: ['SC'],
            levels: {
              4: 'Speaks persuasively with poise, using scientific vocabulary naturally and engaging the audience throughout.',
              3: 'Speaks clearly with appropriate vocabulary and maintains audience attention.',
              2: 'Delivery is understandable but monotone or overly reliant on notes; vocabulary is limited.',
              1: 'Delivery is difficult to follow; reads directly from notes without engaging the audience.',
            },
          },
          {
            id: 'crit_debate_respond',
            name: 'Responding to Others',
            tagIds: ['QAP', 'CA'],
            levels: {
              4: "Listens actively, responds to opposing views with respect and precision, and builds on others' ideas to strengthen the debate.",
              3: 'Responds to opposing views respectfully and provides relevant counterpoints.',
              2: 'Acknowledges opposing views but responses are generic or miss the main point.',
              1: 'Does not engage with opposing views or responds dismissively.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_model',
        name: 'Scientific Model Rubric',
        criteria: [
          {
            id: 'crit_model_accuracy',
            name: 'Scientific Accuracy',
            tagIds: ['IP', 'EM'],
            levels: {
              4: 'Model is scientifically accurate, includes all key components, and represents relationships between concepts with sophistication.',
              3: 'Model is accurate and includes major components with clear labels and correct relationships.',
              2: 'Model includes some accurate components but has errors or missing relationships.',
              1: 'Model contains significant scientific inaccuracies or is missing most key components.',
            },
          },
          {
            id: 'crit_model_visual',
            name: 'Visual Communication',
            tagIds: ['SC', 'CA'],
            levels: {
              4: 'Model is visually compelling, uses colour, scale, and labels purposefully, and could stand alone as a teaching tool.',
              3: 'Model is neat, clearly labelled, and uses visual elements to support understanding.',
              2: 'Model is present but cluttered, poorly labelled, or lacks visual clarity.',
              1: 'Model is incomplete, messy, or so poorly organized that it hinders understanding.',
            },
          },
          {
            id: 'crit_model_explain',
            name: 'Explanation & Connection',
            tagIds: ['QAP'],
            levels: {
              4: 'Provides a detailed written or verbal explanation connecting the model to real-world phenomena and identifying its limitations.',
              3: 'Explains what the model represents and connects it to at least one real-world example.',
              2: 'Provides a basic explanation of the model but does not connect it to real-world contexts.',
              1: 'Cannot explain the model or its purpose without significant teacher prompting.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_fieldwork',
        name: 'Fieldwork & Observation Rubric',
        criteria: [
          {
            id: 'crit_field_observe',
            name: 'Observation Quality',
            tagIds: ['QAP', 'PI'],
            levels: {
              4: 'Makes detailed, systematic observations using multiple senses and tools; records quantitative and qualitative data with precision.',
              3: 'Makes careful observations and records both quantitative and qualitative data accurately.',
              2: 'Makes basic observations but data recording is inconsistent or lacks detail.',
              1: 'Observations are superficial or incomplete; data recording is missing or unreliable.',
            },
          },
          {
            id: 'crit_field_record',
            name: 'Field Notes & Sketches',
            tagIds: ['IP', 'SC'],
            levels: {
              4: 'Field notes are thorough, well-organized, and include detailed labelled sketches that capture key features with scientific accuracy.',
              3: 'Field notes are organized and include clear sketches with appropriate labels.',
              2: 'Field notes are present but disorganized; sketches are rough or missing labels.',
              1: 'Field notes are minimal or absent; no meaningful sketches or records of observations.',
            },
          },
          {
            id: 'crit_field_connect',
            name: 'Ecological Connections',
            tagIds: ['EM', 'CA'],
            levels: {
              4: 'Identifies complex ecological relationships, connects observations to broader environmental concepts, and proposes thoughtful questions for further study.',
              3: 'Identifies key ecological relationships and connects observations to classroom concepts.',
              2: 'Identifies some ecological relationships but connections to broader concepts are weak.',
              1: 'Cannot identify ecological relationships without direct teacher guidance.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_techdesign',
        name: 'Technology & Design Challenge Rubric',
        criteria: [
          {
            id: 'crit_tech_solution',
            name: 'Design & Solution',
            tagIds: ['CA', 'QAP'],
            levels: {
              4: 'Designs an innovative, functional solution that exceeds specifications, incorporating creative modifications based on testing.',
              3: 'Designs a functional solution that meets specifications and incorporates at least one modification from testing.',
              2: 'Designs a partially functional solution; limited testing and modifications were attempted.',
              1: 'Solution does not function or does not address the design challenge; no testing occurred.',
            },
          },
          {
            id: 'crit_tech_process',
            name: 'Engineering Process',
            tagIds: ['PI', 'EM'],
            levels: {
              4: 'Documents the full design cycle with detailed iterations, explains trade-offs in material/method choices, and evaluates the final product critically.',
              3: 'Documents the design-build-test cycle with clear explanations of choices and at least one iteration.',
              2: 'Some documentation of the process but key steps are missing; limited reflection on choices.',
              1: 'No documentation of the design process; cannot explain the reasoning behind choices.',
            },
          },
          {
            id: 'crit_tech_collab',
            name: 'Teamwork & Communication',
            tagIds: ['SC'],
            levels: {
              4: 'Leads collaborative design discussions, delegates tasks effectively, and presents the design rationale with clarity and confidence.',
              3: 'Contributes actively to team discussions, shares responsibilities, and communicates design choices clearly.',
              2: 'Participates in group work but contributions are uneven; communication of design choices is limited.',
              1: 'Minimal participation in teamwork; relies on others to make design decisions and present.',
            },
          },
        ],
      },
      {
        id: 'rub_sci8_peerreview',
        name: 'Peer Review Rubric',
        criteria: [
          {
            id: 'crit_peer_feedback',
            name: 'Quality of Feedback',
            tagIds: ['EM', 'SC'],
            levels: {
              4: 'Provides specific, constructive feedback that identifies both strengths and areas for improvement with actionable suggestions grounded in criteria.',
              3: 'Provides clear feedback identifying strengths and areas for improvement with specific examples.',
              2: 'Feedback is present but vague or focuses only on positives without suggesting improvements.',
              1: 'Feedback is absent, unhelpful, or limited to generic praise like "good job."',
            },
          },
          {
            id: 'crit_peer_engage',
            name: 'Engagement with Peer Work',
            tagIds: ['IP', 'CA'],
            levels: {
              4: 'Reads/reviews peer work thoroughly, asks clarifying questions, and demonstrates genuine interest in understanding their approach.',
              3: 'Reads/reviews peer work carefully and provides comments that show engagement with the content.',
              2: "Skims peer work and provides surface-level comments that don't demonstrate deep engagement.",
              1: 'Does not meaningfully engage with peer work; feedback suggests the work was not read carefully.',
            },
          },
        ],
      },
    );
    sci8Rubrics.forEach(r =>
      (r.criteria || []).forEach(c => {
        c.tagIds = demoTagIds(c.tagIds, r.id, null);
      }),
    );
    saveRubrics('sci8', current(sci8Rubrics));

    //  Distribution: Extending(st2,st9,st13), Proficient(st1,st3,st4,st5,st7,st8,st10,st11,st14,st17,st19,st20), Developing(st6,st12,st15,st16,st18), Emerging(st3 early only — shows growth)
    //  Every student has a score on every assessment.
    const sci8ScoreMap = {
      sci8a1: [3, 4, 2, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 2, 4, 3, 3, 2, 3],
      sci8a2: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 3, 4, 2, 3, 2, 3],
      sci8a3: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 2, 3, 3, 4, 3, 3],
      sci8a4: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 2, 3, 4, 3, 3, 2, 3],
      sci8a5: [3, 4, 3, 4, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 3, 3, 2, 3, 3, 3, 2, 3, 3, 3, 3, 4],
      sci8a6: [3, 4, 3, 3, 3, 2, 4, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 3, 4, 2, 3, 2, 3],
      sci8a7: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 3, 2, 3, 2, 4, 3, 3, 2, 3, 3, 4, 3, 3],
      sci8a8: [4, 4, 3, 3, 3, 2, 3, 4, 4, 3, 3, 2, 4, 3, 2, 3, 3, 2, 3, 3, 4, 3, 3, 3, 3, 2, 3],
      sci8a9: [3, 4, 3, 3, 4, 2, 3, 3, 4, 3, 3, 3, 4, 3, 2, 2, 4, 2, 3, 4, 3, 2, 4, 3, 3, 3, 3],
      sci8a10: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 3, 3, 2, 3, 3, 3],
      sci8a11: [3, 4, 2, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 2, 4, 3, 3, 2, 3],
      sci8a12: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 3, 4, 2, 3, 2, 3],
      // Complete/Incomplete: 1 is Complete, -1 is Incomplete.
      sci8a13: [1, 1, 1, 1, 1, -1, 1, 1, 1, 1, 1, -1, 1, 1, -1, 1, 1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      sci8a14: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 2, 3, 4, 3, 3, 2, 3],
      sci8a15: [3, 4, 3, 3, 3, 2, 4, 3, 4, 3, 3, 2, 4, 3, 2, 3, 3, 2, 3, 3, 3, 2, 3, 3, 3, 3, 4],
      sci8a16: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 3, 4, 2, 3, 2, 3],
      sci8a17: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 3, 2, 3, 2, 4, 3, 3, 2, 3, 3, 4, 3, 3],
      sci8a18: [4, 4, 3, 3, 3, 2, 3, 4, 4, 3, 3, 2, 4, 3, 2, 3, 3, 2, 3, 3, 4, 3, 3, 3, 3, 2, 3],
      sci8a19: [3, 4, 3, 3, 4, 2, 3, 3, 4, 3, 3, 3, 4, 3, 2, 2, 4, 2, 3, 4, 3, 2, 4, 3, 3, 3, 3],
      sci8a20: [3, 4, 3, 3, 3, 2, 3, 3, 4, 3, 3, 2, 4, 3, 2, 2, 3, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3],
      // ── Science 8 Quiz Scores (points-based) ──
      sci8q1: [8, 10, 6, 8, 9, 5, 7, 9, 10, 8, 7, 5, 10, 8, 6, 5, 7, 4, 8, 7, 8, 6, 10, 7, 9, 5, 8],
      sci8q2: [12, 15, 10, 13, 12, 7, 11, 13, 15, 12, 11, 8, 14, 12, 9, 8, 11, 6, 12, 11, 13, 9, 14, 10, 13, 8, 12],
      sci8q3: [7, 10, 6, 8, 8, 5, 7, 8, 10, 7, 7, 5, 9, 7, 6, 5, 8, 4, 7, 7, 8, 6, 9, 7, 8, 5, 7],
      sci8q4: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      sci8q5: [8, 10, 7, 8, 8, 5, 7, 8, 10, 8, 7, 5, 10, 7, 6, 5, 7, 4, 8, 8, 7, 6, 10, 7, 8, 5, 8],
      sci8q6: [12, 15, 9, 12, 12, 7, 11, 12, 15, 11, 10, 7, 14, 11, 8, 7, 12, 6, 11, 12, 12, 9, 14, 10, 12, 7, 11],
      sci8q7: [7, 10, 6, 8, 7, 4, 7, 8, 10, 8, 7, 5, 9, 7, 5, 5, 7, 4, 7, 7, 8, 6, 9, 6, 8, 5, 7],
      sci8q8: [8, 10, 7, 8, 8, 5, 8, 9, 10, 8, 7, 5, 10, 8, 6, 5, 8, 4, 8, 8, 8, 7, 10, 7, 8, 5, 8],
      sci8q9: [8, 10, 7, 9, 8, 5, 8, 9, 10, 8, 8, 6, 10, 8, 6, 5, 7, 4, 8, 8, 9, 7, 10, 7, 8, 6, 8],
      sci8q10: [12, 15, 10, 12, 13, 7, 11, 12, 15, 12, 11, 8, 14, 12, 9, 7, 12, 6, 13, 12, 12, 9, 14, 10, 13, 8, 12],
      sci8q11: [8, 10, 7, 8, 8, 5, 7, 8, 10, 8, 7, 5, 10, 8, 6, 5, 7, 4, 8, 8, 8, 6, 10, 7, 8, 5, 8],
      sci8q12: [8, 10, 7, 8, 8, 5, 7, 8, 10, 8, 7, 5, 10, 8, 6, 5, 7, 4, 8, 8, 8, 6, 10, 7, 8, 5, 8],
      // ── Science 8 Unit Test Scores (points-based) ──
      sci8t1: [
        48, 57, 36, 50, 49, 31, 42, 50, 58, 48, 44, 30, 56, 47, 33, 30, 44, 28, 48, 46, 50, 36, 56, 42, 50, 32, 46,
      ],
      sci8t2: [
        40, 48, 32, 42, 41, 26, 36, 42, 49, 40, 38, 26, 47, 40, 28, 26, 37, 24, 40, 39, 42, 32, 47, 35, 42, 27, 39,
      ],
      sci8t3: [
        41, 48, 33, 43, 41, 27, 37, 43, 49, 41, 38, 26, 47, 40, 28, 25, 38, 24, 41, 40, 43, 33, 47, 36, 42, 27, 40,
      ],
      sci8t4: [
        49, 57, 37, 50, 50, 31, 43, 51, 58, 49, 44, 30, 56, 48, 33, 31, 44, 28, 49, 47, 50, 37, 56, 43, 50, 32, 47,
      ],
      sci8t5: [
        65, 76, 53, 67, 67, 42, 57, 68, 77, 65, 59, 42, 75, 64, 44, 42, 58, 39, 65, 62, 66, 53, 75, 56, 67, 44, 62,
      ],
    };
    // A few cells with nothing in them, so Class Results and the
    // gradebook show Missing, Excused, Late and Unmarked work: on a lab
    // rubric, a quiz and a Complete/Incomplete check.
    const SCI8_STATUSES = {
      sci8a4: { 5: 'NS', 14: 'EXC', 3: 'LATE' },
      sci8q1: { 17: 'NS', 2: 'EXC', 6: 'LATE' },
      sci8q4: { 11: 'NS', 5: null },
    };
    const sci8Statuses = {};
    Object.keys(SCI8_STATUSES).forEach(aid => {
      Object.keys(SCI8_STATUSES[aid]).forEach(idx => {
        const status = SCI8_STATUSES[aid][idx];
        if (status !== 'LATE') sci8ScoreMap[aid][idx] = 0;
        if (status) sci8Statuses[STIDS[idx] + ':' + aid] = status;
      });
    });
    saveScores('sci8', current(buildScores(STIDS, sci8SeedAssessments, sci8ScoreMap, sci8Rubrics)));
    saveAssignmentStatuses('sci8', sci8Statuses);

    // Score-level notes (assignment-level comments). These edit the saved,
    // already-shifted scores, so they are saved as they are.
    const sci8ScoreNotes = getScores('sci8');
    // Cece (st1) on Disease Research Poster
    (sci8ScoreNotes['st1'] || [])
      .filter(e => e.assessmentId === 'sci8a3')
      .forEach(e => {
        e.note = 'Used three independent sources without prompting. Conclusion was thorough.';
      });
    // Noor (st2) on Energy Transfer Investigation
    (sci8ScoreNotes['st2'] || [])
      .filter(e => e.assessmentId === 'sci8a8')
      .forEach(e => {
        e.note = 'Extended the investigation by proposing a non-linear comparison. Exceptional experimental design.';
      });
    // Sam (st3) on Cell Microscope Lab — early struggle
    (sci8ScoreNotes['st3'] || [])
      .filter(e => e.assessmentId === 'sci8a1')
      .forEach(e => {
        e.note = 'Struggled with focusing the microscope initially but persisted and got clear images by end of class.';
      });
    // Ethan (st6) on KMT Lab
    (sci8ScoreNotes['st6'] || [])
      .filter(e => e.assessmentId === 'sci8a4')
      .forEach(e => {
        e.note = "Worked hard on this but the conclusion doesn't connect back to the hypothesis.";
      });
    // Priya (st9) on Plate Tectonics
    (sci8ScoreNotes['st9'] || [])
      .filter(e => e.assessmentId === 'sci8a5')
      .forEach(e => {
        e.note = 'Exceptional group dynamics — facilitated discussion so everyone contributed equally.';
      });
    // Amara (st13) on Ecosystem Essay
    (sci8ScoreNotes['st13'] || [])
      .filter(e => e.assessmentId === 'sci8a9')
      .forEach(e => {
        e.note = 'Made a sophisticated connection between cellular respiration and carbon cycling in ecosystems.';
      });
    // Tyler (st15) on Data Analysis
    (sci8ScoreNotes['st15'] || [])
      .filter(e => e.assessmentId === 'sci8a6')
      .forEach(e => {
        e.note =
          'Graph was accurate but analysis stayed surface-level. Needs to push into explaining WHY patterns exist.';
      });
    // Fatima (st8) on Biodiversity Field Journal
    (sci8ScoreNotes['st8'] || [])
      .filter(e => e.assessmentId === 'sci8a18')
      .forEach(e => {
        e.note = 'Identified 14 species with detailed sketches and habitat notes. Went well beyond expectations.';
      });
    // Jas (st7) on Circuit Design Challenge
    (sci8ScoreNotes['st7'] || [])
      .filter(e => e.assessmentId === 'sci8a14')
      .forEach(e => {
        e.note = 'Built a parallel circuit with dimmer switch — creative extension beyond the assignment requirements.';
      });
    // Marcus (st12) on Chemical Reactions Lab
    (sci8ScoreNotes['st12'] || [])
      .filter(e => e.assessmentId === 'sci8a19')
      .forEach(e => {
        e.note =
          'Identified reaction types correctly but struggled writing balanced equations. Improving with practice.';
      });
    // Liam (st4) on Water Quality Field Study
    (sci8ScoreNotes['st4'] || [])
      .filter(e => e.assessmentId === 'sci8a12')
      .forEach(e => {
        e.note =
          'Careful and methodical with the testing equipment. His pH readings were the most consistent in the class.';
      });
    // Liam (st4) on Science Fair Proposal
    (sci8ScoreNotes['st4'] || [])
      .filter(e => e.assessmentId === 'sci8a20')
      .forEach(e => {
        e.note =
          'Chose to investigate water filtration methods — strong connection to the field study we did at Burnaby Lake.';
      });
    // Mateo (st5) on Plate Tectonics Presentation
    (sci8ScoreNotes['st5'] || [])
      .filter(e => e.assessmentId === 'sci8a5')
      .forEach(e => {
        e.note = 'Spoke confidently and answered audience questions well. Visual slides were clean and well-organized.';
      });
    // Mateo (st5) on Climate Change Infographic
    (sci8ScoreNotes['st5'] || [])
      .filter(e => e.assessmentId === 'sci8a16')
      .forEach(e => {
        e.note = 'Infographic was visually strong but the data sources were not cited properly. We talked about this.';
      });
    // Ethan (st6) on Cell Microscope Lab
    (sci8ScoreNotes['st6'] || [])
      .filter(e => e.assessmentId === 'sci8a1')
      .forEach(e => {
        e.note =
          'Needed multiple reminders about lab safety procedures. Got there eventually but needs to be more independent.';
      });
    // Jasper (st7) on Mineral Identification Lab
    (sci8ScoreNotes['st7'] || [])
      .filter(e => e.assessmentId === 'sci8a15')
      .forEach(e => {
        e.note =
          'Identified 11 of 12 minerals correctly. Really enjoyed this lab — asked if we could do more hands-on identification work.';
      });
    // Fatima (st8) on Photosynthesis vs Respiration
    (sci8ScoreNotes['st8'] || [])
      .filter(e => e.assessmentId === 'sci8a11')
      .forEach(e => {
        e.note =
          'Diagram was beautifully detailed and scientifically accurate. Her comparison table was the best in the class.';
      });
    // Jordan (st10) on Data Analysis Project
    (sci8ScoreNotes['st10'] || [])
      .filter(e => e.assessmentId === 'sci8a6')
      .forEach(e => {
        e.note =
          'Collected good data but the graph had scale issues. Came to tutorial to redo it — final version was solid.';
      });
    // Jordan (st10) on Chemical Reactions Lab
    (sci8ScoreNotes['st10'] || [])
      .filter(e => e.assessmentId === 'sci8a19')
      .forEach(e => {
        e.note =
          'Strong lab technique this time. Balanced three of five equations independently — real progress since last term.';
      });
    // Ines (st11) on Ecosystem Connections Essay
    (sci8ScoreNotes['st11'] || [])
      .filter(e => e.assessmentId === 'sci8a9')
      .forEach(e => {
        e.note =
          'Writing was clear and well-structured. Could have gone deeper on the cellular respiration connection.';
      });
    // Ines (st11) on Disease Research Poster
    (sci8ScoreNotes['st11'] || [])
      .filter(e => e.assessmentId === 'sci8a3')
      .forEach(e => {
        e.note =
          'Chose malaria — her poster connected disease transmission to climate change. Impressed by the cross-topic thinking.';
      });
    // Sofia (st14) on Energy Transfer Investigation
    (sci8ScoreNotes['st14'] || [])
      .filter(e => e.assessmentId === 'sci8a8')
      .forEach(e => {
        e.note =
          'Her calorimetry data was precise and she identified a systematic error in the setup that others missed.';
      });
    // Aiden (st16) on Mid-Year Lab Skills Check
    (sci8ScoreNotes['st16'] || [])
      .filter(e => e.assessmentId === 'sci8a10')
      .forEach(e => {
        e.note =
          'Lab technique has improved a lot since September. Still rushes the cleanup but the actual investigation work is solid now.';
      });
    // Aiden (st16) on Biodiversity Field Journal
    (sci8ScoreNotes['st16'] || [])
      .filter(e => e.assessmentId === 'sci8a18')
      .forEach(e => {
        e.note =
          'Only recorded 4 species. Entries were brief. He was more engaged with the outdoor component than the writing.';
      });
    // Olivia (st17) on Climate Change Infographic
    (sci8ScoreNotes['st17'] || [])
      .filter(e => e.assessmentId === 'sci8a16')
      .forEach(e => {
        e.note =
          'Outstanding research depth. Used data from IPCC and local BC climate reports. Professional-quality design.';
      });
    // Raj (st18) on Circuit Design Challenge
    (sci8ScoreNotes['st18'] || [])
      .filter(e => e.assessmentId === 'sci8a14')
      .forEach(e => {
        e.note =
          "Circuit didn't work initially — he debugged it systematically and found a loose connection. Good problem-solving process.";
      });
    // Maya (st19) on Plate Tectonics Presentation
    (sci8ScoreNotes['st19'] || [])
      .filter(e => e.assessmentId === 'sci8a5')
      .forEach(e => {
        e.note =
          'Strong content knowledge but spoke very quietly during the presentation. We practised projecting voice afterward.';
      });
    // Maya (st19) on Science Fair Proposal
    (sci8ScoreNotes['st19'] || [])
      .filter(e => e.assessmentId === 'sci8a20')
      .forEach(e => {
        e.note =
          'Proposal on plant growth under different light wavelengths — well-designed experiment with clear controls.';
      });
    // Liv (st20) on Water Quality Field Study
    (sci8ScoreNotes['st20'] || [])
      .filter(e => e.assessmentId === 'sci8a12')
      .forEach(e => {
        e.note =
          'Took detailed field notes with habitat sketches. Her dissolved oxygen measurements were consistent and accurate.';
      });
    // Hannah (st21) on Cell Microscope Lab
    (sci8ScoreNotes['st21'] || [])
      .filter(e => e.assessmentId === 'sci8a1')
      .forEach(e => {
        e.note = 'Excellent technique from the start — helped two table partners with their microscope focusing.';
      });
    // Hannah (st21) on Mineral Identification Lab
    (sci8ScoreNotes['st21'] || [])
      .filter(e => e.assessmentId === 'sci8a15')
      .forEach(e => {
        e.note =
          'Got all 12 minerals correct. Explained to her partner how to distinguish feldspar from quartz using cleavage.';
      });
    // Darius (st22) on KMT & States of Matter Lab
    (sci8ScoreNotes['st22'] || [])
      .filter(e => e.assessmentId === 'sci8a4')
      .forEach(e => {
        e.note =
          'Heating curve was accurate. Asked a great question about why the temperature plateaus during phase changes.';
      });
    // Mei (st23) on Disease Research Poster
    (sci8ScoreNotes['st23'] || [])
      .filter(e => e.assessmentId === 'sci8a3')
      .forEach(e => {
        e.note =
          'Chose tuberculosis. Research was thorough but the poster layout was hard to follow. We talked about visual hierarchy.';
      });
    // Caleb (st24) on Data Analysis Project
    (sci8ScoreNotes['st24'] || [])
      .filter(e => e.assessmentId === 'sci8a6')
      .forEach(e => {
        e.note =
          'Collected solid data but the analysis section was just one paragraph. Needs to develop the "so what" part of his conclusions.';
      });
    // Anisa (st25) on Ecosystem Connections Essay
    (sci8ScoreNotes['st25'] || [])
      .filter(e => e.assessmentId === 'sci8a9')
      .forEach(e => {
        e.note =
          'Beautiful writing. Made a connection between food webs and First Peoples seasonal harvesting practices that was genuinely insightful.';
      });
    // Leo (st26) on Circuit Design Challenge
    (sci8ScoreNotes['st26'] || [])
      .filter(e => e.assessmentId === 'sci8a14')
      .forEach(e => {
        e.note =
          'Rushed through the design phase and his circuit failed. Rebuilt it with more care the next day — worked on the second attempt.';
      });
    // Tessa (st27) on Chemical Reactions Lab
    (sci8ScoreNotes['st27'] || [])
      .filter(e => e.assessmentId === 'sci8a19')
      .forEach(e => {
        e.note =
          'Balanced all five equations independently and made the connection between reaction type and energy change. Asking extension questions.';
      });
    // Tessa (st27) on Science Fair Proposal
    (sci8ScoreNotes['st27'] || [])
      .filter(e => e.assessmentId === 'sci8a20')
      .forEach(e => {
        e.note =
          'Proposing an investigation into microplastics in local waterways. Already started background research independently.';
      });
    // Noor (st2) on Biodiversity Field Journal
    (sci8ScoreNotes['st2'] || [])
      .filter(e => e.assessmentId === 'sci8a18')
      .forEach(e => {
        e.note =
          'Recorded 16 species with detailed ecological notes. Her field sketches of lichen were gallery-worthy.';
      });
    // Sam (st3) on Climate Change Infographic
    (sci8ScoreNotes['st3'] || [])
      .filter(e => e.assessmentId === 'sci8a16')
      .forEach(e => {
        e.note = 'Focused on local BC impacts — pine beetle and wildfire data. Good use of regional context.';
      });
    // Priya (st9) on Mineral Identification Lab
    (sci8ScoreNotes['st9'] || [])
      .filter(e => e.assessmentId === 'sci8a15')
      .forEach(e => {
        e.note =
          'Meticulous with the hardness tests. Correctly identified all 12 minerals and taught her table partner the streak test technique.';
      });
    // Amara (st13) on Science Fair Proposal
    (sci8ScoreNotes['st13'] || [])
      .filter(e => e.assessmentId === 'sci8a20')
      .forEach(e => {
        e.note =
          'Proposing a study on the effect of music on plant growth. Hypothesis is testable and her materials list is thorough.';
      });
    saveScores('sci8', sci8ScoreNotes);

    // Single-Point Rubric notes on the Biodiversity Field Journal: Areas for
    // Growth (critNote) and Going Beyond (critBeyond), on the criterion row.
    const sci8SpNotes = getScores('sci8');
    [
      ['st3', 'crit_sci8_report_results', 'critNote', 'Say what the tally shows before you explain why.'],
      [
        'st2',
        'crit_sci8_report_hyp',
        'critBeyond',
        'Added a second site as a comparison and explained why it was a fair test.',
      ],
      [
        'st6',
        'crit_sci8_report_writing',
        'critNote',
        'Write each observation as a full sentence with the date and the place.',
      ],
      [
        'st13',
        'crit_sci8_report_results',
        'critBeyond',
        'Graphed species counts by day and pointed out the dip after the rainstorm.',
      ],
    ].forEach(([sid, critId, field, text]) => {
      (sci8SpNotes[sid] || [])
        .filter(e => e.assessmentId === 'sci8a18' && e.tagId === critId)
        .forEach(e => {
          e[field] = text;
        });
    });
    saveScores('sci8', sci8SpNotes);

    // Advanced Rubric ticks on every lab: each criterion gets every box up to
    // the student's level. A + adds the first box of the next level; a −
    // leaves the last box of the level empty, so the suggestion sits one
    // level lower and the teacher's pick wins.
    const labRubric = sci8Rubrics.find(r => r.id === 'rub_sci8_lab');
    const labTicks = {};
    sci8SeedAssessments
      .filter(a => a.rubricId === 'rub_sci8_lab')
      .forEach(a => {
        STIDS.forEach((sid, idx) => {
          const level = sci8ScoreMap[a.id] ? sci8ScoreMap[a.id][idx] : 0;
          if (!level) return;
          const mod = seedScoreMod(sid, a, 'rubric', level);
          const ids = [];
          labRubric.criteria.forEach(crit => {
            const upTo = crit.checks.filter(c => c.level <= level);
            if (mod < 0) upTo.pop();
            upTo.forEach(c => ids.push(c.id));
            const next = crit.checks.find(c => c.level === level + 1);
            if (mod > 0 && next) ids.push(next.id);
          });
          labTicks[sid + ':' + a.id] = ids;
        });
      });
    saveRubricChecks('sci8', labTicks);

    // Quick observations
    saveQuickObs(
      'sci8',
      buildObs([
        {
          sid: 'st1',
          date: '2025-10-15',
          text: 'Cece asked clarifying questions during the lab demo that showed she was thinking ahead about data collection.',
          dims: ['curiosity', 'engagement', 'cc:CT'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st1',
          date: '2025-11-22',
          text: "Took initiative organizing her group's materials for the KMT lab without being asked.",
          dims: ['selfRegulation', 'collaboration', 'cc:COL', 'cc:PAR'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st1',
          date: '2026-01-14',
          text: "Cece's quiz corrections showed she genuinely understood where she went wrong \u2014 not just fixing answers.",
          dims: ['resilience', 'selfRegulation'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st1',
          date: '2026-02-20',
          text: 'Volunteered to share her energy transfer results with the class. Explained her reasoning clearly and fielded questions well.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'presentation',
        },
        {
          sid: 'st2',
          date: '2025-10-08',
          text: 'Showed excellent leadership during the group lab \u2014 delegated tasks effectively and kept the team on track.',
          dims: ['engagement', 'collaboration'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st2',
          date: '2025-11-20',
          text: 'Asked a thoughtful question about why cells need energy that led to a great class discussion.',
          dims: ['curiosity'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st2',
          date: '2026-02-12',
          text: 'Independently designed an alternative experimental setup when the first one failed. Impressive problem-solving.',
          dims: ['resilience', 'curiosity'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st2',
          date: '2026-03-10',
          text: 'Noor mentored two classmates through the lab skills check. Her explanations are patient and technically precise.',
          dims: ['collaboration', 'respect', 'cc:SAR'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st3',
          date: '2025-10-10',
          text: 'Struggled with the microscope technique but persisted through three attempts before asking for help. Growth mindset in action.',
          dims: ['resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st3',
          date: '2026-01-22',
          text: 'Sam is starting to participate more in group discussions \u2014 offered two ideas during the brainstorm today.',
          dims: ['engagement', 'collaboration', 'cc:COL'],
          sentiment: 'growth',
          context: 'small-group',
        },
        {
          sid: 'st3',
          date: '2025-11-14',
          text: 'Sam worked steadily through the KMT particle diagrams. Accuracy improving noticeably since the cell unit.',
          dims: ['resilience', 'engagement'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st3',
          date: '2026-02-28',
          text: 'Asked a thoughtful question connecting energy transfer to cooking \u2014 first time Sam has voluntarily spoken up in a whole-class setting.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'growth',
          context: 'whole-class',
        },
        {
          sid: 'st4',
          date: '2025-12-11',
          text: 'Explained the difference between elements and compounds to a peer using clear everyday analogies.',
          dims: ['collaboration', 'engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st4',
          date: '2025-10-20',
          text: "Liam's cell diagrams were detailed and accurately labelled. He takes pride in precision.",
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st4',
          date: '2026-01-22',
          text: 'Helped set up lab equipment for the class without being asked. Reliable and thoughtful.',
          dims: ['respect', 'selfRegulation'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st4',
          date: '2026-03-05',
          text: "Liam's lab technique has become consistently strong. He double-checks measurements and records units carefully.",
          dims: ['selfRegulation'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st5',
          date: '2025-10-28',
          text: 'Mateo took a creative risk with his poster layout \u2014 really effective visual communication of the immune response.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st5',
          date: '2025-12-19',
          text: "Mateo's data analysis project showed strong graphing skills. He chose the right graph type and explained his reasoning.",
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st5',
          date: '2026-02-06',
          text: "Worked productively with a partner he doesn't usually choose. Showed flexibility and maturity.",
          dims: ['collaboration', 'respect'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st5',
          date: '2026-03-17',
          text: "Mateo's mid-year lab skills check was solid \u2014 he moved carefully and recorded data with attention to units and precision.",
          dims: ['selfRegulation'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st6',
          date: '2025-11-18',
          text: 'Needed a few reminders to stay on task during independent work time.',
          dims: ['selfRegulation'],
          sentiment: 'concern',
          context: 'independent',
          // A concern still open, with two follow-ups.
          followUps: [
            {
              date: '2025-11-20',
              kind: 'called_home',
              text: 'Spoke with his mom. She will check his planner each night this week.',
            },
            {
              date: '2025-12-03',
              kind: 'still_happening',
              text: 'Better at the start of the week; still drifting on Friday afternoons.',
            },
          ],
        },
        {
          sid: 'st6',
          date: '2026-02-10',
          text: "Showed genuine excitement when the heating curve matched the prediction. Most engaged I've seen him this term.",
          dims: ['engagement', 'curiosity'],
          sentiment: 'growth',
          context: 'whole-class',
        },
        {
          sid: 'st6',
          date: '2025-10-31',
          text: 'Ethan rushed through the poster without checking rubric criteria. Quality suffered because of pacing.',
          dims: ['selfRegulation', 'cc:PAR'],
          sentiment: 'concern',
          context: 'independent',
        },
        {
          sid: 'st6',
          date: '2026-03-19',
          text: 'Ethan completed the mid-year lab skills check with focus and care \u2014 a real shift from earlier in the year.',
          dims: ['engagement', 'resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st7',
          date: '2025-10-22',
          text: 'Jas drew the most detailed and accurate cell diagram in the class. Real attention to scientific illustration.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st7',
          date: '2025-12-05',
          text: 'Contributed a creative visual to the plate tectonics group presentation that clearly communicated subduction zones.',
          dims: ['curiosity', 'collaboration', 'cc:COL'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st7',
          date: '2026-01-20',
          text: 'Jas quietly helps classmates with diagrams during work time. Natural peer supporter.',
          dims: ['collaboration', 'respect'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st7',
          date: '2026-03-01',
          text: 'His ecosystem essay included hand-drawn diagrams that were more effective than any digital version. Creative scientific communication.',
          dims: ['engagement', 'curiosity'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st8',
          date: '2025-12-08',
          text: 'Fatima independently looked up primary sources for her disease research poster. Self-directed learning at its best.',
          dims: ['curiosity', 'selfRegulation', 'cc:CT'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st8',
          date: '2025-10-10',
          text: 'Fatima was the first to get a clear microscope image and helped three classmates adjust their focus settings.',
          dims: ['collaboration', 'engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st8',
          date: '2026-01-16',
          text: 'Strong performance on the atomic theory quiz. Her periodic table reading skills are well above grade level.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st8',
          date: '2026-03-08',
          text: "Fatima asked a question about lab safety protocols that showed she'd been reading ahead in the textbook. Always prepared.",
          dims: ['curiosity', 'selfRegulation'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st9',
          date: '2025-12-05',
          text: 'Presented tectonic plate research with real confidence \u2014 first time speaking to the whole class.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'presentation',
        },
        {
          sid: 'st9',
          date: '2026-01-28',
          text: 'Connected plate tectonics to a news article she found about earthquakes in Japan. Brought in the article to share.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st9',
          date: '2026-03-10',
          text: 'Priya organized a peer study session before the lab skills check. She made sure struggling students felt comfortable asking questions.',
          dims: ['collaboration', 'respect', 'cc:COL', 'cc:SAR'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st10',
          date: '2025-10-20',
          text: 'Jordan worked steadily through the cell lab, producing clean, well-labelled diagrams. Quiet but consistent effort.',
          dims: ['engagement', 'selfRegulation'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st10',
          date: '2025-12-05',
          text: 'Took on the most technical part of the group presentation and delivered it clearly. Growing confidence.',
          dims: ['engagement', 'resilience'],
          sentiment: 'growth',
          context: 'presentation',
        },
        {
          sid: 'st10',
          date: '2026-01-22',
          text: 'Jordan asked for feedback on his quiz corrections before submitting. Shows initiative in seeking improvement.',
          dims: ['selfRegulation', 'resilience'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st10',
          date: '2026-02-20',
          text: 'Noticed an error in the class data set during the energy transfer lab and flagged it to the group. Good scientific thinking.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st10',
          date: '2026-03-17',
          text: "Jordan's lab technique has become noticeably more confident this term. He moves with purpose and records data efficiently.",
          dims: ['engagement'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st11',
          date: '2025-11-05',
          text: 'Ines collaborated well during the disease research, dividing tasks fairly and checking in with group members.',
          dims: ['collaboration'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st11',
          date: '2025-12-19',
          text: 'Her data analysis graphs were among the most accurate in the class. Strong attention to scale and labelling.',
          dims: ['engagement', 'selfRegulation'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st11',
          date: '2026-01-28',
          text: 'Ines asked a perceptive question about why certain elements are more reactive \u2014 showed she was connecting ideas across units.',
          dims: ['curiosity'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st11',
          date: '2026-02-27',
          text: 'Her ecosystem essay was well-structured with clear topic sentences. Solid scientific writing.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st11',
          date: '2026-03-19',
          text: 'Ines consistently follows safety procedures without reminders and helps peers remember theirs. Reliable lab partner.',
          dims: ['selfRegulation', 'respect', 'cc:PAR'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st12',
          date: '2025-11-25',
          text: 'Marcus struggled with the data analysis but kept trying \u2014 real improvement by end of class. Needs more practice with graph interpretation.',
          dims: ['resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st12',
          date: '2025-10-17',
          text: 'Marcus found the immune system quiz challenging but asked good questions afterward about what he got wrong.',
          dims: ['resilience', 'curiosity'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st12',
          date: '2026-01-16',
          text: "Still mixing up elements and compounds, but he's using the periodic table more confidently now.",
          dims: ['resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st12',
          date: '2026-02-20',
          text: "Marcus volunteered to present his group's energy transfer findings. His explanation was clear even if the data was rough.",
          dims: ['engagement', 'resilience'],
          sentiment: 'growth',
          context: 'presentation',
        },
        {
          sid: 'st12',
          date: '2026-03-10',
          text: "Partnered with Noor for the lab skills check and showed improved technique. He's responding well to peer support.",
          dims: ['collaboration', 'resilience'],
          sentiment: 'growth',
          context: 'small-group',
        },
        {
          sid: 'st13',
          date: '2025-10-14',
          text: 'Led group discussion on vaccine research with confidence and clarity. Other students were visibly engaged.',
          dims: ['engagement', 'collaboration', 'cc:COL'],
          sentiment: 'strength',
          context: 'discussion',
        },
        {
          sid: 'st13',
          date: '2026-02-27',
          text: "Made a sophisticated connection between cellular respiration and carbon cycling that I hadn't considered presenting. Shared it with the class.",
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st13',
          date: '2025-12-19',
          text: "Amara's data analysis project went beyond requirements \u2014 she calculated standard deviation and explained what it meant.",
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st14',
          date: '2025-10-17',
          text: 'Sofia did well on the immune system quiz and helped a classmate review her mistakes afterward.',
          dims: ['collaboration', 'engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st14',
          date: '2025-12-05',
          text: "Her plate tectonics presentation section was well-researched and clearly delivered. She's a confident speaker.",
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'presentation',
        },
        {
          sid: 'st14',
          date: '2026-01-20',
          text: "Sofia noticed a pattern in the periodic table that I hadn't highlighted yet \u2014 asked about it during class discussion.",
          dims: ['curiosity', 'cc:CT'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st14',
          date: '2026-02-15',
          text: 'Completed the energy transfer lab efficiently and helped clean up the lab station thoroughly. Always dependable.',
          dims: ['selfRegulation', 'respect'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st14',
          date: '2026-03-19',
          text: "Sofia's lab skills check was solid across all criteria. Consistent, reliable student.",
          dims: ['engagement', 'selfRegulation'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st15',
          date: '2026-01-20',
          text: 'Tyler is showing more willingness to revise work after feedback. Rewrote his conclusion without being asked.',
          dims: ['resilience', 'selfRegulation'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st15',
          date: '2025-11-14',
          text: "Tyler was off-task for much of the KMT lab. We had a conversation about what's getting in the way.",
          dims: ['selfRegulation'],
          sentiment: 'concern',
          context: 'independent',
        },
        {
          sid: 'st15',
          date: '2026-02-27',
          text: "Tyler's ecosystem essay showed he can write with depth when the topic interests him. His paragraph on food webs was strong.",
          dims: ['engagement', 'curiosity'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st16',
          date: '2026-02-18',
          text: "Aiden respectfully challenged a group member's data interpretation with evidence. Good scientific discourse.",
          dims: ['respect', 'curiosity'],
          sentiment: 'strength',
          context: 'discussion',
        },
        {
          sid: 'st16',
          date: '2025-11-14',
          text: 'Aiden needs support staying focused during longer lab activities. Works better with a structured checklist.',
          dims: ['selfRegulation'],
          sentiment: 'concern',
          context: 'independent',
        },
        {
          sid: 'st16',
          date: '2026-01-16',
          text: "Showed improvement on the atomic theory quiz compared to earlier assessments. He's putting in effort outside of class.",
          dims: ['resilience', 'engagement'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st16',
          date: '2026-03-05',
          text: "Aiden peer-reviewed a classmate's lab report and gave specific, constructive feedback. Surprising maturity.",
          dims: ['collaboration', 'respect', 'cc:SAR'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st17',
          date: '2025-11-05',
          text: 'Olivia asked an incredible "what if" question about plate boundaries and ocean formation that pushed the whole class\'s thinking.',
          dims: ['curiosity'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st17',
          date: '2025-12-19',
          text: "Olivia's data analysis project was thorough and well-organized. Her graphs communicated the story clearly.",
          dims: ['engagement', 'selfRegulation', 'cc:PAR'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st17',
          date: '2026-02-06',
          text: 'Made an insightful connection between energy transfer and climate change during the lab debrief.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st17',
          date: '2026-03-17',
          text: 'Olivia volunteered to demonstrate proper pipetting technique for the class. Clear and confident.',
          dims: ['engagement', 'collaboration', 'cc:COL'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st18',
          date: '2025-11-14',
          text: 'Raj completed the KMT lab but his particle diagrams lacked detail. Needs to slow down and label more carefully.',
          dims: ['selfRegulation'],
          sentiment: 'concern',
          context: 'independent',
        },
        {
          sid: 'st18',
          date: '2026-01-16',
          text: 'Raj struggled with the atomic theory quiz but came in at lunch to review his mistakes. That initiative matters.',
          dims: ['resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st18',
          date: '2026-02-06',
          text: 'Raj worked more carefully during the energy transfer lab today. He checked measurements twice before recording. Progress.',
          dims: ['selfRegulation', 'resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st18',
          date: '2026-03-05',
          text: 'Asked for a checklist to help him stay on track during independent work. Good self-awareness about what he needs.',
          dims: ['selfRegulation'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st18',
          date: '2025-12-19',
          text: 'Raj contributed useful ideas to his group during the data analysis project, especially around choosing graph types.',
          dims: ['collaboration', 'engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st19',
          date: '2026-03-05',
          text: 'Maya offered to tutor during lunch \u2014 genuinely wants her peers to succeed. Spent 30 minutes helping two classmates with lab reports.',
          dims: ['collaboration', 'respect'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st19',
          date: '2025-10-31',
          text: "Maya's disease research poster was visually clear and scientifically accurate. Strong all-around work.",
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st19',
          date: '2025-12-19',
          text: 'Maya asked thoughtful questions during the data analysis debrief that showed she was thinking critically about her results.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st19',
          date: '2026-02-06',
          text: 'Maya worked patiently with a partner who needed extra support during the energy transfer lab. Natural teacher.',
          dims: ['collaboration', 'respect', 'cc:COL'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st20',
          date: '2025-12-15',
          text: 'Liv revised her lab conclusion after feedback without being asked. Shows strong self-regulation.',
          dims: ['resilience', 'selfRegulation'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st20',
          date: '2025-10-17',
          text: 'Liv aced the immune system quiz and stayed behind to explain the difference between innate and adaptive immunity to a classmate.',
          dims: ['collaboration', 'engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st20',
          date: '2026-01-22',
          text: "Liv's atomic theory quiz corrections were detailed and showed real understanding of where she went wrong.",
          dims: ['selfRegulation', 'resilience'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st20',
          date: '2026-03-05',
          text: 'Completed the ecosystem essay early and used the extra time to add a diagram that strengthened her argument. Self-directed.',
          dims: ['selfRegulation', 'engagement', 'cc:PAR'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st21',
          date: '2025-10-15',
          text: 'Hannah asked thoughtful questions during the microscope lab. She wanted to understand WHY the cells looked different, not just identify them.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st21',
          date: '2025-12-05',
          text: "Hannah's plate tectonics presentation was well-organized and delivered with growing confidence.",
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'presentation',
        },
        {
          sid: 'st21',
          date: '2026-01-20',
          text: 'Worked quietly but productively through the atomic theory material. Completed all practice problems accurately.',
          dims: ['selfRegulation', 'engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st21',
          date: '2026-02-20',
          text: 'Hannah volunteered to explain the energy transfer concept to her lab group using a whiteboard diagram. Clear communication.',
          dims: ['collaboration', 'engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st21',
          date: '2026-03-10',
          text: "Hannah's ecosystem essay showed strong analytical thinking \u2014 she connected multiple concepts across units.",
          dims: ['curiosity'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st22',
          date: '2025-10-17',
          text: "Darius found the immune system quiz difficult but stayed focused and attempted every question. Doesn't give up easily.",
          dims: ['resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st22',
          date: '2025-12-05',
          text: 'Darius was quiet during the group presentation but his research notes were the most detailed in the group.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st22',
          date: '2026-01-16',
          text: "Still finding the chemistry content challenging but he's coming to tutorials and asking targeted questions. Real effort.",
          dims: ['resilience', 'selfRegulation'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st22',
          date: '2026-02-20',
          text: 'Darius made a connection between energy transfer and cooking that showed practical understanding of the concept.',
          dims: ['curiosity', 'cc:CT'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st22',
          date: '2026-03-19',
          text: "Darius's lab technique has improved significantly \u2014 he measures carefully now and records data in an organized table.",
          dims: ['selfRegulation', 'resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st23',
          date: '2025-10-03',
          assessmentId: 'sci8a1',
          assessmentTitle: 'Cell Microscope Lab',
          text: "Mei's microscope work was exceptional \u2014 she found and sketched cell structures that other students missed entirely.",
          dims: ['engagement', 'curiosity'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st23',
          date: '2025-11-14',
          text: "Mei's KMT particle diagrams were the most scientifically accurate in the class. Real precision.",
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st23',
          date: '2026-01-16',
          text: 'Scored highest in the class on the atomic theory quiz. She studies independently and it shows.',
          dims: ['selfRegulation', 'engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st23',
          date: '2026-02-27',
          text: "Mei's ecosystem essay connected Indigenous land management practices to ecological concepts. Thoughtful and well-researched.",
          dims: ['curiosity', 'respect'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st23',
          date: '2026-03-19',
          assessmentId: 'sci8a10',
          assessmentTitle: 'Mid-Year Lab Skills Check',
          text: 'Mei helped calibrate the equipment during the lab skills check and explained the process to two classmates. Natural leader in the lab.',
          dims: ['collaboration', 'engagement', 'cc:COL'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st2',
          date: '2025-11-14',
          assessmentId: 'sci8a4',
          assessmentTitle: 'KMT & States of Matter Lab',
          text: 'Noor explained why the ice stayed at 0 °C while it melted, using the particle model. Strong link from the data to the theory.',
          dims: ['curiosity'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st6',
          date: '2025-09-26',
          assessmentId: 'sci8q1',
          assessmentTitle: 'Cell Structure Quiz',
          text: 'Mixed up the cell wall and the cell membrane on the diagram questions. We went over the labelled diagram together.',
          dims: ['selfRegulation'],
          sentiment: 'concern',
          context: 'independent',
        },
        {
          sid: 'st12',
          date: '2025-09-29',
          assessmentId: 'sci8q1',
          assessmentTitle: 'Cell Structure Quiz',
          text: 'Used the review sheet before the quiz and labelled every organelle correctly. A real step up from the pre-test.',
          dims: ['selfRegulation', 'resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st24',
          date: '2025-10-31',
          text: "Caleb's disease research poster was solid but he relied too heavily on one source. We discussed broadening his research.",
          dims: ['selfRegulation'],
          sentiment: 'concern',
          context: 'independent',
        },
        {
          sid: 'st24',
          date: '2025-12-19',
          text: "Caleb's data analysis graphs were accurate but his written analysis was thin. He can interpret data verbally better than in writing.",
          dims: ['engagement'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st24',
          date: '2026-01-22',
          text: "Caleb asked a great question about why noble gases don't react. Led to a productive class discussion.",
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st24',
          date: '2026-02-15',
          text: 'Worked well with his energy transfer lab partner \u2014 took turns recording data and both contributed to the conclusion.',
          dims: ['collaboration'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st24',
          date: '2026-03-19',
          text: "Caleb's lab skills have steadily improved. He's more careful with measurements and his technique is becoming reliable.",
          dims: ['resilience', 'selfRegulation', 'cc:PAR'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st25',
          date: '2025-10-14',
          text: 'Anisa brought in a news article about antibiotic resistance that connected perfectly to our immune system unit. Great initiative.',
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st25',
          date: '2025-12-05',
          text: "Anisa's plate tectonics presentation was the most polished in her group. She rehearsed and it showed.",
          dims: ['engagement', 'selfRegulation'],
          sentiment: 'strength',
          context: 'presentation',
        },
        {
          sid: 'st25',
          date: '2026-01-28',
          text: 'Anisa helped organize a peer study group for the atomic theory quiz. Other students appreciated her leadership.',
          dims: ['collaboration', 'respect', 'cc:SAR'],
          sentiment: 'strength',
          context: 'small-group',
        },
        {
          sid: 'st25',
          date: '2026-02-27',
          text: 'Her ecosystem essay was one of the strongest in the class \u2014 clear thesis, strong evidence, thoughtful conclusion.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st25',
          date: '2026-03-19',
          text: "Anisa's lab technique is consistently precise. She models good practice for the students around her.",
          dims: ['selfRegulation', 'engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st26',
          date: '2025-10-17',
          text: 'Leo found the immune system quiz challenging. He tends to rush through questions without reading them carefully.',
          dims: ['selfRegulation'],
          sentiment: 'concern',
          context: 'independent',
        },
        {
          sid: 'st26',
          date: '2025-12-05',
          text: 'Leo contributed well to the plate tectonics group presentation when given a specific, concrete task.',
          dims: ['collaboration', 'engagement', 'cc:COL'],
          sentiment: 'growth',
          context: 'small-group',
        },
        {
          sid: 'st26',
          date: '2026-01-22',
          text: 'Leo is starting to ask for help earlier instead of struggling silently. He came to tutorial and made real progress.',
          dims: ['resilience', 'selfRegulation'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st26',
          date: '2026-02-20',
          text: "Leo's energy transfer lab data was more accurate than previous labs. He's slowing down and being more careful.",
          dims: ['selfRegulation', 'resilience'],
          sentiment: 'growth',
          context: 'independent',
        },
        {
          sid: 'st26',
          date: '2026-03-10',
          text: 'Leo helped clean up the lab without being asked and made sure all equipment was stored correctly. Showing more responsibility.',
          dims: ['respect', 'selfRegulation', 'cc:PAR'],
          sentiment: 'growth',
          context: 'whole-class',
        },
        {
          sid: 'st27',
          date: '2025-10-31',
          text: "Tessa's disease research poster was thorough and well-designed. She went beyond the rubric requirements.",
          dims: ['engagement', 'curiosity'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st27',
          date: '2025-12-19',
          text: "Tessa's data analysis project included a creative comparison of two different data sets. She saw a pattern no one else noticed.",
          dims: ['curiosity', 'engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st27',
          date: '2026-01-28',
          text: 'Tessa asked a question during the atomic theory lesson that showed she was already thinking about chemical bonding. Ahead of the curve.',
          dims: ['curiosity'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        {
          sid: 'st27',
          date: '2026-02-27',
          text: 'Her ecosystem essay was beautifully written with strong scientific vocabulary. Tessa communicates science effectively.',
          dims: ['engagement'],
          sentiment: 'strength',
          context: 'independent',
        },
        {
          sid: 'st27',
          date: '2026-03-19',
          text: "Tessa volunteered to demonstrate lab safety procedures for the class. She's becoming a real leader in the lab.",
          dims: ['engagement', 'collaboration'],
          sentiment: 'strength',
          context: 'whole-class',
        },
        // Notes: neutral records, neither a strength nor a concern.
        {
          sid: 'st2',
          date: '2026-03-04',
          text: 'Noor was away for the density lab; she will make it up at lunch on Thursday.',
          sentiment: 'note',
          context: null,
        },
        {
          sid: 'st3',
          date: '2026-03-12',
          text: 'Sam moved to the front table this week, which suits them better for the board demos.',
          sentiment: 'note',
          context: 'whole-class',
        },
        {
          sid: 'st6',
          date: '2026-03-17',
          text: 'Checked in with Ethan\u2019s family about the field trip form; it comes back Monday.',
          sentiment: 'note',
          context: null,
        },
        {
          sid: 'st1',
          date: '2026-03-20',
          text: 'Cece is borrowing the class microscope over spring break for her science fair project.',
          dims: ['curiosity'],
          sentiment: 'note',
          context: 'independent',
        },
      ]),
    );

    // Term ratings
    const sci8TR = {};
    sci8TR['st1'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 3, curiosity: 3, respect: 4 },
        narrative:
          'Cece is a consistent, dependable student who takes care with her lab work and asks clarifying questions. She would benefit from taking more risks in class discussions and sharing her ideas more freely.',
        // Observations this report quotes; the Observations page marks them.
        mentionObs: ['qo_seed_st1_0', 'qo_seed_st1_1'],
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Cece has grown noticeably more confident this term. She volunteers to present, helps organize group work, and her written analysis has become more detailed and evidence-based.',
        mentionObs: ['qo_seed_st1_3'],
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st2'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Noor brings exceptional curiosity and scientific thinking to every investigation. She consistently extends experiments beyond requirements, asks questions that deepen class understanding, and models outstanding lab technique.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Noor continues to set the standard. This term she has taken on more of a mentoring role, guiding classmates through labs with patience and precision. Her scientific writing has become remarkably polished.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st3'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 2, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 4 },
        narrative:
          'Sam is building confidence slowly but surely. They struggled early with lab technique but showed real persistence. Sam works best in smaller group settings and is beginning to share ideas more openly.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 4, curiosity: 3, respect: 4 },
        narrative:
          'Sam has made meaningful progress this term. They participate more in group discussions, ask questions in class, and their written work has improved in both depth and accuracy. The growth is real.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st4'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 3, respect: 4 },
        narrative:
          'Liam is a reliable, detail-oriented student who produces consistently solid work. He explains concepts clearly to peers and takes pride in precision. He could push himself further by exploring questions beyond the curriculum.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Liam continues to be a steady, thoughtful contributor. His lab technique is now among the best in the class, and he has started asking deeper questions about the science behind procedures. A pleasure to teach.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st5'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 4, respect: 3 },
        narrative:
          'Mateo brings creative energy to science. His poster work showed real visual communication skills, and he takes risks with unconventional approaches. He would benefit from more careful data recording in labs.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Mateo has become more methodical in his lab work this term while maintaining his creative strengths. He works well with a wider range of partners and his data recording has improved significantly.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st6'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 3, selfRegulation: 2, resilience: 3, curiosity: 3, respect: 3 },
        narrative:
          'Ethan shows growing resilience in science, particularly during labs where he can engage hands-on. He persists through difficulty and is learning to ask for help earlier. His curiosity in class discussions is genuine \u2014 he benefits from channeling that energy into his written analysis.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 3 },
        narrative:
          'Ethan showed real improvement in Term 2, especially in the energy transfer unit where his excitement was visible. His lab skills check was his strongest assessment yet. He is learning to stay focused during independent work, though this remains an area for growth.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st7'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Jas has a gift for scientific illustration and visual communication. His diagrams are consistently the most detailed and accurate in the class. He quietly supports classmates and produces high-quality independent work.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Jas continues to excel in visual and hands-on science. This term he has stepped up as a peer helper, sharing his illustration skills with classmates. His ecosystem essay included original diagrams that were genuinely impressive.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st8'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Fatima is a self-directed learner who consistently goes beyond what is asked. She researches independently, prepares for labs thoroughly, and supports her peers generously. Her scientific curiosity is genuine and contagious.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Fatima has taken her self-directed learning to the next level this term. She reads ahead, asks questions that push the class, and her lab preparation is exemplary. She has also become a more confident collaborator.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st9'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          "Priya combines strong observation skills with genuine care for her classmates' learning. Her presentations have become a class highlight, and she regularly connects science to current events. A real leader in the lab.",
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Priya has grown into a true scientific leader this term. She organized peer study sessions, connected energy concepts to real-world news, and her lab skills are now among the strongest in the class. A model student.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st10'] = {
      'term-1': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 4 },
        narrative:
          'Jordan works quietly and consistently. He produces accurate work and follows instructions carefully. He is beginning to show more initiative, like volunteering for the group presentation, but could push himself to share his thinking more often.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Jordan has shown real growth this term. He caught a data error during the energy transfer lab, asked for feedback proactively on his quiz corrections, and his confidence in lab settings has improved noticeably. Keep pushing, Jordan.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st11'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 3, respect: 4 },
        narrative:
          'Ines is a collaborative, organized student who contributes reliably to group work and produces accurate independent work. Her data analysis skills are strong. She could develop further by asking more questions and exploring her own scientific curiosity.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Ines has started asking more probing questions this term and her curiosity is showing in her written work. She remains a reliable lab partner and her safety awareness is exemplary. Her ecosystem essay was well-structured and analytically strong.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st12'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 3, selfRegulation: 2, resilience: 3, curiosity: 2, respect: 3 },
        narrative:
          'Marcus finds some of the content challenging but shows real persistence. He keeps trying even when frustrated and has started asking for help earlier. His resilience is a genuine strength. He needs continued support with graph interpretation and data analysis.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 4, curiosity: 3, respect: 3 },
        narrative:
          'Marcus has shown encouraging growth. He volunteered to present, improved his technique with peer support, and his quiz corrections show he is learning from his mistakes. His resilience is becoming a real asset.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st13'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Amara is a standout scientific thinker. She makes connections across units that surprise me, leads group work with warmth and clarity, and consistently produces evidence-based conclusions. She sets the standard for the class.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Amara continues to be exceptional. Her ecosystem essay connected cellular respiration to carbon cycling in a way I will use as an exemplar. She leads without dominating and supports without doing the work for others. Truly outstanding.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st14'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 3, curiosity: 3, respect: 4 },
        narrative:
          'Sofia is a confident, capable student who produces consistently strong work. Her presentation skills are excellent and she notices patterns that others miss. She could push further by exploring connections between science and other disciplines.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Sofia has broadened her engagement this term, asking questions about the periodic table that showed independent thinking and helping clean up lab stations regularly. Her lab skills check was solid across all criteria. Dependable and growing.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st15'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 2, selfRegulation: 2, resilience: 3, curiosity: 2, respect: 3 },
        narrative:
          'Tyler has the ability to do well in science but often needs prompting to engage fully. When he focuses, his work shows real understanding. His revision of the data analysis project after feedback was encouraging \u2014 more of that self-direction will make a big difference.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 2, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 3 },
        narrative:
          'Tyler has shown improvement this term, particularly when topics interest him. His ecosystem essay paragraph on food webs was genuinely strong. He is starting to revise work after feedback without being asked, which is a positive shift.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st16'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 3, selfRegulation: 2, resilience: 2, curiosity: 3, respect: 3 },
        narrative:
          'Aiden can be engaged and curious when topics catch his interest, but he struggles to maintain focus during longer independent tasks. He benefits from structured checklists and clear expectations. His curiosity in discussion is genuine.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 4 },
        narrative:
          "Aiden has shown notable growth in self-regulation. He peer-reviewed a classmate's work thoughtfully, challenged data interpretations with evidence, and his quiz scores have improved. He is learning to channel his energy productively.",
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st17'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          "Olivia asks questions that push the whole class's thinking. Her curiosity is exceptional and she makes connections that show deep engagement with the material. Her data analysis project was thorough and well-organized.",
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Olivia continues to drive class discussions with insightful questions. This term she has also stepped into more collaborative roles, volunteering to demonstrate techniques and connecting energy concepts to climate change. A scientific thinker.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st18'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 3, selfRegulation: 2, resilience: 3, curiosity: 2, respect: 3 },
        narrative:
          'Raj finds some science content challenging and tends to rush through work without attention to detail. He contributes to group work and has useful ideas, but his individual output needs more care and precision. He would benefit from slowing down and using checklists.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 3 },
        narrative:
          'Raj has shown real improvement in self-regulation this term. He came to tutorial voluntarily, asked for a checklist to stay on track, and his lab data accuracy has improved. He is learning to slow down and take care with his work. Encouraging progress.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st19'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Maya is a generous, thoughtful student who consistently supports her peers. Her disease research poster was strong and her collaborative spirit makes every group she joins more productive. She is a quiet leader.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          "Maya's generosity and patience with classmates is remarkable. She tutors at lunch, helps struggling students during labs, and her own work remains consistently strong. She asks critical questions during debriefs that show she thinks deeply about science.",
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st20'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 3, respect: 4 },
        narrative:
          'Liv is a strong, self-directed student who revises her work proactively and produces consistently accurate results. She helps peers without being asked and her self-regulation is excellent. She could push herself further by exploring her own scientific questions.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Liv has maintained her high standards and added more depth to her written analysis this term. Her ecosystem essay was completed early with extra diagrams, and her quiz corrections show genuine metacognitive skill. A consistently excellent student.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st21'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Hannah is a thoughtful student who asks genuine questions and works carefully through lab activities. She is quiet but engaged, and her work shows real understanding of the content.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Hannah has become more willing to share her ideas this term. She volunteered to explain concepts to her lab group and her written analysis connects ideas across units. Growing into a confident science student.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st22'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 3, selfRegulation: 2, resilience: 3, curiosity: 2, respect: 3 },
        narrative:
          'Darius finds the written and theoretical aspects of science challenging. He works hard when engaged, especially in labs, and his resilience during difficult tasks is genuine. He benefits from structured support and visual models.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 4, curiosity: 3, respect: 3 },
        narrative:
          'Darius has shown real improvement in Term 2. He attends tutorials, asks targeted questions, and his lab technique has become more precise. He made a practical connection between energy transfer and cooking that showed genuine understanding.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st23'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Mei is one of the strongest science students in the class. Her lab work is exceptionally precise, her understanding of content is deep, and she studies independently. She could develop further by sharing her expertise more actively with peers.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Mei has begun sharing her skills more openly, helping calibrate equipment and explaining processes to classmates. Her ecosystem essay incorporated Indigenous perspectives on land management \u2014 thoughtful and well-researched. An exceptional student who is becoming a stronger collaborator.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st24'] = {
      'term-1': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 3 },
        narrative:
          'Caleb produces solid work but tends to rely on a single source and rushes through written analysis. He can interpret data well verbally but struggles to translate that into written form. He asks good questions when curious.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 4, respect: 3 },
        narrative:
          'Caleb has steadily improved his lab technique and is asking more questions in class. His question about noble gases sparked a productive discussion. His written analysis still needs more depth, but his data collection accuracy has improved.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st25'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Anisa is a proactive, well-organized student who brings relevant current events to class and helps organize peer study groups. Her presentations are polished and she takes pride in doing quality work.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 4, curiosity: 4, respect: 4 },
        narrative:
          'Anisa continues to be a leader in the class. Her ecosystem essay was among the strongest submitted, and her lab technique is consistently precise. She organized a peer study group before the atomic theory quiz that other students found genuinely helpful.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st26'] = {
      'term-1': {
        dims: { engagement: 2, collaboration: 3, selfRegulation: 2, resilience: 2, curiosity: 2, respect: 3 },
        narrative:
          'Leo tends to rush through tasks and finds sustained focus challenging. He works better with concrete, structured tasks and clear expectations. He contributes to group work when given a specific role but needs support staying on track independently.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 3, collaboration: 3, selfRegulation: 3, resilience: 3, curiosity: 3, respect: 3 },
        narrative:
          'Leo has shown growth this term in self-regulation. He asked for help earlier, came to tutorial, and his lab data accuracy has improved. He also started cleaning up lab stations without being asked \u2014 a small but meaningful shift in responsibility.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    sci8TR['st27'] = {
      'term-1': {
        dims: { engagement: 4, collaboration: 3, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Tessa is a strong, curious student who goes beyond the rubric requirements. Her disease research poster was thorough and her data analysis project included creative comparisons. She communicates science effectively in writing.',
        created: new Date('2025-12-20').toISOString(),
        modified: new Date('2025-12-20').toISOString(),
      },
      'term-2': {
        dims: { engagement: 4, collaboration: 4, selfRegulation: 4, resilience: 3, curiosity: 4, respect: 4 },
        narrative:
          'Tessa has stepped into a leadership role this term, volunteering to demonstrate safety procedures and asking questions that show she is thinking ahead of the curriculum. Her written work is consistently strong and her scientific vocabulary is impressive.',
        created: new Date('2026-03-20').toISOString(),
        modified: new Date('2026-03-20').toISOString(),
      },
    };
    // The demo teacher typed these comments, so they are recorded as theirs
    // (draft_meta.teacher_text) and Generate keeps them.
    Object.keys(sci8TR).forEach(sid => {
      Object.keys(sci8TR[sid]).forEach(term => {
        const r = sci8TR[sid][term];
        if (r.narrative && !r.draftMeta) r.draftMeta = { v: 1, sentences: [], teacher_text: [r.narrative] };
      });
    });
    saveTermRatings('sci8', current(sci8TR));
  }

  // The demo teacher's sentence starters are the six suggested ones. A demo
  // saved before starters existed gets them once (one saved when they were
  // Science 8's own folds that list in instead); a demo teacher who deletes
  // them all keeps an empty list.
  if (
    COURSES.sci8 &&
    typeof saveObservationTemplates === 'function' &&
    typeof OBS_STARTER_SUGGESTIONS !== 'undefined' &&
    ClassCopies.get('obs-templates', 'teacher') === null &&
    ClassCopies.get('obs-templates', 'sci8') === null
  ) {
    saveObservationTemplates(
      null,
      OBS_STARTER_SUGGESTIONS.map(function (t, i) {
        return Object.assign({}, structuredClone(t), { id: 'ot-sci8-' + (i + 1) });
      }),
    );
  }

  // ── Student questionnaires (Demo Mode) ──
  // About Me from September and the November Reflection with its Goal
  // Check-In, turned on in Science 8, with answers from Cece (all three),
  // Noor (About Me) and Sam (About Me and part of the reflection). Stored as
  // shared/questionnaires.js and shared/student-voice.js keep them in Demo
  // Mode, so the Questionnaires tab and the Learner Profile agree. Seeded
  // once per device, separately from the class, so a demo seeded before
  // these existed gets them too.
  (function seedStudentVoice() {
    if (!COURSES.sci8 || typeof QUESTIONNAIRE_TEMPLATES === 'undefined') return;
    if (localStorage.getItem('gb-questionnaires-sci8') != null) return;
    var tpl = function (id) {
      return QUESTIONNAIRE_TEMPLATES.find(function (t) {
        return t.id === id;
      });
    };
    var made = function (id, tid, extra) {
      var t = tpl(tid);
      return Object.assign(
        {
          id: id,
          course_id: 'sci8',
          kind: t.kind,
          title: t.title,
          template_id: t.id,
          theme: t.theme || null,
          report_period: null,
          parent_id: null,
          is_on: true,
          myed_comment: t.myed_comment || null,
          created_at: current('2025-09-08T16:00:00Z'),
          updated_at: current('2025-09-08T16:00:00Z'),
          questions: t.questions.map(function (q, i) {
            return Object.assign(
              {
                id: id + '-' + (i + 1),
                display_order: i + 1,
                options: {},
                core_ids: [],
                repeated_key: null,
                teacher_only: false,
                prompt_translations: {},
              },
              JSON.parse(JSON.stringify(q)),
            );
          }),
        },
        extra,
      );
    };
    var about = made('q-demo-about', 'about-me', { opens_on: current('2025-09-10'), closes_on: current('2025-09-19') });
    var refl = made('q-demo-nov', 'core-8-1', {
      report_period: 1,
      opens_on: current('2025-11-03'),
      closes_on: current('2025-11-14'),
    });
    var goal = made('q-demo-goal', 'goal-checkin', {
      report_period: 1,
      parent_id: refl.id,
      opens_on: refl.opens_on,
      closes_on: refl.closes_on,
    });
    // Answers by question number: text, a list (json) or {num, text, json}.
    var SAMPLES = [
      [
        about,
        'st1',
        '2025-09-16T18:20:00Z',
        {
          1: 'SEE-see',
          2: ['English', 'Igbo'],
          3: ['With a partner'],
          4: "Soccer, drawing, and helping at my aunt's bakery on weekends.",
          5: 'I ask a lot of questions and I like figuring out why things happen in labs.',
          6: 'Finishing my lab write-ups on time. I start them and then forget about them.',
          7: 'Hand in labs on time by finishing my data table in class.\n\nHow:\n- start the table before I leave class\n- check the due dates every Friday',
          8: "My grandma is staying with us so it's loud at home some nights.",
        },
      ],
      [
        about,
        'st2',
        '2025-09-15T17:05:00Z',
        {
          1: 'NOOR',
          2: ['English', 'Arabic'],
          3: ['Alone'],
          4: 'Reading and drawing comics with my sister.',
          5: "I'm careful and I check my work twice.",
          6: 'Talking in front of the whole class.',
          7: "Ask a question when I'm stuck instead of waiting.",
        },
      ],
      [
        about,
        'st3',
        '2025-09-17T19:40:00Z',
        {
          1: 'SAM',
          2: ['English'],
          3: ['In a group'],
          4: 'Basketball and video games.',
          5: 'Building things with my hands.',
          6: 'everything lol',
          7: 'Get better at the tests by studying before the night before.',
        },
      ],
      [
        refl,
        'st1',
        '2025-11-07T17:30:00Z',
        {
          1: {
            json: ['Curious', 'Soccer', 'Finish on time', 'Baking'],
            text: 'Curious · Soccer · Finish on time · Baking',
          },
          2: "Being curious helps me in labs because I want to know why things happen. Soccer taught me to keep going when I'm tired.",
          3: {
            json: {
              levels: { PAR: 2, PPI: 3 },
              why: {
                PAR: 'I set goals but I forget to check on them.',
                PPI: 'My family and my culture matter a lot to me.',
              },
            },
            text: 'I set goals but I forget to check on them. · My family and my culture matter a lot to me.',
          },
        },
      ],
      [
        goal,
        'st1',
        '2025-11-07T17:30:00Z',
        {
          1: { num: 2, text: 'Working On It' },
          2: 'Ask for the lab sheet a day early so I can set up the table at home.',
          3: 'PAR',
          4: 'Check my goals every Friday instead of forgetting them.',
        },
      ],
      [
        refl,
        'st3',
        '2025-11-10T18:10:00Z',
        {
          1: { json: ['Funny', 'Basketball', '', 'Family'], text: 'Funny · Basketball · Family' },
          3: { json: { levels: { PAR: 1 } } },
        },
      ],
    ];
    var responses = {};
    SAMPLES.forEach(function (row, n) {
      var q = row[0];
      var answers = {};
      Object.keys(row[3]).forEach(function (k) {
        var v = row[3][k];
        var qid = q.id + '-' + k;
        if (typeof v === 'string') answers[qid] = { num: null, text: v, json: null };
        else if (Array.isArray(v)) answers[qid] = { num: null, text: v.join(', '), json: v };
        else answers[qid] = { num: v.num == null ? null : v.num, text: v.text || null, json: v.json || null };
      });
      responses[q.id] = responses[q.id] || {};
      responses[q.id][row[1]] = [
        { id: 'r-demo-' + (n + 1), submitted_at: current(row[2]), via: 'link', answers: answers },
      ];
    });
    [about, refl, goal].forEach(function (q) {
      q.answered = Object.keys(responses[q.id] || {});
    });
    localStorage.setItem('gb-questionnaires-sci8', JSON.stringify([about, refl, goal]));
    localStorage.setItem('gb-responses-sci8', JSON.stringify(responses));
  })();

  // ── A reflection the teacher built (Demo Mode) ──
  // "Unit 2 Exit Reflection" (docs/plans/reflect-plan.md): kind 'custom',
  // on, no closing date, its questions shaped as the plan's data contract
  // says, answered by 19 of the 27 students. Added once per device, after
  // the questionnaires above, so a demo seeded before it existed gets it
  // too and a demo teacher who deletes it doesn't get it back.
  (function seedUnit2Reflection() {
    var MARK = 'gb-demo-unit2-reflection';
    // After the questionnaires above, never in place of them.
    if (!COURSES.sci8 || localStorage.getItem(MARK) != null) return;
    if (localStorage.getItem('gb-questionnaires-sci8') == null) return;
    var list;
    var responses;
    try {
      list = JSON.parse(localStorage.getItem('gb-questionnaires-sci8') || '[]');
      responses = JSON.parse(localStorage.getItem('gb-responses-sci8') || '{}');
    } catch (e) {
      return;
    }
    if (!Array.isArray(list)) list = [];
    if (!responses || typeof responses !== 'object') responses = {};
    var QID = 'q-demo-unit2';
    if (
      list.some(function (q) {
        return q.id === QID;
      })
    ) {
      localStorage.setItem(MARK, '1');
      return;
    }
    var STATEMENTS = [
      'I asked questions when I was stuck',
      'I checked my work before handing it in',
      'I helped someone in my group',
    ];
    var COLUMNS = ['Never', 'Sometimes', 'Usually', 'Always'];
    var questions = [
      { prompt: 'What is one thing you understand better after this unit?', kind: 'text', options: { required: true } },
      {
        prompt: 'How confident are you balancing chemical equations?',
        kind: 'rating',
        options: { required: true, levels: 5, low: 'Not Yet', high: 'Could Teach It' },
      },
      {
        prompt: 'Which helped you learn the most?',
        kind: 'choice',
        options: {
          required: true,
          choices: ['Labs', 'Notes', 'Practice Questions', 'Group Work'],
          multiple: false,
          other: true,
        },
      },
      {
        prompt: 'How often did you do each of these?',
        kind: 'likert',
        options: { statements: STATEMENTS, choices: COLUMNS },
      },
      {
        prompt: 'Put these in order, from most to least helpful.',
        kind: 'ranking',
        options: { choices: ['Labs', 'Notes', 'Practice Questions'] },
      },
    ].map(function (x, i) {
      return Object.assign(
        {
          id: QID + '-' + (i + 1),
          display_order: i + 1,
          core_ids: [],
          repeated_key: null,
          teacher_only: false,
          prompt_translations: {},
        },
        x,
      );
    });
    var unit2 = {
      id: QID,
      course_id: 'sci8',
      kind: 'custom',
      title: 'Unit 2 Exit Reflection',
      template_id: null,
      theme: 'A few questions about how the unit went. About 5 minutes.',
      report_period: null,
      parent_id: null,
      opens_on: null,
      closes_on: null,
      is_on: true,
      myed_comment: null,
      created_at: current('2026-03-09T16:00:00Z'),
      updated_at: current('2026-03-09T16:00:00Z'),
      questions: questions,
    };
    // One row a student: [id, when, what they understand better, rating,
    // what helped most, the three statements' columns (N S U A), ranking
    // (L Labs, N Notes, P Practice Questions)]. Eight students haven't
    // answered: Noor, Liam, Mateo, Ethan, Jas, Fatima, Priya and Darius.
    var COL = { N: 'Never', S: 'Sometimes', U: 'Usually', A: 'Always' };
    var RANK = { L: 'Labs', N: 'Notes', P: 'Practice Questions' };
    var ROWS = [
      [
        'st1',
        '2026-03-13T18:42:00Z',
        'Why the numbers in front change but the small numbers never do.',
        4,
        'Labs',
        'SUU',
        'LPN',
      ],
      [
        'st3',
        '2026-03-10T19:05:00Z',
        'how to count atoms on both sides. i used to just guess',
        2,
        'Group Work',
        'NSN',
        'LNP',
      ],
      [
        'st10',
        '2026-03-11T17:20:00Z',
        "That atoms don't disappear in a reaction, they just get rearranged.",
        5,
        'Labs',
        'UAS',
        'LPN',
      ],
      [
        'st11',
        '2026-03-12T20:10:00Z',
        'How to count atoms on both sides before I start changing anything.',
        4,
        'Practice Questions',
        'SUS',
        'PLN',
      ],
      [
        'st12',
        '2026-03-10T18:31:00Z',
        'Balancing equations. At first it made no sense but the lab with the baking soda helped.',
        3,
        'Labs',
        'SSA',
        'LPN',
      ],
      [
        'st13',
        '2026-03-13T16:55:00Z',
        'That mass stays the same before and after a reaction. We weighed the bag and it was the same!',
        4,
        'Labs',
        'UUS',
        'LPN',
      ],
      [
        'st14',
        '2026-03-11T21:02:00Z',
        'The difference between a physical change and a chemical change.',
        3,
        'Practice Questions',
        'AUU',
        'PLN',
      ],
      [
        'st15',
        '2026-03-12T15:48:00Z',
        'honestly not much, the equations still confuse me',
        1,
        'Group Work',
        'NNN',
        'LNP',
      ],
      [
        'st16',
        '2026-03-10T20:15:00Z',
        'Signs of a chemical reaction like bubbles, colour change and heat.',
        3,
        'Labs',
        'SUS',
        'LPN',
      ],
      [
        'st17',
        '2026-03-11T16:40:00Z',
        'What the subscripts mean. The 2 in H2O means there are two hydrogen atoms.',
        4,
        'Practice Questions',
        'UAA',
        'PNL',
      ],
      [
        'st18',
        '2026-03-12T18:25:00Z',
        'How to write a word equation and then turn it into symbols.',
        5,
        'Labs',
        'SSU',
        'LPN',
      ],
      [
        'st19',
        '2026-03-13T17:30:00Z',
        "Why we can't change the little numbers, because that makes it a different substance.",
        4,
        'Labs',
        'SUS',
        'LPN',
      ],
      [
        'st20',
        '2026-03-11T19:12:00Z',
        'Using a table to keep track of the atoms on each side. It makes it way easier.',
        3,
        'Practice Questions',
        'UUS',
        'PLN',
      ],
      [
        'st21',
        '2026-03-10T17:58:00Z',
        'Reactants go on the left and products go on the right.',
        2,
        'Group Work',
        'NSN',
        'NLP',
      ],
      [
        'st23',
        '2026-03-12T16:20:00Z',
        'Conservation of mass. Atoms just move around, nothing gets made or lost.',
        4,
        'Labs',
        'UAU',
        'LPN',
      ],
      [
        'st24',
        '2026-03-11T15:35:00Z',
        'I get coefficients now. You multiply the whole molecule, not just one atom.',
        3,
        'Notes',
        'SUS',
        'NPL',
      ],
      [
        'st25',
        '2026-03-13T19:48:00Z',
        'How to check my answer by counting every atom again at the end.',
        4,
        'Practice Questions',
        'AAA',
        'PLN',
      ],
      ['st26', '2026-03-10T21:20:00Z', 'That a reaction is when new substances get made.', 2, 'Labs', 'SSN', 'LPN'],
      [
        'st27',
        '2026-03-12T17:05:00Z',
        'How to balance equations step by step instead of changing random numbers.',
        3,
        'the video about moles',
        'UUU',
        'PLN',
      ],
    ];
    var mine = {};
    ROWS.forEach(function (row, n) {
      var grid = {};
      STATEMENTS.forEach(function (st, i) {
        grid[st] = COL[row[5].charAt(i)];
      });
      var order = row[6].split('').map(function (k) {
        return RANK[k];
      });
      var answers = {};
      answers[QID + '-1'] = { num: null, text: row[2], json: null };
      answers[QID + '-2'] = { num: row[3], text: null, json: null };
      answers[QID + '-3'] = { num: null, text: row[4], json: [row[4]] };
      answers[QID + '-4'] = {
        num: null,
        text: STATEMENTS.map(function (st) {
          return st + ': ' + grid[st];
        }).join(' · '),
        json: grid,
      };
      answers[QID + '-5'] = {
        num: null,
        text: order
          .map(function (c, i) {
            return i + 1 + '. ' + c;
          })
          .join(' · '),
        json: order,
      };
      mine[row[0]] = [{ id: 'r-demo-unit2-' + (n + 1), submitted_at: current(row[1]), via: 'link', answers: answers }];
    });
    responses[QID] = mine;
    unit2.answered = Object.keys(mine);
    list.push(unit2);
    localStorage.setItem('gb-questionnaires-sci8', JSON.stringify(list));
    localStorage.setItem('gb-responses-sci8', JSON.stringify(responses));
    localStorage.setItem(MARK, '1');
  })();

  // ── Core Competency self-assessments this term (Demo Mode) ──
  // The steps Science 8 gave on their Term 2 reflection sheets, as the demo
  // teacher entered them: most of the class on Communicating, Collaborating
  // and Critical & Reflective Thinking, fewer on the rest, so the
  // dashboard's Self-Assessment view shows full rows and amber ones (under
  // two thirds). Seeded once per device, like the questionnaires, so a demo
  // seeded before these existed gets them too. Term 2 is always the current
  // term in the demo (it runs from December to the end of the school year).
  (function seedCoreSelf() {
    if (!COURSES.sci8 || typeof saveCoreSelfAssessment !== 'function') return;
    if (ClassCopies.get('core-self', 'sci8') != null) return;
    // How many of the 27 have given a step on each, in CORE_COMPETENCIES order.
    var HOW_MANY = { COM: 21, COL: 19, CT: 13, CRT: 22, PPI: 16, PAR: 18, SAR: 11 };
    // Mostly Growing and Confident, a few Beginning and Leading.
    var STEPS = [2, 3, 3, 2, 3, 4, 1, 3, 2, 4, 3, 2, 3];
    CORE_COMPETENCIES.forEach(function (cc, i) {
      var who = STIDS.map(function (sid, n) {
        return { sid: sid, n: n, order: (n * 7 + i * 11) % STIDS.length };
      })
        .sort(function (a, b) {
          return a.order - b.order;
        })
        .slice(0, HOW_MANY[cc.id] || 0);
      who.forEach(function (w) {
        saveCoreSelfAssessment('sci8', w.sid, 'T2', cc.id, { level: STEPS[(w.n * 5 + i * 3) % STEPS.length] });
      });
    });
  })();

  // Sample student work, for a class seeded now or before it existed.
  seedDemoStudentWork();
  if (typeof seedDemoRecordings === 'function') seedDemoRecordings('sci8');
  if (typeof seedDemoKeptFile === 'function') seedDemoKeptFile('sci8');
  seedDemoMarkup();
  seedDemoReflections();
  seedDemoRevisions();
  seedDemoDrafts();
  seedDemoQuiz();
  seedDemoQuizResults();
  seedDemoQuizOverrides();
  seedDemoQuizShort();

  // ── Migrate old gb-notes into gb-quick-obs (one-time) ──
  Object.keys(COURSES).forEach(cid => {
    const oldNotes = getNotes(cid);
    const hasOld = Object.keys(oldNotes).some(sid => Array.isArray(oldNotes[sid]) && oldNotes[sid].length > 0);
    if (hasOld) {
      const obs = getQuickObs(cid);
      Object.keys(oldNotes).forEach(sid => {
        if (!Array.isArray(oldNotes[sid])) return;
        if (!obs[sid]) obs[sid] = [];
        const existingIds = new Set(obs[sid].map(o => o.id));
        oldNotes[sid].forEach(n => {
          if (!existingIds.has(n.id)) {
            obs[sid].push({
              id: n.id,
              text: n.text,
              dims: [],
              created: n.created || new Date().toISOString(),
              date: (n.created || '').slice(0, 10) || getTodayStr(),
            });
          }
        });
      });
      saveQuickObs(cid, obs);
      ClassCopies.remove('notes', cid);
    }
  });
  return _didSeed;
}

/* ── Sample student work (S5-F5) ─────────────────────────────────
   Demo Mode's work sent for Cell Microscope Lab (sci8a1), in the shape the
   server's list of a class's submissions has (shared/data.js, "Student
   work"). The pages are drawn, not photographed: assets/sample-work, one
   JPEG and a thumbnail each, made for Demo Mode and no real student's work.
   bytes and sha256 are each file's own (tests/demo-student-work.test.js
   checks them).

   The spread, every grade left as it was seeded: sent on time (Cece, Liam,
   Jas, Priya, Jordan), two pages (Noor; Fatima, sent late too), sent late
   (Sam, with a note), added by the teacher (Mateo), handed in on paper
   (Ethan), and nothing sent (everyone else). KMT & States of Matter Lab
   (sci8a4) takes photos and files and closed a week after its date, with
   nothing sent; every other piece takes no work. Send Work starts off, as
   it does for every class (plan S5: the build switch, then Send Work, then
   Students Send); the work is there for the screens that show it once a
   teacher turns both on.

   Light Refraction Lab (sci8a21, ruling 115) is the piece with work
   waiting: due two days after its date, taking photos, One per Group for
   its one pair. Sent and not graded yet, so To Grade: Ines, Sofia (two
   pages, with a note) and Marcus (late); Aiden for his pair with Olivia
   (the pair counts once). Sent and graded as drafts, so To Return: Maya
   and Liv. Everyone else has nothing in.

   Seeded once per class: a class seeded before this existed gets it the
   next time Demo Mode opens. */
export var DEMO_WORK_PAGES = {
  // name: [bytes, sha256, thumbnail bytes]
  'cell-lab-cece-1': [82220, 'c120c33f3d4bfb27cce2ef02ae2849501970794e62d4e767abe95c2843070ff7', 8645],
  'cell-lab-noor-1': [77973, 'fd421eef95c3b0a12d0afbc11c6ecbd19ff970e919371d3a175fa6e40b0d70f1', 8478],
  'cell-lab-noor-2': [61162, '2ec8fb1f358257a34be19605bf27bdf43f9ca4e37ebfb50e96ce3bba4d0e4ad3', 6920],
  'cell-lab-sam-1': [70648, '87b1fcd4397aef096c49dabc5aeb01d492e53d0bcb05b75bf37f3611fc5d4607', 8195],
  'cell-lab-liam-1': [79200, '2d40992134618544ee01bcea0d8f6dac54decc76afa1765d41ba9a0efa9311a1', 8602],
  'cell-lab-mateo-1': [72147, '9de1b4d34f1f64c87a3d0506aa26610f1cf5f683659bb1197ae904007f5e9027', 8053],
  'cell-lab-jas-1': [79637, 'bc8fe3c5bd96a287eedc75bf646da0f7774fbed148c02e5b59107f856b067ea9', 8230],
  'cell-lab-fatima-1': [80633, '02d6af81e5124372011272c68a6056905c2e5842549282473fd174f5b9347dd1', 8353],
  'cell-lab-fatima-2': [59536, 'f92077d830342cb19305e8f1a63858bd22f49eadd97f2b378d1e7518971afb94', 6855],
  'cell-lab-priya-1': [85785, '5f43e2e52874e138e973dfa610ef8e02098af6d6466f4f33e055b1784058f088', 9615],
  'cell-lab-jordan-1': [80109, '30d1232a08f3abb286e5311e68a9c12397d7206004c2566108d6343842e743e0', 8431],
  'light-lab-ines-1': [67460, 'eadc3dedc393d3f680890121cf9b72017bef028cbc69ae07b0e47b4027c03d5e', 7359],
  'light-lab-sofia-1': [63130, '0a13b29cc90a70c282bd63cd35f62a4f4c2a76d0e0ad069ca1076cb96667f7d6', 7143],
  'light-lab-sofia-2': [60402, 'c8b6ec94bacf3f6545e40ae59b0a1e680a83956f28e0f50b3904df8310b9489e', 6889],
  'light-lab-marcus-1': [59813, 'c15f8be6112b8626988c8ec17f33c789cdba0041e0106295905e6a69a754d959', 7190],
  'light-lab-aiden-1': [69722, '8ab3eeca6638ff721d33c65efc651fe965478df90cc7defe17fec44f47529b2e', 7784],
  'light-lab-maya-1': [65915, 'bca04b87531fc5ece58c13ccf6f9f899fa519aae4e780a6d676b1bb2c41df540', 7255],
  'light-lab-liv-1': [62353, '07d28e7165b0f34681ba0ee1389bf754055535950befc473fb578ae6f540825d', 7240],
};

// [student, pages, sent by, days after the lab's date, time (UTC), late, on paper, note]
export var DEMO_WORK_SENT = [
  ['st1', ['cell-lab-cece-1'], 'student', 0, '16:20', false, false, null],
  ['st2', ['cell-lab-noor-1', 'cell-lab-noor-2'], 'student', 0, '17:41', false, false, 'Page 2 has my answers.'],
  ['st3', ['cell-lab-sam-1'], 'student', 3, '02:15', true, false, 'I was away Thursday.'],
  ['st4', ['cell-lab-liam-1'], 'student', 0, '18:05', false, false, null],
  ['st5', ['cell-lab-mateo-1'], 'teacher', 1, '22:30', false, false, null],
  ['st6', [], 'teacher', 1, '22:34', false, true, null],
  ['st7', ['cell-lab-jas-1'], 'student', 0, '19:12', false, false, 'I labelled both drawings.'],
  ['st8', ['cell-lab-fatima-1', 'cell-lab-fatima-2'], 'student', 2, '03:48', true, false, null],
  ['st9', ['cell-lab-priya-1'], 'student', 0, '16:58', false, false, null],
  ['st10', ['cell-lab-jordan-1'], 'student', 0, '20:26', false, false, null],
];

// The same, for Light Refraction Lab (sci8a21), days after its date (due two days after).
export var DEMO_LIGHT_LAB_SENT = [
  ['st11', ['light-lab-ines-1'], 'student', 1, '18:40', false, false, null],
  [
    'st14',
    ['light-lab-sofia-1', 'light-lab-sofia-2'],
    'student',
    2,
    '22:10',
    false,
    false,
    'My answers are on page 2.',
  ],
  ['st12', ['light-lab-marcus-1'], 'student', 3, '20:05', true, false, null],
  ['st16', ['light-lab-aiden-1'], 'student', 2, '19:20', false, false, null],
  ['st19', ['light-lab-maya-1'], 'student', 1, '17:55', false, false, null],
  ['st20', ['light-lab-liv-1'], 'student', 2, '16:30', false, false, null],
];

export function _demoDayAfter(day, n) {
  return new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
}

/* ── Sample writing (Write Your Work, W5) ──────────────────────────
   Three students' typed lab reports on the KMT & States of Matter Lab, sent from the student page's editor
   (docs/plans/student-writing-plan.md). Seeded only with the build flag studentWriting on, so the sample class is
   as it was until W9. The whole document rides on the submission as writing.body (Demo Mode only; a signed-in
   class reads it from get_submission_writing). Each is a document by the writing's rule (shared/writing-rule.js). */
export var DEMO_WRITING = [
  [
    'st8',
    0,
    '19:12',
    [
      { t: 'h1', c: [{ x: 'Heating and Cooling Curves of Water' }] },
      { t: 'h2', c: [{ x: 'Question' }] },
      { t: 'p', c: [{ x: 'What happens to the temperature of water while it melts and boils?' }] },
      { t: 'h2', c: [{ x: 'Observations' }] },
      {
        t: 'table',
        rows: [
          [
            { c: [{ x: 'Time (min)', b: true }] },
            { c: [{ x: 'Temperature (°C)', b: true }] },
            { c: [{ x: 'What we saw', b: true }] },
          ],
          [{ c: [{ x: '0' }] }, { c: [{ x: '-8' }] }, { c: [{ x: 'Solid ice' }] }],
          [{ c: [{ x: '4' }] }, { c: [{ x: '0' }] }, { c: [{ x: 'Ice melting, water around it' }] }],
          [{ c: [{ x: '10' }] }, { c: [{ x: '0' }] }, { c: [{ x: 'Still melting' }] }],
          [{ c: [{ x: '18' }] }, { c: [{ x: '62' }] }, { c: [{ x: 'All liquid' }] }],
          [{ c: [{ x: '26' }] }, { c: [{ x: '99' }] }, { c: [{ x: 'Boiling, lots of bubbles' }] }],
        ],
      },
      { t: 'h2', c: [{ x: 'Conclusion' }] },
      {
        t: 'p',
        c: [
          { x: 'The temperature stayed at ' },
          { x: '0 °C', b: true },
          {
            x: ' the whole time the ice was melting, even though the hot plate was on. The energy was going into breaking the attractions between the particles, not into making them move faster. The same thing happened at about ',
          },
          { x: '99 °C', b: true },
          { x: ' when the water boiled.' },
        ],
      },
    ],
  ],
  [
    'st9',
    1,
    '07:45',
    [
      { t: 'h1', c: [{ x: 'KMT Lab Report' }] },
      {
        t: 'p',
        c: [{ x: 'The kinetic molecular theory says that all matter is made of particles that are always moving.' }],
      },
      {
        t: 'ul',
        items: [
          { c: [{ x: 'In a solid the particles vibrate in place.' }] },
          { c: [{ x: 'In a liquid they slide past each other.' }] },
          { c: [{ x: 'In a gas they move fast and far apart.' }] },
        ],
      },
      {
        t: 'p',
        c: [
          { x: 'When we heated the ice, the line on our graph went up, then went ' },
          { x: 'flat', i: true },
          { x: ' while it melted, then up again. I think the flat part is when the particles are changing state.' },
        ],
      },
    ],
  ],
  [
    'st11',
    2,
    '21:30',
    [
      { t: 'h1', c: [{ x: 'States of Matter' }] },
      { t: 'p', c: [{ x: 'We heated ice and measured the temperature every two minutes.' }] },
      {
        t: 'ol',
        items: [
          { c: [{ x: 'The ice got warmer until it reached 0 °C.' }] },
          { c: [{ x: 'It stayed at 0 °C until it all melted.' }] },
          { c: [{ x: 'The water heated up to 100 °C and boiled.' }] },
        ],
      },
      { t: 'p', c: [{ x: 'I was away for the cooling part, so I could not do that graph.' }] },
    ],
  ],
];

/* The sample writing as sent submissions: writing alone, with its length and first lines as the class's list
   gives them (public._submission_json), and the document itself. */
export function _demoWritingSubmissions(kmt, roster) {
  if (typeof BuildFlags === 'undefined' || !BuildFlags.on('studentWriting') || !kmt || !kmt.date) return [];
  if (typeof WritingModel === 'undefined') return [];
  var day = String(kmt.date).slice(0, 10);
  return DEMO_WRITING.filter(function (row) {
    return roster[row[0]];
  }).map(function (row) {
    var sentAt = _demoDayAfter(day, row[1]) + 'T' + row[2] + ':00.000Z';
    var body = { v: 1, blocks: row[3] };
    var plain = WritingModel.plainText(body);
    return {
      id: 'demo-sub-' + row[0] + '-sci8a4',
      assessment_id: 'sci8a4',
      enrollment_id: row[0],
      version: 1,
      state: 'sent',
      sent_by: 'student',
      on_paper: false,
      is_late: row[1] > 1,
      note: null,
      followed_plan: null,
      created_at: sentAt,
      sent_at: sentAt,
      files: [],
      writing: { chars: WritingModel.cpLength(plain), start: Array.from(plain).slice(0, 280).join(''), body: body },
    };
  });
}

export function seedDemoStudentWork() {
  if (typeof saveDemoStudentWork !== 'function' || !COURSES.sci8) return false;
  if (localStorage.getItem('gb-student-work-sci8') != null) return false;
  var pieces = getAssessments('sci8') || [];
  var lab = pieces.find(function (a) {
    return a && a.id === 'sci8a1';
  });
  var kmt = pieces.find(function (a) {
    return a && a.id === 'sci8a4';
  });
  var lightLab = pieces.find(function (a) {
    return a && a.id === 'sci8a21';
  });
  if (!lab || !lab.date) return false;
  var roster = {};
  getStudents('sci8').forEach(function (s) {
    roster[s.id] = true;
  });
  var sent = DEMO_WORK_SENT.map(function (row) {
    return { aid: 'sci8a1', day: String(lab.date).slice(0, 10), row: row };
  });
  if (lightLab && lightLab.date) {
    DEMO_LIGHT_LAB_SENT.forEach(function (row) {
      sent.push({ aid: 'sci8a21', day: String(lightLab.date).slice(0, 10), row: row });
    });
  }
  var submissions = sent
    .filter(function (one) {
      return roster[one.row[0]];
    })
    .map(function (one) {
      return _demoSubmission(one.aid, one.day, one.row);
    })
    .concat(_demoWritingSubmissions(kmt, roster));
  var assessments = [{ id: 'sci8a1', students_send: 'photos', after_due: 'keep', accept_until: null }];
  if (kmt && kmt.date) {
    assessments.push({
      id: 'sci8a4',
      students_send: 'photos_files',
      after_due: 'until',
      accept_until: _demoDayAfter(String(kmt.date).slice(0, 10), 7),
    });
  }
  if (lightLab) {
    assessments.push({
      id: 'sci8a21',
      students_send: 'photos',
      after_due: 'keep',
      accept_until: null,
      group_work: 'group',
    });
  }
  var saved = saveDemoStudentWork('sci8', {
    course: { send_work: false },
    assessments: assessments,
    submissions: submissions,
  });
  if (saved) _demoWritingComments();
  return saved;
}

/* Two of the teacher's comments pinned to Fatima's report (Write Your Work, W6), in the Lab Investigation Rubric's
   Comment Bank words, given with her returned grade. Kept as shared/data-writing-comments.js keeps Demo Mode's. */
export var DEMO_WRITING_COMMENTS = [
  // [the passage's first words, its last words, the comment]
  [
    'What happens to the temperature of water while it melts and boils?',
    'melts and boils?',
    'Your question was testable and you kept the other variables the same.',
  ],
  [
    'The temperature stayed at ',
    'even though the hot plate was on.',
    'You stated your result clearly and used the science words correctly.',
  ],
];
export function _demoWritingComments() {
  var row = DEMO_WRITING.filter(function (r) {
    return r[0] === 'st8';
  })[0];
  if (!row || typeof WritingModel === 'undefined') return;
  var plain = WritingModel.plainText({ v: 1, blocks: row[3] });
  var list = DEMO_WRITING_COMMENTS.map(function (c, i) {
    var from = plain.indexOf(c[0]);
    var to = plain.indexOf(c[1], from) + c[1].length;
    return {
      id: 'demo-c' + (i + 1),
      start: WritingModel.toCodePoints(plain, from),
      end: WritingModel.toCodePoints(plain, to),
      text: c[2],
    };
  });
  var store = {};
  store['demo-sub-st8-sci8a4'] = { rev: 1, comments: list, given: list, given_rev: 1 };
  try {
    localStorage.setItem('gb-student-writing-sci8', JSON.stringify(store));
  } catch (e) {
    /* a full store: the sample goes without them */
  }
}

// One sample submission: row is [student, pages, sent by, days after `day`,
// time (UTC), late, on paper, note].
export function _demoSubmission(aid, day, row) {
  var sid = row[0];
  var sentAt = _demoDayAfter(day, row[3]) + 'T' + row[4] + ':00.000Z';
  var id = 'demo-sub-' + sid + '-' + aid;
  return {
    id: id,
    assessment_id: aid,
    enrollment_id: sid,
    version: 1,
    state: 'sent',
    sent_by: row[2],
    on_paper: row[6],
    is_late: row[5],
    note: row[7],
    followed_plan: null,
    created_at: new Date(Date.parse(sentAt) - 120000).toISOString(),
    sent_at: sentAt,
    files: row[1].map(function (name, i) {
      var page = DEMO_WORK_PAGES[name];
      return {
        id: id + '-p' + (i + 1),
        page: i + 1,
        path: name + '.jpg',
        thumb_path: name + '-thumb.jpg',
        bytes: page[0],
        thumb_bytes: page[2],
        width: 900,
        height: 1200,
        rotation: 0,
        sha256: page[1],
      };
    }),
  };
}

/* ── Sample Mark Up (S9) ───────────────────────────────────────────
   The teacher's marks on two pages of Cell Microscope Lab, given to the
   students as a class that does not hold grades gives them (shared/data.js,
   "Mark Up"). Places are fractions of the page from its top left. Jordan's
   page has three notes, a tick and a pen line; Noor's second page has a
   note and a cross. Seeded once per class, after the sample work: a class
   seeded before this existed gets it the next time Demo Mode opens. */
export var DEMO_MARKUP = {
  'demo-sub-st10-sci8a1-p1': {
    v: 1,
    marks: [
      { id: 'm1', type: 'note', x: 0.72, y: 0.18, text: 'Which cell is this? Label it onion or cheek.' },
      { id: 'm2', type: 'tick', x: 0.12, y: 0.42, color: 'green' },
      { id: 'm3', type: 'note', x: 0.7, y: 0.46, text: 'Good: you noted the cell wall.' },
      {
        id: 'm4',
        type: 'pen',
        color: 'red',
        width: 0.004,
        points: [
          [0.2, 0.71],
          [0.34, 0.7],
          [0.48, 0.72],
        ],
      },
      { id: 'm5', type: 'note', x: 0.7, y: 0.74, text: 'Add the magnification you used.' },
    ],
  },
  'demo-sub-st2-sci8a1-p2': {
    v: 1,
    marks: [
      { id: 'm1', type: 'cross', x: 0.15, y: 0.36, color: 'red' },
      { id: 'm2', type: 'note', x: 0.68, y: 0.36, text: 'Check this: cheek cells have no cell wall.' },
    ],
  },
};

export function seedDemoMarkup() {
  if (typeof saveDemoMarkup !== 'function' || !COURSES.sci8) return false;
  var stored = null;
  try {
    stored = JSON.parse(localStorage.getItem('gb-student-feedback-sci8') || 'null');
  } catch (e) {
    stored = null;
  }
  if (stored && stored.markup && Object.keys(stored.markup).length) return false;
  // Only the pages the sample still has (a student can be gone from the roster).
  var pages = {};
  Object.keys(DEMO_MARKUP).forEach(function (id) {
    if (typeof getPageMarkup === 'function' && getPageMarkup('sci8', id)) pages[id] = DEMO_MARKUP[id];
  });
  return Object.keys(pages).length ? saveDemoMarkup('sci8', pages) : false;
}

/* ── Sample reflections (S10) ──────────────────────────────────────
   Three students' reflections on Cell Microscope Lab, shown only once the
   teacher turns on the student page and Reflect on Feedback (shared/
   data.js, "Reflect on Feedback"): Jordan is not sure and his question
   waits for an answer; Noor asked, was answered and says it makes sense
   now; Liam says it makes sense and has a plan. Seeded once per class. */
// [student, days after the lab's date, makes_sense, question, plan, went_well, answer]
export var DEMO_REFLECTIONS = [
  ['st10', 3, 'not_sure', 'How do I know which cell is which? They look the same to me.', null, null, null],
  [
    'st2',
    2,
    'not_sure',
    'Why is the cheek cell wrong? I saw a line around it.',
    null,
    null,
    'That line is the cell membrane. Only plant cells, like the onion, have a cell wall as well.',
  ],
  [
    'st4',
    2,
    'yes',
    null,
    "Next time I'll write the magnification beside each drawing.",
    'I labelled the nucleus in both cells.',
    null,
  ],
];

export function seedDemoReflections() {
  if (typeof saveDemoReflections !== 'function' || !COURSES.sci8) return false;
  var stored = null;
  try {
    stored = JSON.parse(localStorage.getItem('gb-student-feedback-sci8') || 'null');
  } catch (e) {
    stored = null;
  }
  if (stored && stored.reflections && Object.keys(stored.reflections).length) return false;
  var lab = (getAssessments('sci8') || []).find(function (a) {
    return a && a.id === 'sci8a1';
  });
  if (!lab || !lab.date) return false;
  var roster = {};
  getStudents('sci8').forEach(function (s) {
    roster[s.id] = true;
  });
  var day = String(lab.date).slice(0, 10);
  var list = DEMO_REFLECTIONS.filter(function (row) {
    return roster[row[0]];
  }).map(function (row) {
    var sent = _demoDayAfter(day, row[1]) + 'T19:30:00.000Z';
    var answered = row[6] ? _demoDayAfter(day, row[1] + 1) + 'T15:10:00.000Z' : null;
    return {
      assessment_id: 'sci8a1',
      enrollment_id: row[0],
      sent_at: sent,
      makes_sense: row[2],
      question: row[3],
      plan: row[4],
      went_well: row[5],
      answer: row[6],
      answered_at: answered,
      sense_now: row[6] ? 'yes' : null,
      sense_now_at: row[6] ? _demoDayAfter(day, row[1] + 1) + 'T20:05:00.000Z' : null,
    };
  });
  return list.length ? saveDemoReflections('sci8', list) : false;
}

/* ── Sample drafts (ruling 115) ────────────────────────────────────
   Maya's and Liv's work on Light Refraction Lab is graded as a draft, so
   To Return has two in it. A draft exists only in a class that holds
   grades (the student page on and Return Grades set to When I Return
   Them, shared/grade-state.js): in any other class every save is returned
   at once. So the drafts are made the first time Demo Mode opens with the
   class holding grades and Send Work on (the drafts belong with the work
   sent, which shows only then), through the data layer's own Overall Comment
   writer, which keeps the draft's row as for any teacher's save. Each is
   the Overall Comment alone, with no level: a level would change the
   student's grades on the teacher's screens, which is grade math for
   Colin's review. A student already graded on the piece (a draft, a
   returned grade, a comment or a tick), or without work in, is left as
   they are, so a draft is made once and never over a teacher's grading. */
// [student, Overall Comment]
export var DEMO_DRAFTS = [
  ['st19', 'Clear diagram and a full table. Say why the ray bends, not just that it does.'],
  ['st20', 'Your diagram shows the bend. Add a third angle and label the normal.'],
];

export function seedDemoDrafts() {
  if (typeof saveScoreComment !== 'function' || typeof getReturnSettings !== 'function' || !COURSES.sci8) return false;
  if (typeof GradeState === 'undefined' || !GradeState.holds(getReturnSettings('sci8'))) return false;
  if (typeof getCourseSendWork !== 'function' || !getCourseSendWork('sci8').send_work) return false;
  var lightLab = (getAssessments('sci8') || []).find(function (a) {
    return a && a.id === 'sci8a21';
  });
  if (!lightLab) return false;
  var made = 0;
  DEMO_DRAFTS.forEach(function (row) {
    var sid = row[0];
    if (!getStudentSubmission('sci8', sid, lightLab.id)) return;
    if (studentWorkGradingStarted('sci8', sid, lightLab.id)) return;
    if (saveScoreComment('sci8', sid, lightLab.id, row[1])) made++;
  });
  return made > 0;
}

/* ── Sample revision (S11) ─────────────────────────────────────────
   One piece returned for revision: Jas's Cell Microscope Lab, with What to
   Fix and a Revise By date, the grade kept (shared/data.js, "Revisions").
   Nothing is returned, hidden or sent, so no grade changes. Shown only once
   the teacher turns on the student page and Send Work. Seeded once per
   class. */
export function seedDemoRevisions() {
  if (typeof saveDemoRevisions !== 'function' || !COURSES.sci8) return false;
  var stored = null;
  try {
    stored = JSON.parse(localStorage.getItem('gb-student-feedback-sci8') || 'null');
  } catch (e) {
    stored = null;
  }
  if (stored && stored.revisions && Object.keys(stored.revisions).length) return false;
  var lab = (getAssessments('sci8') || []).find(function (a) {
    return a && a.id === 'sci8a1';
  });
  var jas = getStudents('sci8').some(function (s) {
    return s.id === 'st7';
  });
  if (!lab || !lab.date || !jas) return false;
  var day = String(lab.date).slice(0, 10);
  return saveDemoRevisions('sci8', [
    {
      assessment_id: 'sci8a1',
      enrollment_id: 'st7',
      what_to_fix: 'Write the magnification beside each drawing, then send it again.',
      // A week from today, so the sample is never overdue (the lab itself is months back).
      revise_by: _demoDayAfter(getTodayStr(), 7),
      criterion_ids: [],
      created_at: _demoDayAfter(day, 2) + 'T21:15:00.000Z',
    },
  ]);
}

/* ── Sample bulletins (Bulletins, behind the build switch) ─────────
   Three bulletins for the sample class, from the Bulletins board: a pinned
   reminder linked to Cell Microscope Lab, an announcement with a two-page
   PDF, a link and reactions, and a Photo of the Board. Who has seen each is the
   students' ids, so "Seen by 19 of 27" works; pause one student in Class
   Settings and the count follows. The pictures are drawn, in
   assets/sample-bulletins. Written once per class, the first time Bulletins is
   read in Demo Mode (shared/data-bulletins.js _bltDemoRead), so with the build
   switch off nothing is written; it writes nothing where the class already has
   bulletins. */
export function seedDemoBulletins() {
  if (typeof saveDemoBulletinsSeed !== 'function' || !COURSES.sci8) return false;
  var ids = getStudents('sci8').map(function (s) {
    return s.id;
  });
  if (!ids.length) return false;
  var has = function (id) {
    return ids.indexOf(id) >= 0;
  };
  var except = function (out) {
    return ids.filter(function (id) {
      return out.indexOf(id) < 0;
    });
  };
  /* The rule for the samples' times, so none can land in the future and none is moved by a clamp:
     today's are "N minutes before now" (so they are never ahead of the clock, whatever time it is);
     older ones are "N days back at a fixed hour". */
  var minutesAgo = function (n) {
    return new Date(Date.now() - n * 60000).toISOString();
  };
  var daysBack = function (n, hour, minute) {
    var d = new Date();
    d.setDate(d.getDate() - n);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };
  var day = function (daysAhead) {
    var d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return (
      d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
    );
  };
  var base = function (n) {
    return {
      link_url: null,
      link_title: null,
      pinned: false,
      pinned_until: null,
      assessment_id: null,
      reactions_on: false,
      shown_again_at: null,
      edited_at: null,
      idempotency_key: null,
      files: [],
      id: '00000000-0000-4000-8000-00000000b00' + n,
    };
  };
  var reminder = Object.assign(base(1), {
    kind: 'reminder',
    body: 'Lab safety form signed and back by Thursday. No form, no lab.',
    pinned: true,
    pinned_until: day(2),
    assessment_id:
      has('st1') &&
      (getAssessments('sci8') || []).some(function (a) {
        return a.id === 'sci8a1';
      })
        ? 'sci8a1'
        : null,
    posted_at: daysBack(2, 8, 42),
    created_at: daysBack(2, 8, 42),
    updated_at: daysBack(2, 8, 42),
    // Everyone but two.
    seen: except(['st22', 'st24']),
  });
  var pdf = Object.assign(base(2), {
    kind: 'announcement',
    body: "Read the Cell Theory pages before Thursday's lab. Bring one question.",
    reactions_on: true,
    link_url: 'https://www.khanacademy.org/science/biology/structure-of-a-cell',
    link_title: 'Cell Theory Video',
    posted_at: minutesAgo(20),
    created_at: minutesAgo(20),
    updated_at: minutesAgo(20),
    files: [
      {
        id: '00000000-0000-4000-8000-00000000f001',
        kind: 'pdf',
        title: 'Cell Theory Reading',
        page_count: 2,
        bytes: 142000,
        status: 'ready',
        position: 1,
        paths: ['/assets/sample-bulletins/cell-theory-1.svg', '/assets/sample-bulletins/cell-theory-2.svg'],
      },
    ],
    // Eight students have not opened it.
    seen: except(['st3', 'st6', 'st7', 'st12', 'st15', 'st18', 'st22', 'st24']),
    reactions: {
      got_it: [
        'st1',
        'st5',
        'st8',
        'st9',
        'st11',
        'st13',
        'st14',
        'st16',
        'st17',
        'st19',
        'st20',
        'st21',
        'st23',
        'st25',
      ].filter(has),
      question: ['st2', 'st4'].filter(has),
    },
  });
  var board = Object.assign(base(3), {
    kind: 'announcement',
    body: '',
    posted_at: minutesAgo(37),
    created_at: minutesAgo(37),
    updated_at: minutesAgo(37),
    files: [
      {
        id: '00000000-0000-4000-8000-00000000f002',
        kind: 'photo',
        title: 'Photo',
        page_count: 1,
        bytes: 98000,
        status: 'ready',
        position: 1,
        paths: ['/assets/sample-bulletins/cell-board-1.svg'],
      },
    ],
    seen: ids.slice(),
  });
  return saveDemoBulletinsSeed('sci8', [reminder, pdf, board]);
}

/* ── Sample quiz (Quizzes, Q2b) ────────────────────────────────────
   The board's quiz ("Quizzes Artboard", Board 1): Data Patterns Quick
   Check, a Draft piece of Science 8 on three competencies, its ten
   questions, right answers and points. Made only while the quizzes build
   switch is on, and only the first time (a device with the switch off gets
   no new key). A Draft, so students are sent nothing and no grade moves;
   no student has answered it. The answer key is kept apart from the
   questions (shared/data-quizzes.js). */
export var DEMO_QUIZ_AID = 'sci8-quiz-data-patterns';
// [code, kind, points, prompt, choices, right (choice places, true or false, or a number), within, why]
export var DEMO_QUIZ = [
  [
    'PA3',
    'choice',
    1,
    'Which graph best shows how plant height changed over six weeks?',
    ['A line graph', 'A pie chart', 'A table only'],
    [0],
  ],
  [
    'PA3',
    'number',
    2,
    'From the table, what was the average height at week 4?',
    null,
    12.5,
    0.1,
    'Add the four trays at week 4 and divide by 4.',
  ],
  ['PA3', 'choice', 1, 'Which axis should the weeks go on?', ['The horizontal axis', 'The vertical axis'], [0]],
  [
    'PA4',
    'choice',
    2,
    "Which two readings don't fit the pattern?",
    ['Tray C, week 3', 'Tray A, week 5', 'Tray D, week 2', 'Tray B, week 4'],
    [0, 2],
  ],
  [
    'PA4',
    'true_false',
    1,
    'The pattern held for every plant.',
    null,
    false,
    null,
    'Tray C at week 3 and Tray D at week 2 broke the pattern.',
  ],
  [
    'PA4',
    'choice',
    1,
    'Which pattern does the data show?',
    ['Plants grew the same in every tray', 'More hours of light, taller plants', 'More water, taller plants'],
    [1],
    null,
    'Trays with 8 hours of light grew most; every tray got the same water.',
  ],
  [
    'PA5',
    'choice',
    1,
    'Which conclusion does the data support?',
    [
      'Light is the only thing that affects growth',
      'More light, up to 8 hours, means taller plants',
      'Plants need water to grow',
    ],
    [1],
    null,
    "The trays only tested light, so the data can't rule out other causes.",
  ],
  ['PA5', 'text', 2, 'What would you test next to be more sure? Explain in one or two sentences.'],
  [
    'PA5',
    'choice',
    1,
    'Which conclusion goes further than the data?',
    [
      'Light helped these plants grow taller',
      'All plants everywhere need 8 hours of light',
      'The 8-hour trays grew most',
    ],
    [1],
  ],
  [null, 'choice', 1, 'Which unit is plant height measured in?', ['Centimetres', 'Grams', 'Litres'], [0]],
];

export function seedDemoQuiz() {
  if (typeof BuildFlags === 'undefined' || !BuildFlags.on('quizzes')) return false;
  if (typeof saveDemoQuizSeed !== 'function' || typeof quizNewId !== 'function' || !COURSES.sci8) return false;
  if (localStorage.getItem('gb-quizzes-sci8') != null) return false;
  var tags = {};
  getAllTags('sci8').forEach(function (t) {
    if (t && (t.code === 'PA3' || t.code === 'PA4' || t.code === 'PA5')) tags[t.code] = t.id;
    if (t && (t.id === 'PA3' || t.id === 'PA4' || t.id === 'PA5')) tags[t.id] = t.id;
  });
  if (!tags.PA3 || !tags.PA4 || !tags.PA5) return false;
  var pieces = getAssessments('sci8') || [];
  if (
    !pieces.some(function (a) {
      return a && a.id === DEMO_QUIZ_AID;
    })
  ) {
    var today = getTodayStr();
    pieces.push({
      id: DEMO_QUIZ_AID,
      title: 'Data Patterns Quick Check',
      date: today,
      dateAssigned: today,
      dueDate: _demoDayAfter(today, 7),
      type: 'formative',
      tagIds: [tags.PA3, tags.PA4, tags.PA5],
      evidenceType: 'quiz',
      categoryId: 'sci8-cat-checks',
      category_id: 'sci8-cat-checks',
      isDraft: true,
      // Older than every other sample piece: a new assessment's form starts on the scoring of the class's newest one (_lastScoreMode).
      created: new Date('2025-10-01').toISOString(),
    });
    saveAssessments('sci8', pieces);
  }
  var questions = DEMO_QUIZ.map(function (row) {
    var kind = row[1];
    var q = { kind: kind, prompt: row[3], multiple: false, points: row[2], tag_id: row[0] ? tags[row[0]] : null };
    q.key = { answer: null, tolerance: null, why: row[7] || null };
    if (kind === 'choice') {
      q.choices = row[4].map(function (text) {
        return { id: quizNewId(), text: text };
      });
      q.multiple = row[5].length > 1;
      q.key.answer = row[5]
        .map(function (i) {
          return q.choices[i].id;
        })
        .sort();
    } else if (kind === 'true_false' || kind === 'number') {
      q.key.answer = row[5];
      if (kind === 'number') q.key.tolerance = row[6];
    }
    return q;
  });
  // Closes on the due date, a week from today, so the sample is open.
  var settings = Object.assign(quizDefaults(), { after_due: 'stop' });
  return saveDemoQuizSeed('sci8', DEMO_QUIZ_AID, Object.assign(settings, { questions: questions }), [
    tags.PA3,
    tags.PA4,
    tags.PA5,
  ]);
}

/* ── Sample quiz with answers (Quizzes, Q4) ─────────────────────────
   The board's results ("Quizzes Artboard", Board 3): the same ten
   questions on an assigned piece, Plant Growth Quick Check, set to Two
   Tries with Best counting, answered by Science 8's students. What each
   earned on each question is the board's own sample (window.QUIZ.S), read
   as the plan marks it: a Choice with several right is all or nothing, so
   the board's one-point part marks on Question 4 earn nothing here. Three
   short answers wait to be assessed; Sam Blackwood sent two tries; Ethan
   Dubois and Tyler Rowe have sent nothing. No score is written: nothing
   here counts toward a grade until the teacher confirms it on the results. Made only while the
   quizzes build switch is on, and only once. */
export var DEMO_QUIZ_RESULTS_AID = 'sci8-quiz-plant-growth';
// What each earned on Questions 1 to 10, in the teacher's order; null is a short answer not assessed yet.
export var DEMO_QUIZ_EARNED = [
  ['Cece', [1, 2, 1, 0, 1, 1, 0, 2, 0, 1], 'Try the same light but change the soil, so we know it is the light.'],
  ['Noor', [1, 2, 1, 2, 1, 1, 0, null, 1, 1], 'Test more plants of different kinds with the same light hours.'],
  ['Sam', [1, 0, 1, 0, 1, 0, 0, 1, 0, 1], 'More light.'],
  [
    'Liam',
    [1, 2, 1, 2, 1, 1, 1, 2, 1, 1],
    'Repeat it with water and soil kept the same and more trays at each light level.',
  ],
  ['Mateo', [1, 2, 0, 0, 0, 1, 0, null, 1, 1], 'Do it again but longer, like 10 weeks.'],
  ['Jasper', [1, 2, 0, 2, 0, 1, 1, 1, 1, 1], 'Change the water and keep light the same.'],
  ['Fatima', [0, 2, 1, 0, 1, 1, 0, null, 1, 1], 'I would try 10 and 12 hours of light to see if it keeps going up.'],
  ['Priya', [1, 2, 1, 0, 1, 1, 1, 2, 1, 1], 'Try more hours of light to find where growth stops.'],
  ['Jordan', [1, 0, 1, 0, 1, 1, 0, 1, 1, 1], 'Use better rulers.'],
  ['Ines', [1, 2, 1, 0, 1, 1, 0, 1, 0, 1], 'Plant them outside.'],
  ['Marcus', [0, 2, 1, 0, 1, 0, 0, 2, 1, 1], 'Keep the light the same and change one other thing at a time.'],
  ['Amara', [1, 2, 1, 2, 1, 1, 1, 2, 0, 1], 'Grow more trays at each light level so one odd plant matters less.'],
  ['Sofia', [1, 2, 1, 0, 0, 1, 1, 1, 1, 1], 'Check the temperature too.'],
  ['Aiden', [1, 0, 1, 0, 1, 1, 0, 1, 1, 1], 'Measure every day.'],
  ['Olivia', [1, 2, 1, 2, 1, 1, 1, 2, 1, 1], 'Test light again with a control tray kept in the dark.'],
  ['Raj', [1, 2, 0, 0, 1, 1, 0, 2, 1, 1], 'Do the same test with a different plant to see if the pattern holds.'],
  ['Maya', [1, 2, 1, 0, 1, 0, 0, 1, 1, 0], 'More plants.'],
  ['Liv', [1, 2, 1, 0, 1, 0, 1, 2, 0, 1], 'Keep the water and soil the same and test 4, 8 and 12 hours.'],
];
// Sam Blackwood's second try: better, so it counts under Best.
export var DEMO_QUIZ_SAM_SECOND = [1, 2, 1, 2, 1, 1, 0, 1, 1, 1];

/* Writes Later on Plant Growth Quick Check (quiz slice H2): Ethan Dubois, who has sent nothing, writes it the day
   after today. { student id: day }, as the class bundle's quiz_later gives it (QuizPiece.fromBundle). */
export function _demoEthanWritesLater(today) {
  const ethan = (getStudents('sci8') || []).find(s => s && s.firstName === 'Ethan');
  /** @type {Record<string, string>} */
  const out = {};
  if (ethan) out[ethan.id] = _demoDayAfter(today, 1);
  return out;
}

export function seedDemoQuizResults() {
  if (typeof BuildFlags === 'undefined' || !BuildFlags.on('quizzes')) return false;
  if (
    typeof _quizDemoSave !== 'function' ||
    typeof _quizDemoReply !== 'function' ||
    typeof saveDemoQuizTriesSeed !== 'function' ||
    !COURSES.sci8
  )
    return false;
  if (localStorage.getItem('gb-quiz-tries-sci8') != null) return false;
  var tags = {};
  getAllTags('sci8').forEach(function (t) {
    if (t && (t.code === 'PA3' || t.code === 'PA4' || t.code === 'PA5')) tags[t.code] = t.id;
    if (t && (t.id === 'PA3' || t.id === 'PA4' || t.id === 'PA5')) tags[t.id] = t.id;
  });
  if (!tags.PA3 || !tags.PA4 || !tags.PA5) return false;
  var today = getTodayStr();
  var pieces = getAssessments('sci8') || [];
  if (!pieces.some(a => a && a.id === DEMO_QUIZ_RESULTS_AID)) {
    pieces.push({
      id: DEMO_QUIZ_RESULTS_AID,
      title: 'Plant Growth Quick Check',
      date: _demoDayAfter(today, -6),
      dateAssigned: _demoDayAfter(today, -6),
      dueDate: _demoDayAfter(today, -2),
      type: 'formative',
      tagIds: [tags.PA3, tags.PA4, tags.PA5],
      evidenceType: 'quiz',
      categoryId: 'sci8-cat-checks',
      category_id: 'sci8-cat-checks',
      isDraft: false,
      created: new Date('2025-10-01').toISOString(),
      // Writes Later (quiz slice H2): Ethan was away and writes it tomorrow; the quiz opens for him then.
      quizLater: _demoEthanWritesLater(today),
    });
    saveAssessments('sci8', pieces);
  }
  var questions = DEMO_QUIZ.map(function (row) {
    var kind = row[1];
    var q = { kind: kind, prompt: row[3], multiple: false, points: row[2], tag_id: row[0] ? tags[row[0]] : null };
    q.key = { answer: null, tolerance: null, why: row[7] || null };
    if (kind === 'choice') {
      q.choices = row[4].map(text => ({ id: quizNewId(), text: text }));
      q.multiple = row[5].length > 1;
      q.key.answer = row[5].map(i => q.choices[i].id).sort();
    } else if (kind === 'true_false' || kind === 'number') {
      q.key.answer = row[5];
      if (kind === 'number') q.key.tolerance = row[6];
    }
    return q;
  });
  var settings = Object.assign(quizDefaults(), { tries: 2, counts: 'best', after_due: 'stop' });
  // Written once: a device that stopped part way keeps the quiz it has.
  var kept = _quizDemoReply('sci8', DEMO_QUIZ_RESULTS_AID);
  var saved = kept.quiz
    ? { ok: true, quiz: kept }
    : _quizDemoSave(
        'sci8',
        DEMO_QUIZ_RESULTS_AID,
        Object.assign(settings, { updated_at: null, questions: questions }),
        [tags.PA3, tags.PA4, tags.PA5],
      );
  if (!saved.ok) return false;
  var qs = saved.quiz.questions;
  // A raw answer that earns `e` on question `q` (and for a Text answer, its words).
  function answerFor(q, e, words) {
    if (q.kind === 'text') return { answer: words, given_points: e };
    if (q.kind === 'true_false') return { answer: e > 0 ? q.key.answer : !q.key.answer };
    if (q.kind === 'number') return { answer: e > 0 ? q.key.answer : 11.5 };
    var right = q.key.answer;
    var wrong = q.choices.filter(c => right.indexOf(c.id) < 0).map(c => c.id);
    // Several right and none earned: one right and one wrong, as the board's Cece sent.
    if (q.multiple) return { answer: e > 0 ? right.slice() : [right[0], wrong[0]] };
    return { answer: e > 0 ? [right[0]] : [wrong[0]] };
  }
  var students = getStudents('sci8') || [];
  var tries = {};
  var seq = 0;
  function makeTry(n, earned, words, day, at) {
    var order = qs.map(q => q.id);
    // Each student's own shuffled order, the same on every device.
    for (var i = order.length - 1; i > 0; i--) {
      var j = (seq * 7 + i * 3) % (i + 1);
      var x = order[i];
      order[i] = order[j];
      order[j] = x;
    }
    seq++;
    var sent = _demoDayAfter(today, day) + 'T' + at + ':00.000Z';
    return {
      attempt_id: quizNewId(),
      try: n,
      started_at: sent,
      sent_at: sent,
      reopened_at: null,
      question_order: { questions: order, choices: {} },
      marked: null,
      marked_at: null,
      answers: qs.map((q, i) =>
        Object.assign(
          { question_id: q.id, saved_at: sent, given_points: null, note: null },
          answerFor(q, earned[i], words),
        ),
      ),
    };
  }
  DEMO_QUIZ_EARNED.forEach(function (row, i) {
    var st = students.find(s => s && s.firstName === row[0]);
    if (!st) return;
    var mine = { tries: [makeTry(1, row[1], row[2], -5 + (i % 3), '18:' + String(10 + i).padStart(2, '0'))] };
    if (row[0] === 'Sam')
      mine.tries.push(makeTry(2, DEMO_QUIZ_SAM_SECOND, 'More hours of light, kept the same each day.', -3, '17:05'));
    tries[st.id] = mine;
  });
  if (!saveDemoQuizTriesSeed('sci8', DEMO_QUIZ_RESULTS_AID, tries)) return false;
  return true;
}

/* ── Sample quizzes with overrides (Quiz Answers Board, G2) ────────
   Three answered quizzes in Science 8 that show what the overrides do
   (docs/plans/quiz-board-build-plan.md, G2; migration 2026120501): one
   scored by competencies, one by points (as a Letter class scores a quiz:
   one Score) and one Complete/Incomplete. Each has a question Dropped or
   given Full Points, an accepted answer, an answer that Doesn't Count, a
   changed mark, For the Student and Only Me notes, and an Excused student
   who sent it. Science 8 is Demo Mode's only class (CLAUDE.md rule 4), so
   the points and Complete/Incomplete samples are pieces of it. Nothing here
   writes a score: every number is a suggestion until Confirm. Made only
   while the quizCard build switch is on, and each only once. */
// [aid, title, scoring, rows, earned (null: the same as Plant Growth's), for everyone, accepted, reviews, excused]
// A review: [first name, question number, reason, points, note, Only Me].
export const DEMO_QUIZ_OVERRIDES = [
  [
    'sci8-quiz-light-review',
    'Light and Growth Review',
    null,
    DEMO_QUIZ,
    null,
    { 4: 'full_points', 10: 'dropped' },
    { 2: [12] },
    [
      ['Mateo', 7, 'right', null, 'Your reason is right; the wording on the choice threw you.', false],
      ['Fatima', 1, 'out', null, 'Away for the lesson on graphs.', true],
      ['Liam', 8, 'changed', 1.5, 'Good idea. Say what you would keep the same.', false],
      ['Noor', 8, 'answer', 2, null, false],
    ],
    ['Jordan'],
  ],
  [
    'sci8-quiz-points-check',
    'Measuring Growth Points Check',
    'points',
    DEMO_QUIZ,
    null,
    { 3: 'dropped' },
    { 2: [12] },
    [
      ['Raj', 6, 'changed', 0.5, 'Half a point: the pattern is right, the reason is not.', false],
      ['Ines', 5, 'out', null, 'This one does not count for you: the page was cut off.', false],
    ],
    ['Olivia'],
  ],
  [
    'sci8-quiz-journal-check',
    'Growth Journal Check-In',
    'complete',
    [
      ['PA3', 'text', 1, 'What did your plant do this week?'],
      ['PA4', 'text', 1, 'What pattern do you notice so far?'],
      ['PA5', 'text', 1, 'What will you change next week, and why?'],
    ],
    [
      [
        'Cece',
        ['It grew 2 cm and got a new leaf.', 'The trays with more light are taller.', 'Turn the trays each day.'],
      ],
      ['Maya', ['It leaned toward the window.', 'Taller in more light.', '']],
      ['Aiden', ['It grew a little.', '', 'Water it more.']],
      ['Ines', ['Two new leaves.', 'More light, more growth.', '']],
      ['Priya', ['It doubled in height.', 'Light matters most.', 'Measure at the same time each day.']],
      ['Sofia', ['It is 9 cm now.', 'It grows faster on sunny days.', 'Add a tray with no light.']],
    ],
    {},
    {},
    [['Ines', 3, 'out', null, 'You were away for this part; it does not count for you.', false]],
    ['Sofia'],
  ],
];

/* Question rows as DEMO_QUIZ writes them, made into a quiz's questions. */
export function _demoQuizRows(rows, tags) {
  return rows.map(function (row) {
    const kind = row[1];
    const q = { kind: kind, prompt: row[3], multiple: false, points: row[2], tag_id: row[0] ? tags[row[0]] : null };
    q.key = { answer: null, tolerance: null, why: row[7] || null };
    if (kind === 'choice') {
      q.choices = row[4].map(text => ({ id: quizNewId(), text: text }));
      q.multiple = row[5].length > 1;
      q.key.answer = row[5].map(i => q.choices[i].id).sort();
    } else if (kind === 'true_false' || kind === 'number') {
      q.key.answer = row[5];
      if (kind === 'number') q.key.tolerance = row[6];
      // A Number With a Unit: row[4] is its body and its rules.
      if (kind === 'number' && row[4]) [q.body, q.key.rules] = row[4];
    } else if (kind === 'text' && row[4]) {
      // Text Assessed by Level (T8): row[4] is its body, { long, levels }.
      q.body = row[4];
    } else if (kind === 'short') {
      q.key.answer = row[5];
      q.key.rules = { ignore_caps: true, ignore_spaces: true, ignore_accents: false, others: row[6] };
    } else if (kind === 'blanks') {
      // The sentence: text, and each blank as the answers it accepts; row[5] is the Word Bank switch.
      q.key.answer = {};
      q.body = {
        parts: row[4].map(p => {
          if (typeof p === 'string') return p;
          const id = quizNewId();
          q.key.answer[id] = p;
          return { id: id };
        }),
      };
      if (row[5])
        q.body.bank = row[4]
          .filter(Array.isArray)
          .map(p => p[0])
          .sort((a, b) => a.localeCompare(b));
      q.key.rules = { ignore_caps: true, ignore_spaces: true, ignore_accents: false };
    } else if (kind === 'match') {
      // Each pair as [prompt, match]; row[5] the Extra Matches, row[6] Scoring.
      q.choices = row[4]
        .map(p => p[1])
        .concat(row[5])
        .map(text => ({ id: quizNewId(), text: text }));
      q.body = { items: row[4].map(p => ({ id: quizNewId(), text: p[0] })), reuse: false };
      q.key.answer = {};
      q.body.items.forEach((x, i) => (q.key.answer[x.id] = q.choices[i].id));
      q.key.rules = { score: row[6] };
    } else if (kind === 'order') {
      // The items in the right order; row[5] Scoring.
      q.choices = row[4].map(text => ({ id: quizNewId(), text: text }));
      q.key.answer = q.choices.map(c => c.id);
      q.key.rules = { score: row[5] };
    }
    return q;
  });
}

/* One student's answer on question q that earns e (as the sample's earned row says); a Number question's wrong
   answer is 12 for every other student (an answer the key's accepted answers count), 11.5 for the rest. */
export function _demoQuizAnswer(q, e, words, n) {
  if (q.kind === 'short') return { answer: e };
  if (q.kind === 'blanks') {
    const typed = {};
    quizBlankIds(q.body).forEach((id, i) => (typed[id] = e[i]));
    return { answer: quizBlanksForm(q.body, typed) };
  }
  if (q.kind === 'match') {
    const picked = {};
    q.body.items.forEach((x, i) => {
      const c = q.choices.find(c => c.text === e[i]);
      if (c) picked[x.id] = c.id;
    });
    return { answer: quizMatchForm(q, picked) };
  }
  // An order as the places of the right order's items, or none (left as the try showed it).
  if (q.kind === 'order') return { answer: e ? e.map(i => q.choices[i].id) : '' };
  // Assessed by level: { lv, says }, the level given (none waits) and the answer ('' is left blank).
  if (q.kind === 'text' && e && typeof e === 'object') return { answer: e.says, given_level: e.lv };
  if (q.kind === 'text')
    return { answer: typeof e === 'string' ? e : words, given_points: typeof e === 'number' ? e : null };
  if (q.kind === 'true_false') return { answer: e > 0 ? q.key.answer : !q.key.answer };
  // A Number With a Unit's answer is the text the student typed.
  if (q.kind === 'number' && typeof e === 'string') return { answer: e };
  if (q.kind === 'number') return { answer: e > 0 ? q.key.answer : n % 2 === 0 ? 12 : 11.5 };
  const right = q.key.answer;
  const wrong = q.choices.filter(c => right.indexOf(c.id) < 0).map(c => c.id);
  if (q.multiple) return { answer: e > 0 ? right.slice() : [right[0], wrong[0]] };
  return { answer: e > 0 ? [right[0]] : [wrong[0]] };
}

export function _demoQuizOverride(sample, tags, today) {
  const [aid, title, scoring, rows, earned, everyone, accepted, reviews, excused, passage] = sample;
  const pieces = getAssessments('sci8') || [];
  if (!pieces.some(a => a && a.id === aid)) {
    const piece = {
      id: aid,
      title: title,
      date: _demoDayAfter(today, -5),
      dateAssigned: _demoDayAfter(today, -5),
      dueDate: _demoDayAfter(today, -1),
      type: 'formative',
      tagIds: [tags.PA3, tags.PA4, tags.PA5],
      evidenceType: 'quiz',
      categoryId: 'sci8-cat-checks',
      category_id: 'sci8-cat-checks',
      isDraft: false,
      created: new Date('2025-10-01').toISOString(),
    };
    if (scoring) piece.scoreMode = scoring;
    // The quiz's total; a dropped question comes off it for everyone (calc.js pieceTotal, from keepDropped below).
    if (scoring === 'points') piece.maxPoints = rows.reduce((n, r) => n + r[2], 0);
    pieces.push(piece);
    saveAssessments('sci8', pieces);
  }
  const kept = _quizDemoReply('sci8', aid);
  const settings = Object.assign(quizDefaults(), { after_due: 'stop', updated_at: null });
  const saved = kept.quiz
    ? { ok: true, quiz: kept }
    : _quizDemoSave(
        'sci8',
        aid,
        _demoQuizPassage(Object.assign(settings, { questions: _demoQuizRows(rows, tags) }), passage, aid),
        [tags.PA3, tags.PA4, tags.PA5],
      );
  if (!saved.ok) return false;
  const qs = saved.quiz.questions;
  // Full Points, Dropped and accepted answers, as shared/data-quiz-overrides.js keeps them in Demo Mode.
  const extras = _safeParseLS('gb-quiz-extras-sci8', null) || {};
  qs.forEach((q, i) => {
    if (everyone[i + 1] || accepted[i + 1])
      extras[q.id] = { for_everyone: everyone[i + 1] || null, accepted: accepted[i + 1] || null };
  });
  _safeLSSet('gb-quiz-extras-sci8', JSON.stringify(extras));
  QuizPiece.keepDropped('sci8', aid, _quizDemoReply('sci8', aid));
  const students = getStudents('sci8') || [];
  const list = earned || DEMO_QUIZ_EARNED.map(r => [r[0], r[1].map(e => (e === null && scoring ? 1 : e)), r[2]]);
  const tries = {};
  list.forEach(function (row, n) {
    const st = students.find(s => s && s.firstName === row[0]);
    if (!st) return;
    const sent = _demoDayAfter(today, -3 + (n % 2)) + 'T17:' + String(10 + n).padStart(2, '0') + ':00.000Z';
    const mine = reviews.filter(r => r[0] === row[0]);
    tries[st.id] = {
      tries: [
        {
          attempt_id: quizNewId(),
          try: 1,
          started_at: sent,
          sent_at: sent,
          reopened_at: null,
          question_order: _demoQuizOrder(qs),
          marked: null,
          marked_at: null,
          answers: qs
            .map((q, i) =>
              Object.assign(
                { question_id: q.id, saved_at: sent, given_points: null, note: null },
                _demoQuizAnswer(q, row[1][i], row[2], n),
              ),
            )
            .filter(x => !(typeof x.answer === 'string' && !x.answer)),
          reviews: mine
            .map(r => ({
              question_id: qs[r[1] - 1].id,
              reason: r[2],
              points: r[3],
              note: r[4],
              note_only_me: !!r[4] && r[5],
              updated_at: sent,
            }))
            .sort((x, y) => (x.question_id < y.question_id ? -1 : 1)),
        },
      ],
    };
  });
  if (!saveDemoQuizTriesSeed('sci8', aid, tries)) return false;
  const statuses = getAssignmentStatuses('sci8');
  excused.forEach(name => {
    const st = students.find(s => s && s.firstName === name);
    if (st) statuses[st.id + ':' + aid] = 'EXC';
  });
  saveAssignmentStatuses('sci8', statuses);
  return true;
}

/* A sample try's order, as _quiz_new_order makes one: its seed, the questions, and a matching question's matches and
   an ordering question's items mixed by the seed (shared/quiz-try-rules.js), so every teacher read shows them as the student page would. */
export function _demoQuizOrder(qs) {
  const seed = quizNewId();
  const choices = {};
  qs.filter(q => q.kind === 'match' || q.kind === 'order').forEach(q => {
    choices[q.id] = quizItemOrder(
      q.choices.map(c => c.id),
      [],
      seed,
    );
  });
  return { seed: seed, questions: qs.map(q => q.id), choices: choices };
}

/* ── A sample quiz with Short Answers (Quiz Answers Board, T1) ──────
   Two Short Answers, one whose Other Answers are To Assess and one whose
   are Wrong, answered by six students: answers the key takes whatever
   their capitals and spaces, one To Assess, and wrong ones. Made only while
   the quizTypes build switch is on, and only once. A Short Answer row's
   right answers are its accepted answers, and its last place says Other
   Answers; each student's entry is what they typed. */
export const DEMO_QUIZ_SHORT = [
  'sci8-quiz-plant-words',
  'Plant Words Check',
  null,
  [
    ['PA3', 'short', 1, 'What is the green pigment in leaves called?', null, ['chlorophyll'], 'assess'],
    ['PA4', 'short', 1, 'Which gas do plants take in to make food?', null, ['carbon dioxide', 'CO2'], 'wrong'],
    ['PA5', 'choice', 1, 'Which part of a plant takes in water?', ['The roots', 'The leaves', 'The flowers'], [0]],
  ],
  [
    ['Cece', ['Chlorophyll', 'carbon dioxide', 1]],
    ['Noor', ['chlorophyl', 'CO2', 1]],
    ['Sam', ['chloroplast', 'oxygen', 0]],
    ['Liam', [' chlorophyll ', 'Carbon  Dioxide', 1]],
    ['Mateo', ['green stuff', 'co2', 0]],
    ['Priya', ['Chlorophyll', 'carbon dioxyde', 1]],
  ],
  {},
  {},
  [],
  [],
];

/* ── A sample quiz with Fill in the Blanks (Quiz Answers Board, T2) ──────
   Two sentences, one with the Word Bank on, answered by the same six
   students: every blank right, some right (a share of the points for each),
   a blank left empty, and capitals and spaces the Spelling ignores. A blanks
   row's sentence is text and, for each blank, the answers it accepts; each
   student's entry is a list of what they typed in each blank. */
export const DEMO_QUIZ_BLANKS = [
  'sci8-quiz-plant-cells',
  'Plant Cells Check',
  null,
  [
    [
      'PA3',
      'blanks',
      2,
      'Fill in the blanks about how plants make food.',
      [
        'Plants make their own food through ',
        ['photosynthesis'],
        ', which happens in the ',
        ['chloroplasts', 'chloroplast'],
        ' of their cells.',
      ],
      true,
    ],
    [
      'PA4',
      'blanks',
      3,
      'Fill in the blanks about the parts of a plant cell.',
      [
        'A plant cell has a ',
        ['cell wall'],
        ' outside its ',
        ['cell membrane'],
        ', and a large ',
        ['vacuole'],
        ' that stores water.',
      ],
      false,
    ],
    [
      'PA5',
      'choice',
      1,
      'Which part of the cell holds its instructions?',
      ['The nucleus', 'The vacuole', 'The cell wall'],
      [0],
    ],
  ],
  [
    ['Cece', [['photosynthesis', 'chloroplasts'], ['cell wall', 'cell membrane', 'vacuole'], 1]],
    ['Noor', [['Photosynthesis', 'chloroplast'], ['cell wall', 'membrane', 'vacuole'], 1]],
    ['Sam', [['respiration', 'chloroplasts'], ['cell membrane', 'cell wall', 'vacuole'], 0]],
    ['Liam', [[' photosynthesis ', 'nucleus'], ['Cell Wall', 'cell membrane', ''], 1]],
    ['Mateo', [['photosynthesis', 'chloroplasts'], ['cell wall', 'cell membrane', 'vacuole'], 1]],
    ['Priya', [['photosynthesis', ''], ['cell wall', 'cell  membrane', 'vacuel'], 0]],
  ],
  {},
  {},
  [],
  [],
];

/* ── A sample quiz with Matching (Quiz Answers Board, T3) ──────
   Two matching questions, one scored Each Pair and one All or Nothing,
   each with an Extra Match, answered by the same six students: every pair
   right, some right (a share of the points for each pair), an item left
   unmatched, and the Extra Match picked. A matching row's pairs are
   [prompt, match]; each student's entry is the match they picked for each
   prompt, '' for none. */
export const DEMO_QUIZ_MATCH = [
  'sci8-quiz-cell-parts',
  'Cell Parts Match',
  null,
  [
    [
      'PA3',
      'match',
      2,
      'Match each part of the cell to its job.',
      [
        ['Nucleus', 'Holds the cell’s instructions'],
        ['Mitochondria', 'Releases energy from food'],
        ['Cell membrane', 'Controls what enters and leaves'],
        ['Chloroplast', 'Makes food from light'],
      ],
      ['Stores water for the whole plant'],
      'each',
    ],
    [
      'PA4',
      'match',
      1,
      'Match each tool to what it measures.',
      [
        ['Ruler', 'Length'],
        ['Thermometer', 'Temperature'],
        ['Balance', 'Mass'],
      ],
      ['Volume'],
      'all',
    ],
    [
      'PA5',
      'choice',
      1,
      'Which part of a plant cell is not in an animal cell?',
      ['The cell wall', 'The nucleus', 'The cell membrane'],
      [0],
    ],
  ],
  [
    [
      'Cece',
      [
        [
          'Holds the cell’s instructions',
          'Releases energy from food',
          'Controls what enters and leaves',
          'Makes food from light',
        ],
        ['Length', 'Temperature', 'Mass'],
        1,
      ],
    ],
    [
      'Noor',
      [
        [
          'Holds the cell’s instructions',
          'Releases energy from food',
          'Controls what enters and leaves',
          'Stores water for the whole plant',
        ],
        ['Length', 'Temperature', 'Mass'],
        1,
      ],
    ],
    [
      'Sam',
      [
        [
          'Releases energy from food',
          'Holds the cell’s instructions',
          'Controls what enters and leaves',
          'Makes food from light',
        ],
        ['Length', 'Temperature', 'Volume'],
        0,
      ],
    ],
    [
      'Liam',
      [
        [
          'Holds the cell’s instructions',
          'Releases energy from food',
          'Controls what enters and leaves',
          'Makes food from light',
        ],
        ['Length', '', ''],
        1,
      ],
    ],
    [
      'Mateo',
      [
        ['Holds the cell’s instructions', 'Releases energy from food', '', 'Stores water for the whole plant'],
        ['Length', 'Temperature', 'Mass'],
        0,
      ],
    ],
    [
      'Priya',
      [
        [
          'Holds the cell’s instructions',
          'Releases energy from food',
          'Controls what enters and leaves',
          'Makes food from light',
        ],
        ['Length', 'Mass', 'Temperature'],
        1,
      ],
    ],
  ],
  {},
  {},
  [],
  [],
];

/* ── A sample quiz with Ordering (Quiz Answers Board, T4) ──────
   Two ordering questions, one scored Partial Credit and one All or Nothing,
   answered by the same six students: the right order, two steps swapped
   (a share of the points for each neighbour kept), the order reversed, and
   one left as the try showed it. An ordering row's items are in the right
   order; each student's entry is the places of the items in the order they
   put them, null for none. */
export const DEMO_QUIZ_ORDER = [
  'sci8-quiz-how-we-see',
  'How We See Check',
  null,
  [
    [
      'PA3',
      'order',
      2,
      'Put the steps of how we see an object in order.',
      [
        'Light reflects off the object',
        'Light enters the cornea',
        'The lens focuses the light',
        'The retina detects the light',
        'The optic nerve carries the signal to the brain',
      ],
      'steps',
    ],
    [
      'PA4',
      'order',
      1,
      'Put these in order from the shortest wavelength to the longest.',
      ['Gamma rays', 'X-rays', 'Visible light', 'Radio waves'],
      'all',
    ],
    [
      'PA5',
      'choice',
      1,
      'Which part of the eye changes size to let in more or less light?',
      ['The pupil', 'The retina', 'The optic nerve'],
      [0],
    ],
  ],
  [
    ['Cece', [[0, 1, 2, 3, 4], [0, 1, 2, 3], 1]],
    ['Noor', [[0, 2, 1, 3, 4], [0, 1, 2, 3], 1]],
    ['Sam', [[0, 2, 1, 3, 4], [1, 0, 2, 3], 0]],
    ['Liam', [[0, 1, 2, 4, 3], null, 1]],
    ['Mateo', [[4, 3, 2, 1, 0], [0, 2, 1, 3], 0]],
    ['Priya', [[0, 1, 2, 3, 4], [0, 1, 2, 3], 1]],
  ],
  {},
  {},
  [],
  [],
];

/* ── A sample quiz with Numbers With a Unit (Quiz Answers Board, T5) ──────
   Two numbers with a unit, one with Fractions Accepted and Unit Required
   (Missing Unit To Assess) and one with a Within and no Unit Required,
   answered by the same six students: a decimal, a fraction, a mixed number,
   a decimal comma, one with no unit (To Assess), one with another unit (To
   Assess), and wrong numbers. A number row's fifth place is its body and
   its rules; each student's entry for it is what they typed. */
export const DEMO_QUIZ_UNIT = [
  'sci8-quiz-measuring',
  'Measuring Check',
  null,
  [
    [
      'PA3',
      'number',
      1,
      'A seedling grows 3/4 cm each day. How much does it grow in 3 days?',
      [
        { unit: 'cm', fractions: true },
        { unit_required: true, missing_unit: 'assess' },
      ],
      2.25,
      null,
    ],
    [
      'PA4',
      'number',
      1,
      'A bean plant was 12.4 cm tall on Monday and 15.1 cm on Friday. How many centimetres did it grow?',
      [{ unit: 'cm' }, { unit_required: false, missing_unit: 'assess' }],
      2.7,
      0.05,
    ],
    [
      'PA5',
      'choice',
      1,
      'Which tool measures the volume of a liquid most exactly?',
      ['A graduated cylinder', 'A beaker', 'A ruler'],
      [0],
    ],
  ],
  [
    ['Cece', ['2.25 cm', '2.7 cm', 1]],
    ['Noor', ['9/4 cm', '2,7', 1]],
    ['Sam', ['2 1/4', '2.75 cm', 0]],
    ['Liam', ['2 1/4 cm', '3 cm', 1]],
    ['Mateo', ['2.5 cm', '27 mm', 0]],
    ['Priya', ['2.25 mm', '2.7', 1]],
  ],
  {},
  {},
  [],
  [],
];

/* ── A sample quiz with a Passage (Quiz Answers Board, T7) ──────
   A short passage with three questions under it (a True or False, a
   choice and a Text worth 2) and one question under no passage, answered
   by the same six students; the Text answers wait to be assessed. Its
   tenth place is the passage: its title, its text and the rows under it.
   A passage scores nothing. */
export const DEMO_QUIZ_PASSAGE = [
  'sci8-quiz-bean-trial',
  'Reading a Plant Trial',
  null,
  [
    ['PA3', 'true_false', 1, 'Both trays got the same amount of water.', null, true],
    [
      'PA4',
      'choice',
      1,
      'What was different between the two trays?',
      ['The light they got', 'The water they got', 'The seeds they used'],
      [0],
    ],
    ['PA5', 'text', 2, 'Which tray grew better, and what in the passage tells you so?'],
    ['PA4', 'choice', 1, 'Which unit is plant height measured in?', ['Centimetres', 'Grams', 'Litres'], [0]],
  ],
  [
    ['Cece', [1, 1, 'Tray A grew better. Its plants were 12 cm tall and green.', 1]],
    ['Noor', [1, 0, 'Tray A, because it sat by the window.', 1]],
    ['Sam', [0, 0, 'Tray B was in the dark.', 0]],
    ['Liam', [1, 1, 'Tray A. Its plants were taller and green, not pale.', 1]],
    ['Mateo', [0, 1, 'Tray A grew more.', 1]],
    ['Priya', [1, 1, 'Tray A, 12 cm against 7 cm.', 1]],
  ],
  {},
  {},
  [],
  [],
  {
    title: 'The Bean Plant Trial',
    text:
      'A class grew bean plants in two trays for three weeks. Tray A sat by the window and Tray B sat in a dark ' +
      'corner. Both trays got the same water each day.\n\nAfter three weeks, the plants in Tray A were about 12 cm ' +
      'tall and green. The plants in Tray B were about 7 cm tall, thin and pale.',
    under: [0, 1, 2],
    picture: 1, // the bar graph of the two trays, on its second question (T6)
  },
];

/* A sample's questions with its passage, when it has one (DEMO_QUIZ_PASSAGE's tenth place), and the passage's
   picture on the question it names: the app's own sample file, kept as a picture of this quiz (T6). The teacher's
   phone loads neither the pictures' data nor the sample (s/quiz-picture.js): there the question has no picture, and
   the class still loads. */
export function _demoQuizPassage(payload, passage, aid) {
  if (!passage) return payload;
  const W = /** @type {any} */ (window);
  if (passage.picture != null && W.QuizPictures && W.StudentQuizPicture) {
    const pic = W.StudentQuizPicture.SAMPLE;
    window.QuizPictures.sample('sci8', aid, pic.id, pic.url, pic.description);
    payload.questions[passage.picture].body = Object.assign({}, payload.questions[passage.picture].body, {
      picture: pic.id,
    });
  }
  const id = quizNewId();
  payload.passages = [{ id: id, title: passage.title, text: passage.text }];
  passage.under.forEach(i => (payload.questions[i].passage_id = id));
  return payload;
}

/* ── A sample quiz with Text Assessed by Level (Quiz Answers Board, T8) ──────
   Three choices and a written answer on PA3, and a written answer alone on
   PA4, scored by competencies; the written answers are assessed by level,
   worth no points, and carry their four descriptors. Six students: some
   answers given a level, the rest To Assess, one left blank. Each written
   answer is { lv: the level given, or none, says: the answer }. */
export const DEMO_LEVELS_PA3 = [
  'Is beginning to use the data to describe a pattern.',
  'Uses the data to describe a pattern, with growing consistency.',
  'Consistently uses the data to describe and explain a pattern.',
  'Uses the data to explain a pattern in depth and connect it to other evidence.',
];
export const DEMO_LEVELS_PA4 = [
  'Is beginning to compare the results of a trial.',
  'Compares the results of a trial, with growing consistency.',
  'Consistently compares the results of a trial and names what was different.',
  'Compares the results of a trial in depth and explains why they differ.',
];
export const DEMO_QUIZ_LEVEL = [
  'sci8-quiz-growth-explain',
  'Explaining Plant Growth',
  null,
  [
    [
      'PA3',
      'choice',
      1,
      'Which graph best shows how a plant’s height changes over 4 weeks?',
      ['A line graph', 'A pie chart', 'A list of names'],
      [0],
    ],
    [
      'PA3',
      'choice',
      1,
      'A plant was 4 cm, then 6 cm, then 8 cm. What is the pattern?',
      ['It grows 2 cm each week', 'It shrinks', 'It stays the same'],
      [0],
    ],
    [
      'PA3',
      'choice',
      1,
      'Which is a measurement, not an opinion?',
      ['The plant is 8 cm tall', 'The plant looks happy', 'The plant is pretty'],
      [0],
    ],
    [
      'PA3',
      'text',
      0,
      'Use the plant data to explain what light does to how fast a plant grows.',
      { levels: DEMO_LEVELS_PA3 },
    ],
    [
      'PA4',
      'text',
      0,
      'Compare the two trays. What was different, and what happened because of it?',
      { levels: DEMO_LEVELS_PA4 },
    ],
  ],
  [
    [
      'Cece',
      [
        1,
        1,
        1,
        { lv: 3, says: 'The plants by the window grew 2 cm a week and the dark ones grew less, so light helps.' },
        { lv: 4, says: 'Tray A had light and grew to 12 cm. Tray B had none and was pale at 7 cm.' },
      ],
    ],
    [
      'Noor',
      [
        1,
        0,
        1,
        { lv: 2, says: 'More light made them grow more.' },
        { lv: 3, says: 'Tray A got light and grew taller than Tray B.' },
      ],
    ],
    [
      'Sam',
      [0, 1, 0, { lv: null, says: 'Light is good for plants.' }, { lv: null, says: 'One tray was in the dark.' }],
    ],
    [
      'Liam',
      [
        1,
        1,
        1,
        { lv: 4, says: 'Every week the lit plants grew about 2 cm more, so the more light, the faster they grow.' },
        { lv: null, says: 'The trays had different light. Tray A grew more.' },
      ],
    ],
    ['Mateo', [1, 1, 0, { lv: null, says: 'They grow faster with light.' }, { lv: null, says: '' }]],
    [
      'Priya',
      [
        1,
        1,
        1,
        { lv: 3, says: 'The lit tray grew 12 cm and the dark one 7 cm, so light made them grow faster.' },
        { lv: 2, says: 'Tray A was by the window.' },
      ],
    ],
  ],
  {},
  {},
  [],
  [],
];

/* The quizzes' data layer and results: the desktop app and, since G8, the teacher's phone load both (the phone counts
   quizzes in To Grade). A page without them makes no sample quiz (it stopped the phone's Demo Mode loading once). */
export const _demoQuizPage = () => !!(/** @type {any} */ (window).QuizData && /** @type {any} */ (window).QuizResults);

export function seedDemoQuizShort() {
  if (!BuildFlags.on('quizzes') || !BuildFlags.on('quizTypes') || !_demoQuizPage()) return false;
  return _seedDemoQuizSamples([
    DEMO_QUIZ_SHORT,
    DEMO_QUIZ_BLANKS,
    DEMO_QUIZ_MATCH,
    DEMO_QUIZ_ORDER,
    DEMO_QUIZ_UNIT,
    DEMO_QUIZ_PASSAGE,
    DEMO_QUIZ_LEVEL,
  ]);
}

export function seedDemoQuizOverrides() {
  if (!BuildFlags.on('quizzes') || !BuildFlags.on('quizCard') || !_demoQuizPage()) return false;
  return _seedDemoQuizSamples(DEMO_QUIZ_OVERRIDES);
}

/* Each sample quiz in Science 8 not made before, on its PA3 to PA5, where the quiz modules are loaded
   (shared/data-quizzes.js; the desktop and the phone). */
export function _seedDemoQuizSamples(samples) {
  if (typeof _quizDemoReply !== 'function' || !COURSES.sci8) return false;
  const tags = {};
  getAllTags('sci8').forEach(function (t) {
    if (t && (t.code === 'PA3' || t.code === 'PA4' || t.code === 'PA5')) tags[t.code] = t.id;
    if (t && (t.id === 'PA3' || t.id === 'PA4' || t.id === 'PA5')) tags[t.id] = t.id;
  });
  if (!tags.PA3 || !tags.PA4 || !tags.PA5) return false;
  const today = getTodayStr();
  const done = _safeParseLS('gb-quiz-tries-sci8', null) || {};
  return samples
    .filter(s => !done[s[0]])
    .map(s => _demoQuizOverride(s, tags, today))
    .every(Boolean);
}

/* What Demo Mode makes after each load turns the student page on, or finds it on (shared/data-demo.js): the sample
   drafts the moment it is turned on, and the sample quizzes confirmed and returned on the first load that has them.
   @param {boolean} turnedOn this load turned the student page on */
export function seedDemoAfterStudentPage(turnedOn) {
  if (turnedOn) seedDemoDrafts();
  seedDemoQuizReturned();
  seedDemoQuizTypesReturned();
}

/* With quizTypes on, the seven samples of the other kinds (seedDemoQuizShort) arrive already assessed, confirmed and
   returned through Grader, as Light and Growth Review and the Points Check do, so a visitor's To Grade is a believable
   few and not a wall of work (U9). Plant Words Check keeps the Short Answers its key does not take waiting To Assess:
   it is confirmed and returned for everyone else, so its card and stack still show grading. Every other answer left
   waiting is given its points, or Proficient for an answer assessed by level. The same guard as seedDemoQuizReturned:
   once, on the first load that has the quizzes with the student page on, while each sample is still on its piece and
   nobody has marked it; Reset Demo Data runs it again. */
export const DEMO_QUIZ_TYPES_WAITING = 'sci8-quiz-plant-words';
export function seedDemoQuizTypesReturned() {
  if (!BuildFlags.on('quizzes') || !BuildFlags.on('quizCard') || !BuildFlags.on('quizTypes') || !_demoQuizPage())
    return;
  const key = 'gb-demo-quiz-types-returned';
  const aids = [
    DEMO_QUIZ_SHORT,
    DEMO_QUIZ_BLANKS,
    DEMO_QUIZ_MATCH,
    DEMO_QUIZ_ORDER,
    DEMO_QUIZ_UNIT,
    DEMO_QUIZ_PASSAGE,
    DEMO_QUIZ_LEVEL,
  ].map(s => s[0]);
  if (_safeParseLS(key, null) || !getReturnSettings('sci8').student_page) return;
  const tries = aid => QuizTries.get('sci8', aid).students;
  if (!aids.every(aid => QuizResults.model('sci8', aid) && tries(aid).length)) return;
  _safeLSSet(key, '1');
  if (aids.some(aid => tries(aid).some(s => s.tries.some(t => t.marked)))) return;
  aids.forEach(aid => {
    const quiz = QuizData.get('sci8', aid);
    const byLevel = {};
    quiz.questions.forEach(q => (byLevel[q.id] = q.kind === 'text' && quizByLevel(q)));
    if (aid !== DEMO_QUIZ_TYPES_WAITING)
      QuizResults.model('sci8', aid).students.forEach(s =>
        s.sug.tries.forEach(t =>
          Object.keys(t.questions)
            .filter(qid => t.questions[qid].result === 'waiting')
            .forEach(qid =>
              byLevel[qid]
                ? QuizTries.level('sci8', aid, t.attempt_id, qid, 3)
                : QuizTries.mark('sci8', aid, t.attempt_id, qid, 1, null),
            ),
        ),
      );
    // A student with an answer still waiting is left out of the Confirm (quizConfirmPlan) and so of the return.
    Grader.confirmQuiz(
      'sci8',
      aid,
      GraderWork.quizConfirmPlan('sci8', aid, QuizResults.confirmRows(QuizResults.model('sci8', aid))),
    );
    Grader.returnGrades(
      'sci8',
      aid,
      getStudents('sci8').map(s => s.id),
    );
  });
}

/* With the quizCard switch on, two sample quizzes already marked, confirmed and returned through Grader, so To Grade
   is a believable few. Plant Growth just came in and the Growth Journal waits, which leaves a waiting Text answer and
   Complete/Incomplete to open. Once, on the first load of a page that has the quizzes (the desktop app or the phone)
   with the student page on, whichever page turned it on, while both quizzes are still on their pieces (a piece taken
   away leaves nothing to confirm). A visitor who has already confirmed either quiz keeps what they did. Reset Demo
   Data runs it again. */
export function seedDemoQuizReturned() {
  if (!BuildFlags.on('quizzes') || !BuildFlags.on('quizCard') || !_demoQuizPage()) return;
  const key = 'gb-demo-quiz-returned';
  const aids = ['sci8-quiz-light-review', 'sci8-quiz-points-check'];
  if (_safeParseLS(key, null) || !getReturnSettings('sci8').student_page) return;
  const tries = aid => QuizTries.get('sci8', aid).students;
  if (!aids.every(aid => QuizResults.model('sci8', aid) && tries(aid).length)) return;
  _safeLSSet(key, '1');
  if (aids.some(aid => tries(aid).some(s => s.tries.some(t => t.marked)))) return;
  aids.forEach(aid => {
    QuizTries.get('sci8', aid).students.forEach(s =>
      s.tries.forEach(t =>
        t.answers
          .filter(x => typeof x.answer === 'string' && x.given_points == null)
          .forEach(x => QuizTries.mark('sci8', aid, t.attempt_id, x.question_id, 1, null)),
      ),
    );
    Grader.confirmQuiz(
      'sci8',
      aid,
      GraderWork.quizConfirmPlan('sci8', aid, QuizResults.confirmRows(QuizResults.model('sci8', aid))),
    );
    Grader.returnGrades(
      'sci8',
      aid,
      getStudents('sci8').map(s => s.id),
    );
  });
  _seedDemoQuizFixes();
}

/* Corrections (quiz slice H3): once Light and Growth Review is returned, it has Corrections on with Half points back
   (call 6), and three students have sent fixes: Cece fixed Question 7 right (Half Back) and Question 9 to another
   wrong choice (Fix Not Right); Marcus fixed Questions 1 and 7 right and said what went wrong; Sam fixed Question 6 to
   another wrong choice, which moves nothing. The teacher has already updated and returned the quiz with them, as
   Update and Return does, so the card says "3 Sent Fixes" with each fix on its answer, and To Grade is unchanged.
   Behind the quizBlocks switch, as Corrections is. */
export const DEMO_QUIZ_FIXES = {
  Cece: [
    [7, true, ''],
    [9, false, 'I mixed up the two trays.'],
  ],
  Marcus: [
    [1, true, 'I picked the pie chart because it looked nicer. A line graph shows change over the weeks.'],
    [7, true, 'I only looked at the tray with the most light.'],
  ],
  Sam: [[6, false, 'I guessed.']],
};
export function _seedDemoQuizFixes() {
  if (!BuildFlags.on('quizBlocks')) return;
  const aid = 'sci8-quiz-light-review';
  const store = _quizDemoLoad('sci8');
  const quiz = store.quizzes[aid];
  const all = _safeParseLS('gb-quiz-tries-sci8', null) || {};
  if (!quiz || !quiz.quiz || !all[aid]) return;
  quiz.quiz.corrections = 'half';
  _safeLSSet(_quizDemoKey('sci8'), JSON.stringify(store));
  const qs = _quizDemoReply('sci8', aid).questions;
  const students = getStudents('sci8') || [];
  const at = new Date().toISOString();
  Object.keys(DEMO_QUIZ_FIXES).forEach(name => {
    const st = students.find(s => s && s.firstName === name);
    const mine = st && all[aid][st.id];
    if (!mine || !mine.tries || !mine.tries[0]) return;
    mine.tries[0].fixes = DEMO_QUIZ_FIXES[name].map(([n, right, why]) => {
      const q = qs[n - 1];
      const said = (mine.tries[0].answers.find(a => a.question_id === q.id) || {}).answer || [];
      const wrong = q.choices.map(c => c.id).filter(id => q.key.answer.indexOf(id) < 0 && said.indexOf(id) < 0);
      return { question_id: q.id, answer: right ? q.key.answer.slice() : [wrong[0]], why: why || null, sent_at: at };
    });
  });
  _safeLSSet('gb-quiz-tries-sci8', JSON.stringify(all));
  // The teacher has already taken the fixes in (Update and Return), so To Grade is the few G8 settled on.
  Grader.confirmQuiz(
    'sci8',
    aid,
    GraderWork.quizConfirmPlan('sci8', aid, QuizResults.confirmRows(QuizResults.model('sci8', aid))),
  );
  Grader.returnGrades(
    'sci8',
    aid,
    students.map(s => s.id),
  );
}

// The bridge: the classic files read these as globals until each imports them.
Object.assign(window, {
  SEED_LAST_DAY,
  _DATE_RE,
  DEFAULT_COURSES,
  LEARNING_MAP,
  _seedShiftDays,
  _seedSchoolYearEnd,
  shiftSeedDates,
  DEMO_WORK_PAGES,
  DEMO_WORK_SENT,
  DEMO_LIGHT_LAB_SENT,
  _demoDayAfter,
  DEMO_WRITING,
  _demoWritingSubmissions,
  seedDemoStudentWork,
  DEMO_WRITING_COMMENTS,
  _demoWritingComments,
  _demoSubmission,
  DEMO_MARKUP,
  seedDemoMarkup,
  DEMO_REFLECTIONS,
  seedDemoReflections,
  DEMO_DRAFTS,
  seedDemoDrafts,
  seedDemoRevisions,
  seedDemoBulletins,
  DEMO_QUIZ_AID,
  DEMO_QUIZ,
  seedDemoQuiz,
  DEMO_QUIZ_RESULTS_AID,
  DEMO_QUIZ_EARNED,
  DEMO_QUIZ_SAM_SECOND,
  _demoEthanWritesLater,
  seedDemoQuizResults,
  DEMO_QUIZ_OVERRIDES,
  _demoQuizRows,
  _demoQuizAnswer,
  _demoQuizOverride,
  _demoQuizOrder,
  DEMO_QUIZ_SHORT,
  DEMO_QUIZ_BLANKS,
  DEMO_QUIZ_MATCH,
  DEMO_QUIZ_ORDER,
  DEMO_QUIZ_UNIT,
  DEMO_QUIZ_PASSAGE,
  _demoQuizPassage,
  DEMO_LEVELS_PA3,
  DEMO_LEVELS_PA4,
  DEMO_QUIZ_LEVEL,
  _demoQuizPage,
  seedDemoQuizShort,
  seedDemoQuizOverrides,
  _seedDemoQuizSamples,
  seedDemoAfterStudentPage,
  DEMO_QUIZ_TYPES_WAITING,
  seedDemoQuizTypesReturned,
  seedDemoQuizReturned,
  DEMO_QUIZ_FIXES,
  _seedDemoQuizFixes,
});

// The bridge for names another file or a test sets, or reads while this file sets them again: a getter and setter on
// window, so every file reads and writes this module's one variable (rules.mjs, SHARED_VARIABLES and TEST_SEAMS).
Object.defineProperties(window, {
  // @ts-expect-error: a test sets this function (rules.mjs, TEST_SEAMS)
  seedIfNeeded: { get: () => seedIfNeeded, set: value => (seedIfNeeded = value), configurable: true },
});
