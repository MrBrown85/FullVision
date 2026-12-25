/**
 * Three made-up classes, one per grading style, for the tests that draft a whole class's comments from the engine
 * (tests/comment-engine-*.test.js). Every student is there for one reason, given beside them. draftClass drafts a class
 * in roster order, as a teacher pressing Generate down the list does, since the engine remembers what classmates were given.
 */
const TERMS = [
  { ordinal: 1, label: 'Term 1', starts_on: '2026-09-02', ends_on: '2026-11-27' },
  { ordinal: 2, label: 'Term 2', starts_on: '2026-11-30', ends_on: '2027-01-29' },
];
export const TODAY = '2027-01-20';

/* Each class's competencies by bank id: null is one typed by the teacher; phe10.cc.19 is a sensitive one. */
const CLASSES = [
  {
    cid: 'engine-prof',
    course: { name: 'Science 8', gradingSystem: 'proficiency', gradeLevel: '8' },
    comps: [
      ['Questioning and Predicting', 'bc.sci8.cc.3'],
      ['Data Representation', 'bc.sci8.cc.13'],
      ['Sources of Error', 'bc.sci8.cc.17'],
      ['Communicating', null],
    ],
  },
  {
    cid: 'engine-letter',
    course: {
      name: '20th Century World History 12',
      gradingSystem: 'letter',
      gradeLevel: '12',
      lateWorkPolicy: 'Late work is accepted until the last week of term.',
    },
    comps: [
      ['Significance', 'bc.hist12.cc.2'],
      ['Evidence', 'bc.hist12.cc.3'],
      ['Cause and Consequence', null],
      ['Perspective', null],
    ],
  },
  {
    cid: 'engine-both',
    course: { name: 'Physical and Health Education 10', gradingSystem: 'both', gradeLevel: '10' },
    comps: [
      ['Movement Skills', 'bc.phe10.cc.1'],
      ['Substance Use Causes', 'bc.phe10.cc.19'],
      ['Fitness Activity', 'bc.phe10.cc.7'],
      ['Relationship Skills', 'bc.phe10.cc.16'],
    ],
  },
];

/* marks: one a piece, oldest first (the first six are Term 1's); null is no mark, 'NS' Missing, 'EXC' Excused,
   '2L' a 2 handed in late. */
const STUDENTS = [
  // rising; she/her; a note on the best piece
  {
    first: 'Noor',
    pronouns: 'she/her',
    marks: [2, 2, 2.5, 3, 3, 3, 3.5, 3.5, 4, 4, 4, 4],
    habits: 4,
    note: 'linked each claim to a source',
  },
  // every mark the same: a tie everywhere
  { first: 'Sam', pronouns: 'they/them', marks: Array(12).fill(3), habits: 3 },
  // no pronouns on file; falling, with missing work
  { first: 'Chris', pronouns: '', marks: [4, 4, 3.5, 3, 'NS', 3, 2, 'NS', 2, 'NS', 2, 2], habits: 2, away: [9, 4] },
  { first: 'Ari', pronouns: 'she/they', marks: [3, 2, 3, 4, 3, 2, 3, 4, 3, 2, 3, 4], habits: 3, away: [0, 1] },
  // xe/xem; one late, one excused, a note the sentence can't use
  {
    first: 'Robin',
    pronouns: 'xe/xem',
    marks: [3, '2L', 3, 'EXC', 4, 3, 4, 3, 4, 3, 4, 4],
    habits: 4,
    note: 'clear graphs',
  },
  // no marks at all
  { first: 'Lee', pronouns: 'he/him', marks: Array(12).fill(null), habits: 0 },
  // under 50%: IE without anyone choosing it, in a letter class
  { first: 'Omar', pronouns: 'he/him', marks: [1, 1, 'NS', 1, 1, 'NS', 1, 1, 1, 'NS', 1, 1], habits: 1, away: [14, 6] },
  // IE chosen, with and (Report 1) without a deadline
  {
    first: 'Maya',
    pronouns: 'she/her',
    marks: [3, null, null, 3, null, null, 2, null, null, null, 3, null],
    habits: 2,
    basis: 'ie',
  },
  {
    first: 'Ines',
    pronouns: 'she/her',
    marks: [2, 2, 3, 2, 2, 3, 3, 2, 3, 3, 2, 3],
    habits: 3,
    basis: 'language_goals',
    designations: ['ELL'],
  },
  {
    first: 'Theo',
    pronouns: 'he/him',
    marks: [2, 3, 2, 2, 3, 2, 2, 3, 2, 3, 3, 2],
    habits: 3,
    basis: 'iep_goals',
    designations: ['Q'],
  },
  // new to the class in Term 2
  {
    first: 'Zed',
    pronouns: 'they/them',
    marks: [null, null, null, null, null, null, null, 3, 3.5, 3, 4, 3],
    habits: 3,
    joined: '2026-12-07',
  },
];

const TITLES = [
  ['Energy Lab', '2026-09-15'],
  ['Current Events: Week 1', '2026-09-24'],
  ['4.3 Map Quiz', '2026-10-06'],
  ['Current Events: Week 2', '2026-10-15'],
  ['What Makes a Good Source?', '2026-10-29'],
  ['Unit 1 Test', '2026-11-12'],
  ['Research Poster', '2026-12-03'],
  ['Current Events: Week 3', '2026-12-10'],
  ['Group Presentation', '2026-12-17'],
  ['Current Events: Week 4', '2027-01-07'],
  ['Unit 2 Test', '2027-01-14'],
  ['Final Reflection', '2027-01-19'],
];

/** Puts the three classes in the data layer (tests/setup.js has loaded it) and gives their ids. */
export function seedClasses() {
  globalThis.courseToday = () => TODAY;
  CLASSES.forEach(({ cid, course, comps }) => {
    COURSES[cid] = { id: cid, ...course };
    _cache.students[cid] = STUDENTS.map(s => ({
      id: cid + '-' + s.first,
      firstName: s.first,
      lastName: 'Example',
      pronouns: s.pronouns,
      designations: s.designations || [],
      enrolledDate: s.joined || '2026-09-02',
    }));
    _cache.learningMaps[cid] = {
      subjects: [],
      sections: comps.map(([name, bank_id], i) => ({
        id: 'sec' + i,
        name,
        tags: [{ id: 't' + i, label: name, bank_id }],
      })),
      _customized: true,
      _version: 1,
    };
    _cache.categories[cid] = [{ id: 'cat', name: 'Work', weight: 100 }];
    _cache.assessments[cid] = TITLES.map(([title, date], i) => ({
      id: 'a' + i,
      title,
      date,
      tagIds: ['t' + (i % comps.length)],
      categoryId: 'cat',
      type: 'summative',
      ...(/Test$/.test(title) ? { scoreMode: 'points', maxPoints: 20 } : { scoreMode: 'proficiency' }),
    }));
    _cache.scores[cid] = {};
    _cache.statuses[cid] = {};
    _cache.rubrics[cid] = [];
    _cache.overrides[cid] = {};
    _cache.termRatings[cid] = {};
    _cache.courseConfigs[cid] = { calcMethod: 'average', reportingTerms: TERMS };
    saveReportConfig(cid, {
      form: { sides: [] },
      commentSettings: {
        supportChosen: CommentBank.supportLinesFor(CommentBank.familyOf(cid))
          .slice(0, 2)
          .map(l => l.id),
        languageGoalsChosen: ['lg-reads-aloud'],
        languageGoalsFor: {
          'term-1': { [cid + '-Ines']: 'lg-reads-aloud' },
          'term-2': { [cid + '-Ines']: 'lg-reads-aloud' },
        },
        closing: 'Extra help is in Room 12 on Tuesdays.',
      },
    });
    STUDENTS.forEach((s, n) => seedStudent(cid, comps.length, s, n));
  });
  clearProfCache();
  return CLASSES.map(c => c.cid);
}

function seedStudent(cid, comps, s, n) {
  const sid = cid + '-' + s.first;
  const best = s.marks.indexOf(4) < 0 ? s.marks.length - 1 : s.marks.lastIndexOf(4);
  _cache.scores[cid][sid] = [];
  s.marks.forEach((mark, i) => {
    if (typeof mark === 'string') _cache.statuses[cid][sid + ':a' + i] = mark === '2L' ? 'LATE' : mark;
    const level = parseFloat(mark);
    if (!(level > 0)) return;
    const points = /Test$/.test(TITLES[i][0]);
    _cache.scores[cid][sid].push({
      assessmentId: 'a' + i,
      tagId: 't' + (i % comps),
      score: points ? level * 5 : level,
      date: TITLES[i][1],
      type: 'summative',
      ...(s.note && i === best ? { reportNote: s.note } : {}),
    });
  });
  const keys = ['completes', 'ready', 'others', 'part', 'feedback', 'devices'];
  [1, 2].forEach(report => {
    const habits = s.habits
      ? Object.fromEntries(keys.map((k, i) => [k, Math.max(1, Math.min(5, s.habits + ((i + n + report) % 3) - 1))]))
      : {};
    upsertTermRating(cid, sid, 'term-' + report, {
      habits,
      reportingBasis: s.basis || 'grade',
      ...(s.basis === 'ie' && report === 2 ? { ieDeadline: '2027-01-28' } : {}),
    });
    if (s.away) saveTermAttendance(cid, sid, 'term-' + report, s.away[0] * report, s.away[1] * report);
  });
}

/** Takes the classes away again. */
export function dropClasses() {
  CLASSES.forEach(({ cid }) => {
    setActiveTerm(cid, null);
    delete COURSES[cid];
  });
  clearProfCache();
}

/**
 * The whole class drafted from `engine` in roster order, Generate pressed four times for each student, as Write
 * Comments does it: [{ who, facts, presses: [draft] }].
 */
export function draftClass(engine, cid, report) {
  setActiveTerm(cid, report);
  clearProfCache();
  const termId = 'term-' + report;
  const comments = [];
  return getStudents(cid).map(st => {
    const facts = engine.facts(cid, st, termId);
    const rating = getStudentTermRating(cid, st.id, termId) || {};
    const picks = { habits: rating.habits || {}, focus: facts.focusId };
    const presses = [];
    let previous = '';
    for (let n = 1; n <= 4; n++) {
      const d = engine.draft(engine.context(facts, picks), {
        seed: engine.seedFor(st.id + '|' + termId) + n,
        comments,
        previous,
      });
      presses.push(d);
      previous = d.text;
    }
    comments.push({ sid: st.id, text: previous });
    return { who: st.firstName, st, termId, facts, picks, presses };
  });
}
