/**
 * Download All My Data (teacher/export-all.ts): the sheets a teacher's
 * workbook holds, built from the loaded classes. Every grade comes through
 * calc.js, so the tests compare the sheets with calc.js's own answers
 * rather than retyping figures. The completeness test at the end keeps the
 * export honest as the app grows: a new per-class accessor in
 * any shared/data*.js file must be exported or listed here with a reason.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { createRequire } from 'module';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { runInThisContext } from 'vm';
import { dataFiles } from './helpers/data-files.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = appSource(resolve(root, 'shared/all-my-data.ts'));
runInThisContext(appSource(resolve(root, 'teacher/export-all.ts')), { filename: 'export-all.js' });

const CID = 'course-xa';
const TAG = 'T1';
const STUDENTS = [
  { id: 's1', firstName: 'Theodore', preferred: 'Teddy', lastName: 'Okafor' },
  { id: 's2', firstName: 'Noor', lastName: 'Ahmed' },
  { id: 's3', firstName: 'Sam', lastName: 'Zhou' },
];

const level = (id, extra) =>
  Object.assign(
    { id, title: id, scoreMode: 'proficiency', tagIds: [TAG], type: 'summative', date: '2026-10-10' },
    extra,
  );
const points = (id, max, extra) =>
  Object.assign({ id, title: id, scoreMode: 'points', maxPoints: max, tagIds: [], date: '2026-09-20' }, extra);
const complete = (id, extra) =>
  Object.assign({ id, title: id, scoreMode: 'complete', maxPoints: 1, tagIds: [], date: '2026-11-01' }, extra);
const entry = (assessmentId, value, tagId = TAG, extra) =>
  Object.assign({ assessmentId, tagId, score: value, date: '2026-10-10' }, extra);

function seed(o) {
  o = o || {};
  COURSES[CID] = {
    id: CID,
    name: o.name || 'Science 9',
    gradingSystem: o.gradingSystem || 'proficiency',
    block: o.block,
  };
  _cache.assessments[CID] = o.assessments || [];
  _cache.scores[CID] = o.scores || {};
  _cache.statuses[CID] = o.statuses || {};
  _cache.rubrics[CID] = o.rubrics || [];
  _cache.categories[CID] = o.categories || [];
  _cache.observations[CID] = o.obs || {};
  _cache.students[CID] = o.students || STUDENTS;
  _cache.withdrawn[CID] = o.withdrawn || [];
  _cache.termRatings[CID] = o.ratings || {};
  _cache.goals[CID] = o.goals || {};
  _cache.goalDates[CID] = o.goalDates || {};
  _cache.reflections[CID] = o.reflections || {};
  _cache.overrides[CID] = o.overrides || {};
  _cache.learningMaps[CID] = {
    subjects: [],
    sections: o.sections || [
      {
        id: 'sec1',
        name: 'Questioning and Predicting',
        shortName: 'Questioning',
        tags: [{ id: TAG, label: 'Questioning', code: 'T1' }],
      },
    ],
    _customized: true,
    _version: 1,
  };
  _cache.courseConfigs[CID] = Object.assign({ roundPercent: true }, o.config || {});
  clearProfCache();
}

const sheet = (sheets, name) => sheets.find(s => s.name === name);
const rows = opts => ExportAll.rows(Object.assign({ cids: [CID], teacher: 'Colin Brown', date: '2026-11-06' }, opts));

afterEach(() => {
  delete COURSES[CID];
  localStorage.clear();
});

describe('the workbook', () => {
  it('starts with Contents and Summary, then one gradebook sheet per class, and leaves empty sheets out (Settings E2 E3 E6)', () => {
    seed({ assessments: [level('Quiz')], scores: { s1: [entry('Quiz', 3)] } });
    const sheets = rows();
    expect(sheets.map(s => s.name)).toEqual(['Contents', 'Summary', 'Science 9']);
    const c = sheets[0];
    expect(c.teacher).toBe('Colin Brown');
    expect(c.date).toBe('2026-11-06');
    expect(c.lines.map(l => l[0])).toEqual(['Summary', 'Science 9']);
  });

  it('names a class sheet after the class, safe for Excel and unique', () => {
    expect(ExportAll.sheetName('Humanities 8: Block A/B?', {})).toBe('Humanities 8 Block A B');
    const taken = {};
    expect(ExportAll.sheetName('Science 8', taken)).toBe('Science 8');
    expect(ExportAll.sheetName('Science 8', taken)).toBe('Science 8 (2)');
    expect(ExportAll.sheetName('A very long class name that runs past thirty-one characters', {})).toHaveLength(31);
  });
});

describe('the file', () => {
  it('is named with the day it is where the class is, not the day in London (Settings E10)', async () => {
    seed();
    const ExcelJS = createRequire(import.meta.url)('../vendor/exceljs.min.js');
    const said = [];
    const saved = [];
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T21:00:00-08:00') });
    try {
      await AllMyData.run({
        teacher: async () => 'Colin Brown',
        library: async () => ExcelJS,
        say: words => said.push(words),
        save: (file, name) => saved.push(name),
      });
    } finally {
      vi.useRealTimers();
    }
    expect(saved).toEqual(['FullVision – Colin Brown – 2026-12-22.xlsx']);
    // What shows meanwhile, and nothing once it is saved.
    const each = ExportAll.classIds().map((_, i, all) => `Loading class ${i + 1} of ${all.length}…`);
    expect(said).toEqual(['Loading classes…', ...each, 'Building the file…', '']);
  });

  it('names on Contents a class that may not be whole', () => {
    seed();
    const { notes } = sheet(ExportAll.rows({ cids: [CID], partly: [CID] }), 'Contents');
    expect(notes).toContain('Science 9 could not be checked. Its newest changes may be missing.');
  });
});

describe('an archived class', () => {
  const OLD = 'course-old';
  afterEach(() => delete COURSES[OLD]);

  /* The archived class first in the list, with the same students and marks as the other. */
  function both(name) {
    seed({ assessments: [level('Quiz')], scores: { s1: [entry('Quiz', 3)] } });
    for (const kind of Object.values(_cache)) if (kind && kind[CID] !== undefined) kind[OLD] = kind[CID];
    const active = COURSES[CID];
    delete COURSES[CID];
    COURSES[OLD] = { ...active, id: OLD, name, archived: true };
    COURSES[CID] = active;
    clearProfCache();
    return rows({ cids: ExportAll.classIds().filter(id => id === OLD || id === CID) });
  }

  it('is in the file after the others, marked Archived wherever it is named (Settings E2 E9)', () => {
    const sheets = both('Science 7');
    expect(sheets.map(s => s.name)).toEqual(['Contents', 'Summary', 'Science 9', 'Science 7 (Archived)']);
    expect(sheets[0].lines.at(-1)).toEqual([
      'Science 7 (Archived)',
      'Science 7 (Archived): the gradebook, one row per student and one column per assessment, oldest first.',
    ]);
    const classes = sheets[1].rows.map(r => r[0]);
    expect(classes).toEqual([...Array(3).fill('Science 9'), ...Array(3).fill('Science 7 (Archived)')]);
    const [active, old] = [sheets[2].grid, sheets[3].grid];
    expect(active.dates.slice(0, 2)).toEqual(['Date', '']);
    expect(old.dates.slice(0, 2)).toEqual(['Date', 'Archived']);
    expect(old.rows).toEqual(active.rows);
  });

  it('keeps its whole name on the sheet’s tab when there is no room for the word', () => {
    const name = 'Science and Technology 7 Block';
    const sheets = both(name);
    expect(sheets.at(-1).name).toBe(name);
    expect(sheets.at(-1).grid.dates[1]).toBe('Archived');
    expect(sheets[0].lines.at(-1)[1]).toContain(name + ' (Archived): ');
  });
});

describe('Summary', () => {
  it('names students as the app does, with the course grade as shown and the Missing and Late counts (Settings E2)', () => {
    const quiz = level('Quiz');
    const lab = level('Lab', { date: '2026-10-20' });
    seed({
      assessments: [quiz, lab],
      scores: { s1: [entry('Quiz', 3), entry('Lab', 4)], s2: [entry('Lab', 2)] },
      statuses: { 's2:Quiz': 'NS', 's1:Lab': 'LATE', 's3:Quiz': 'EXC' },
    });
    const s = sheet(rows(), 'Summary');
    expect(s.columns.map(c => c.header)).toEqual(['Class', 'Student', 'Course Grade', 'Missing', 'Late', 'Withdrawn']);
    expect(s.rows.map(r => r[1])).toEqual(['Noor Ahmed', 'Teddy Okafor', 'Sam Zhou']);
    expect(s.rows[1][2]).toBe(studentGradeSummary(CID, 's1').text);
    expect(s.rows[1][2]).not.toBe('');
    expect(s.rows[0].slice(3)).toEqual([1, 0, '']);
    expect(s.rows[1].slice(3)).toEqual([0, 1, '']);
    expect(s.rows[2].slice(3)).toEqual([0, 0, '']);
  });

  it('lists withdrawn students, marked (Settings E2)', () => {
    seed({
      withdrawn: [{ student: { id: 'w1', firstName: 'Wen', lastName: 'Lee' }, withdrawnAt: '2026-10-01' }],
    });
    const s = sheet(rows(), 'Summary');
    expect(s.rows.map(r => [r[1], r[5]])).toContainEqual(['Wen Lee', 'Yes']);
  });

  it('uses the block in the class name', () => {
    seed({ block: 'B' });
    expect(sheet(rows(), 'Summary').rows[0][0]).toBe('B · Science 9');
  });
});

describe('a class gradebook sheet', () => {
  const quiz = level('Quiz');
  const test = points('Test', 20);
  const hw = complete('Homework');

  it('puts dates, categories and titles over the grid, oldest work first, and a Class Average under it (Settings E3)', () => {
    seed({
      assessments: [quiz, test, hw],
      categories: [{ id: 'cat1', name: 'Quizzes' }],
      scores: { s1: [entry('Quiz', 3), entry('Test', 15, 'overall')], s2: [entry('Quiz', 2)] },
    });
    _cache.assessments[CID][0].categoryId = 'cat1';
    const g = sheet(rows(), 'Science 9').grid;
    expect(g.header).toEqual(['Student', 'Course Grade', 'Test', 'Quiz', 'Homework']);
    expect(g.dates).toEqual(['Date', '', '2026-09-20', '2026-10-10', '2026-11-01']);
    expect(g.categories).toEqual(['Category', '', 'No Category', 'Quizzes', 'No Category']);
    expect(g.rows.map(r => r.cells[0])).toEqual(['Noor Ahmed', 'Teddy Okafor', 'Sam Zhou']);
    expect(g.average[0]).toBe('Class Average');
    const students = sortStudents(getStudents(CID), 'lastName');
    expect(g.average[3]).toBe(
      classColumnAverageText(CID, quiz, classColumnAverage(CID, students, { assessment: quiz })),
    );
  });

  it('reads each cell as the Scores view shows it, coloured by its level (Settings E3)', () => {
    seed({
      assessments: [quiz, test, hw],
      scores: {
        s1: [entry('Quiz', 3), entry('Test', 15, 'overall')],
        s2: [entry('Quiz', 1)],
        s3: [],
      },
      statuses: { 's2:Test': 'NS', 's3:Quiz': 'EXC', 's1:Quiz': 'LATE' },
    });
    setCompletionMark(CID, 's3', 'Homework', 'complete');
    setCompletionMark(CID, 's2', 'Homework', 'incomplete');
    const g = sheet(rows(), 'Science 9').grid;
    const teddy = g.rows[1];
    const noor = g.rows[0];
    const sam = g.rows[2];
    expect(teddy.cells.slice(2)).toEqual(['15/20', assessmentCellValue(CID, 's1', quiz).text + ' (Late)', '']);
    expect(teddy.levels.slice(2)).toEqual([pointsToProf(15, 20, getGradingScale(CID)), 3, 0]);
    expect(noor.cells.slice(2)).toEqual(['Missing', assessmentCellValue(CID, 's2', quiz).text, 'Incomplete']);
    expect(noor.levels.slice(2)).toEqual([1, 1, 0]);
    expect(sam.cells.slice(2)).toEqual(['', 'Excused', 'Complete']);
    expect(sam.levels.slice(2)).toEqual([0, 0, 0]);
  });

  it('follows the grading style: a Letter class shows percents, a Both class both', () => {
    seed({ gradingSystem: 'letter', assessments: [quiz], scores: { s1: [entry('Quiz', 3)] } });
    let cell = sheet(rows(), 'Science 9').grid.rows[1].cells[2];
    expect(cell).toBe(assessmentCellValue(CID, 's1', quiz).text);
    expect(cell).toMatch(/^\d+%$/);
    seed({ gradingSystem: 'both', assessments: [quiz], scores: { s1: [entry('Quiz', 3)] } });
    cell = sheet(rows(), 'Science 9').grid.rows[1].cells[2];
    expect(cell).toBe(assessmentCellValue(CID, 's1', quiz).text);
    expect(cell).toMatch(/^3\.0 · \d+%$/);
  });
});

describe('Rubric Levels and Feedback', () => {
  const rubric = {
    id: 'rb',
    name: 'Lab Rubric',
    criteria: [
      { id: 'c2', name: 'Analysis', tagIds: [TAG], displayOrder: 1 },
      { id: 'c1', name: 'Method', tagIds: [TAG], displayOrder: 0 },
    ],
  };
  const lab = level('Lab', { rubricId: 'rb' });

  it('gives each scored criterion its level, figure and notes, in rubric order', () => {
    seed({
      assessments: [lab],
      rubrics: [rubric],
      scores: {
        s1: [
          entry('Lab', 3, 'c1', { mod: 1, critNote: 'Label the axes.' }),
          entry('Lab', 1, 'c2', { critBeyond: 'Extra trial.' }),
        ],
        s2: [entry('Lab', 2, 'c1')],
      },
      statuses: { 's3:Lab': 'NS' },
    });
    const s = sheet(rows(), 'Rubric Levels');
    expect(s.columns.map(c => c.header)).toEqual([
      'Class',
      'Assessment',
      'Date',
      'Student',
      'Criterion',
      'Level',
      'Figure',
      'Work On',
      'Went Beyond',
    ]);
    expect(s.rows).toEqual([
      ['Science 9', 'Lab', '2026-10-10', 'Noor Ahmed', 'Method', 'Developing', '2', '', ''],
      ['Science 9', 'Lab', '2026-10-10', 'Teddy Okafor', 'Method', 'Proficient +', '3+', 'Label the axes.', ''],
      ['Science 9', 'Lab', '2026-10-10', 'Teddy Okafor', 'Analysis', 'Emerging', '1', '', 'Extra trial.'],
    ]);
  });

  it('lists overall comments, Notes for the Report and competency comments', () => {
    const quiz = level('Quiz');
    seed({
      assessments: [quiz],
      scores: {
        s1: [entry('Quiz', 3, TAG, { note: 'Clear reasoning.', reportNote: 'linked cause and effect' })],
        s2: [entry('Quiz', 2, TAG, { critNote: 'Check your units.' })],
      },
    });
    const s = sheet(rows(), 'Feedback');
    expect(s.rows).toEqual([
      ['Science 9', 'Quiz', '2026-10-10', 'Noor Ahmed', 'T1 Questioning', 'Check your units.', ''],
      ['Science 9', 'Quiz', '2026-10-10', 'Teddy Okafor', '', 'Clear reasoning.', 'linked cause and effect'],
    ]);
  });
});

describe('Observations, Reports, Questionnaires, Goals and Overrides', () => {
  it('lists observations oldest first with their type, linked work and competency', () => {
    const quiz = level('Quiz');
    seed({
      assessments: [quiz],
      obs: {
        s1: [
          {
            id: 'o2',
            text: 'Led the group.',
            sentiment: 'strength',
            date: '2026-10-12',
            created: '2026-10-12T10:00:00Z',
          },
          {
            id: 'o1',
            text: 'Left early.',
            sentiment: 'concern',
            created: '2026-10-02T10:00:00Z',
            assignmentContext: { assessmentId: 'Quiz', assessmentTitle: 'Quiz' },
            competencyId: TAG,
            level: 2,
          },
        ],
      },
    });
    const s = sheet(rows(), 'Observations');
    expect(s.rows).toEqual([
      ['2026-10-02', 'Science 9', 'Teddy Okafor', 'Concern', 'Quiz', 'T1 Questioning · 2', 'Left early.'],
      ['2026-10-12', 'Science 9', 'Teddy Okafor', 'Strength', '', '', 'Led the group.'],
    ]);
  });

  it('gives each report its comment as plain text, work habits, attendance and approval', () => {
    seed({
      config: { reportingTerms: [{ ordinal: 1, label: 'Term 1', starts_on: '2026-09-01', ends_on: '2026-11-30' }] },
      ratings: {
        s1: {
          'term-1': {
            narrative: '<p>Teddy asks <b>good</b> questions.</p><p>Next: show the work.</p>',
            habits: { completes: 4, ready: 2, others: 9 },
            absences: 3,
            lates: 1,
            approvedAt: '2026-11-20T00:00:00Z',
          },
          'term-2': { narrative: '' },
        },
      },
    });
    const s = sheet(rows(), 'Reports');
    expect(s.rows).toEqual([
      [
        'Science 9',
        'Term 1',
        'Teddy Okafor',
        'Teddy asks good questions.\nNext: show the work.',
        'Completes Work: Consistently; Comes Ready, Uses Class Time: Sometimes',
        3,
        1,
        'Yes',
      ],
    ]);
  });

  it('writes each questionnaire answer on its own row', () => {
    seed({});
    const entries = (cid, sid) =>
      sid === 's2'
        ? [
            {
              title: 'About Me',
              at: '2026-09-15T12:00:00Z',
              items: [
                { q: { prompt: 'What should I call you?' }, v: { text: 'Noor' } },
                { q: { prompt: 'Skipped' }, v: null },
                { q: { prompt: 'Pick any' }, v: { json: ['Reading', 'Art'] } },
                { q: { prompt: 'Where are you?' }, v: { json: { levels: { COM: 3 }, why: { COM: 'I speak up.' } } } },
              ],
            },
          ]
        : [];
    const s = sheet(rows({ entries }), 'Reflections');
    expect(s.rows).toEqual([
      ['Science 9', 'Noor Ahmed', 'About Me', '2026-09-15', 'What should I call you?', 'Noor'],
      ['Science 9', 'Noor Ahmed', 'About Me', '2026-09-15', 'Pick any', 'Reading, Art'],
      ['Science 9', 'Noor Ahmed', 'About Me', '2026-09-15', 'Where are you?', 'Communicating: 3 (I speak up.)'],
    ]);
    expect(sheet(rows(), 'Reflections')).toBeUndefined();
  });

  it('lists goals, reflections and grade overrides by competency area', () => {
    seed({
      goals: { s1: { sec1: 'Ask one question a day.', sec9: '  ' } },
      goalDates: { s1: { sec1: '2026-10-03T08:00:00Z' } },
      reflections: {
        s3: { sec1: { confidence: 3, text: 'Getting better at predicting.', date: '2026-10-30T08:00:00Z' } },
      },
      overrides: { s1: { sec1: { level: 3, calculated: 2.4, reason: 'Oral evidence in class.', date: '2026-11-02' } } },
    });
    const sheets = rows();
    expect(sheet(sheets, 'Goals & Reflections').rows).toEqual([
      ['Science 9', 'Teddy Okafor', '2026-10-03', 'Goal', 'Questioning', 'Ask one question a day.', ''],
      ['Science 9', 'Sam Zhou', '2026-10-30', 'Reflection', 'Questioning', 'Getting better at predicting.', 3],
    ]);
    expect(sheet(sheets, 'Grade Overrides').rows).toEqual([
      [
        'Science 9',
        'Teddy Okafor',
        'Questioning',
        formatLevel(CID, 3, ''),
        formatLevel(CID, 2.4, ''),
        'Oral evidence in class.',
        '2026-11-02',
      ],
    ]);
  });
});

describe('the export stays complete', () => {
  // Per-class readers in the data files (shared/data.ts and shared/data-*.js)
  // that the export leaves out, and why. A new `function getX(cid…)` in any of them must be used by export-all.js or
  // added here with its reason, so nothing a teacher wrote goes missing.
  const LEFT_OUT = {
    getAllTags: 'the learning map, not student data',
    getAssignedAssessments: 'getAssessments without its Drafts; the export reads getAssessments, Drafts included',
    getAssignmentStatus: 'read through getAssignmentStatuses',
    getAssignmentObs: 'a subset of getAllQuickObs',
    getCategories: 'read through getAssessmentCategoryName',
    getCategoryById: 'read through getAssessmentCategoryName',
    getCategoryDraft: 'category edits not yet saved, kept on this device until they are; not a record',
    getCompetencyGroupById: 'the learning map, not student data',
    getCompetencyGroups: 'the learning map, not student data',
    getCoreSelf: 'Core Competency steps entered from reflection sheets; shown on the Dashboard only',
    getCardsWorkUntil: 'the last day the class’s student cards open; a class setting, not student data',
    getCourseConfig: 'class settings, not student data',
    getCourseFeedbackOptions: 'two class switches (Reflect on Feedback, Show My Learning), not student data',
    getStudentPageOptions: 'per-student Student Page settings (Show Overall Grade, Page Paused), not a record',
    getCustomTags: 'observation tag names, not student data',
    getDibelsScore: 'read through assessmentCellValue (the reading level)',
    getDibelsScores: 'read through assessmentCellValue (the reading level)',
    getFlags: 'the roster flag is a working marker, not a record',
    getGradeReturn: 'read through getGradeReturns',
    getGradeReturns: 'which grades are drafts; the export shows all work, as the teacher sees it (build plan 1.3)',
    getGradingScale: 'class settings, not student data',
    getGroupedSections: 'the learning map, not student data',
    getLearningMap: 'the learning map, not student data',
    getModuleById: 'the learning map, not student data',
    getModules: 'the learning map, not student data',
    getNotes: 'legacy; nothing in the app writes it',
    getPointsScore: 'read through assessmentCellValue',
    getQuickObs: 'read through getAllQuickObs',
    getQuickObsByDim: 'a subset of getAllQuickObs',
    // Follow-ups (docs/DECISIONS.md, "Observation follow-ups"): teacher-only
    // notes under an observation, never sent anywhere; the class backup keeps them.
    getObservationFollowUps: 'teacher-only follow-ups; Download Class Backup keeps them',
    getOpenConcerns: 'a subset of getAllQuickObs',
    getRemovedSections: 'the learning map, not student data',
    getReportConfig: 'report layout settings, not student data',
    getRubricById: 'read through _assessmentRubric',
    getRubricCheckIds: 'Advanced Rubric ticks; the level they suggest is on Rubric Levels',
    getRubricChecks: 'Advanced Rubric ticks; the level they suggest is on Rubric Levels',
    getRubricPrint: 'a log of what was printed',
    getRubricPrints: 'a log of what was printed',
    getRubrics: 'read through _assessmentRubric',
    getScores: 'read through assessmentCellValue, getScoreComment and getTagComment',
    getSectionForTag: 'the learning map, not student data',
    getStudentAssignmentFeedback: 'a subset of getAllQuickObs',
    getStudentProfileSummaries: 'a cache of the roster',
    getStudentQuickObs: 'a subset of getAllQuickObs',
    getStudentTermRating: 'read through getTermRatings',
    getSubjects: 'the learning map, not student data',
    getCompletionMark: 'read through assessmentCellValue',
    // Student work (S5-F5): photos of student work are not in this file (Q22).
    getCourseSubmissions: 'student work, kept out with its photos',
    getStudentSubmission: 'student work, kept out with its photos',
    getAssessmentStudentWork: 'student work settings, kept out with the photos',
    getStudentWork: 'the student page’s view of student work',
    // Group work (S12-T1): student work read by group, kept out with its photos.
    getStudentWorkGroup: 'the group on the assessment, already in the class file',
    getGroupSubmissions: 'student work, kept out with its photos',
    getGroupWorkFiles: 'student work, kept out with its photos',
    getStudentGroupWork: 'the student page’s view of group work',
    // Mark Up (S9): drawing data over the photos, kept out with them.
    getPageMarkup: 'Mark Up on a page of student work, kept out with the photos',
    // Write Your Work: comments on a student's typed work, kept out with it as Mark Up is.
    getWritingComments: 'comments on student writing, kept out with the work as Mark Up is',
    getAssessmentMarkup: 'Mark Up on student work, kept out with the photos',
    getStudentMarkup: 'the student page’s view of Mark Up',
    getStudentMarkCounts: 'the student page’s count of Mark Up notes',
    // Reflect on Feedback (S10): Demo Mode only until S10-W1; kept out with student work.
    getReflectOnFeedback: 'a class switch, not student data',
    getCourseFeedback: 'reflections on student work, Demo Mode only for now',
    getQuestionsWaiting: 'a subset of getCourseFeedback',
    getStudentReflections: 'a subset of getCourseFeedback',
    getStudentLastPlan: 'a subset of getCourseFeedback',
    getStudentFeedback: 'the student page’s view of its own feedback',
    // Revisions (S11): Demo Mode only until S11-W1; kept out with student work.
    getRevisionRequest: 'a revision request on student work, Demo Mode only for now',
    getStudentRevision: 'the student page’s view of its own revision',
    getSubmissionVersions: 'student work, kept out with its photos',
    getRevisionFirstCell: 'the first version’s result, read through assessmentCellValue',
    // Bulletins (B1g): the bulletins and who has seen them are on the Bulletins sheets.
    getBulletinsMeta: 'how many students can open the page, for the Seen line; not a record',
    getBulletinPage: 'a page of a bulletin’s file, kept out as a handout’s pages are',
    getReturnedBulletins: 'drafts this device could not post, kept to write again; never posted',
    // Quizzes (Q6): on the Quizzes and Quiz Answers sheets, read from the server for the file.
    getQuiz: 'the held copy of loadQuiz, which the export reads',
    getQuizTries: 'the held copy of loadQuizTries, which the export reads',
  };

  it('uses every per-class reader in the data files, or says why not', () => {
    const data = dataFiles()
      .map(f => appSource(resolve(root, f)))
      .join('\n');
    const readers = [...data.matchAll(/^function (get\w+)\(\s*cid\b/gm)].map(m => m[1]);
    expect(readers.length).toBeGreaterThan(40);
    const used = readers.filter(name => new RegExp('\\b' + name + '\\(').test(SOURCE));
    const missing = readers.filter(name => !used.includes(name) && !LEFT_OUT[name]);
    expect(missing).toEqual([]);
    // A reader that is used, or gone, comes off the list.
    const stale = Object.keys(LEFT_OUT).filter(name => !readers.includes(name) || used.includes(name));
    expect(stale).toEqual([]);
  });
});

describe('photos of student work (S8-F2)', () => {
  const NOTE = 'Photos of student work are not in this file.';

  function withSendWork(on, fn) {
    const wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    try {
      saveDemoStudentWork(CID, { course: { send_work: on } });
      return fn();
    } finally {
      window.isDemoMode = wasDemo;
    }
  }

  it('says on Contents that photos are not in the file, for a class with its student page and Send Work on (Settings E8)', () => {
    seed({ config: { student_page_enabled: true } });
    withSendWork(true, () => expect(sheet(rows(), 'Contents').notes).toContain(NOTE));
  });

  it('says nothing new while either is off', () => {
    seed();
    expect(sheet(rows(), 'Contents').notes).not.toContain(NOTE);
    withSendWork(true, () => expect(sheet(rows(), 'Contents').notes).not.toContain(NOTE));
    seed({ config: { student_page_enabled: true } });
    withSendWork(false, () => expect(sheet(rows(), 'Contents').notes).not.toContain(NOTE));
  });

  it('puts nothing of the work sent in the file: no page, no note, no file name (Settings E8)', () => {
    const wasDemo = window.isDemoMode;
    window.isDemoMode = () => true;
    try {
      seed({ config: { student_page_enabled: true }, assessments: [level('a1')] });
      saveDemoStudentWork(CID, {
        course: { send_work: true },
        assessments: [{ id: 'a1', students_send: 'photos' }],
        submissions: [
          {
            id: 'sub-1',
            assessment_id: 'a1',
            enrollment_id: 's1',
            state: 'sent',
            sent_by: 'student',
            note: 'ZZSENT my note',
            sent_at: '2026-10-11T16:00:00.000Z',
            files: [
              { id: 'f1', page: 1, path: 'zz-page.jpg', thumb_path: 'zz-page-thumb.jpg', sha256: 'ab'.repeat(32) },
            ],
          },
        ],
      });
      expect(getCourseSubmissions(CID).submissions).toHaveLength(1);
      const out = JSON.stringify(rows());
      ['ZZSENT', 'zz-page', 'sub-1', 'ab'.repeat(32)].forEach(v => expect(out).not.toContain(v));
    } finally {
      window.isDemoMode = wasDemo;
    }
  });
});

describe('Handouts and Links', () => {
  it('names each kind, a handout file by its kind, name and size (Handout files, 2026111706; Settings E5)', () => {
    seed({ assessments: [level('Lesson')] });
    const was = globalThis.getAssessmentResources;
    globalThis.getAssessmentResources = () => [
      { id: 'r1', kind: 'pdf', title: 'Lab Sheet', pageCount: 2 },
      { id: 'r2', kind: 'link', title: 'Density', url: 'https://example.org/d' },
      { id: 'r3', kind: 'html', title: 'Lesson 1.1 Practice', bytes: 52000 },
      { id: 'r4', kind: 'txt', title: 'Notes', bytes: 300 },
      { id: 'r5', kind: 'epub', title: 'The Novel', bytes: 3 * 1024 * 1024 },
    ];
    try {
      const s = sheet(rows(), 'Handouts and Links');
      expect(s.rows.map(r => r.slice(2))).toEqual([
        ['Handout', 'Lab Sheet', '2 pages'],
        ['Link', 'Density', 'https://example.org/d'],
        ['Web Page', 'Lesson 1.1 Practice', '51 KB'],
        ['Text File', 'Notes', '1 KB'],
        ['EPUB', 'The Novel', '3 MB'],
      ]);
    } finally {
      globalThis.getAssessmentResources = was;
    }
  });
});

describe('Bulletins (B1g)', () => {
  const B = (id, over) =>
    Object.assign(
      {
        id,
        kind: 'announcement',
        body: 'Words ' + id,
        link_url: null,
        link_title: null,
        pinned: false,
        visible: true,
        posted_at: '2026-11-10T16:00:00Z',
        files: [],
        seen: 0,
        can_see: 3,
      },
      over,
    );
  const real = {};
  const stand = (list, offered = true) => {
    for (const k of ['getBulletins', 'bulletinsOffered']) real[k] = globalThis[k];
    globalThis.getBulletins = () => list;
    globalThis.bulletinsOffered = () => offered;
  };
  afterEach(() => {
    for (const k of Object.keys(real)) globalThis[k] = real[k];
  });

  it('one row per bulletin posted, oldest first: posted, kind, words, link, files, pinned, Seen by N of M (Settings E5)', () => {
    seed({ assessments: [level('Lab')] });
    stand([
      B('b2', {
        kind: 'reminder',
        posted_at: '2026-11-12T16:00:00Z',
        link_url: 'https://example.org/lab',
        link_title: 'Lab Safety',
        pinned: true,
        files: [{ title: 'Lab Sheet' }, { title: 'Photo' }],
        seen: 2,
      }),
      B('b1', { seen: 3, link_url: 'https://example.org/x' }),
      B('w', { visible: false, posted_at: null }),
    ]);
    const s = sheet(rows(), 'Bulletins');
    expect(s.columns.map(c => c.header)).toEqual([
      'Class',
      'Posted',
      'Kind',
      'Words',
      'Link',
      'Files',
      'Pinned',
      'Seen By',
    ]);
    expect(s.rows).toEqual([
      ['Science 9', '2026-11-10', 'Announcement', 'Words b1', 'https://example.org/x', '', '', '3 of 3'],
      [
        'Science 9',
        '2026-11-12',
        'Reminder',
        'Words b2',
        'Lab Safety (https://example.org/lab)',
        'Lab Sheet; Photo',
        'Yes',
        '2 of 3',
      ],
    ]);
    // Who saw it is a sheet of its own, only with the server's answer.
    expect(sheet(rows(), 'Bulletins Seen')).toBeUndefined();
  });

  it('one row per student who saw it or reacted, in class-list order, with the reaction as the student pressed it (Settings E5)', () => {
    seed({ assessments: [level('Lab')] });
    stand([B('b1', { seen: 2 })]);
    const who = {
      ok: true,
      seen: ['s1', 's3'],
      not_seen: ['s2'],
      reactions: { thumbs_up: ['s3'], heart: [], question: ['s1'] },
    };
    const s = sheet(rows({ bulletinSeen: (cid, id) => (cid === CID && id === 'b1' ? who : null) }), 'Bulletins Seen');
    expect(s.columns.map(c => c.header)).toEqual(['Class', 'Posted', 'Bulletin', 'Student', 'Seen', 'Reaction']);
    expect(s.rows).toEqual([
      ['Science 9', '2026-11-10', 'Words b1', 'Teddy Okafor', 'Yes', 'Question Mark'],
      ['Science 9', '2026-11-10', 'Words b1', 'Sam Zhou', 'Yes', 'Thumbs Up'],
    ]);
    // A read that failed lists no student; the bulletin is still there.
    const failed = rows({ bulletinSeen: () => ({ ok: false, seen: ['s1'], reactions: {} }) });
    expect(sheet(failed, 'Bulletins Seen')).toBeUndefined();
    expect(sheet(failed, 'Bulletins').rows).toHaveLength(1);
  });

  it('a class that offers no Bulletins (its server has none yet) has no sheet, and nothing is asked', () => {
    seed({ assessments: [level('Lab')] });
    stand([B('b1')], false);
    let asked = 0;
    const out = rows({ bulletinSeen: () => (asked++, null) });
    expect(sheet(out, 'Bulletins')).toBeUndefined();
    expect(sheet(out, 'Bulletins Seen')).toBeUndefined();
    expect(asked).toBe(0);
  });
});

describe('Quizzes (Q6)', () => {
  const reply = {
    quiz: { assessment_id: 'Lab', tries: 1 },
    questions: [
      {
        id: 'q1',
        position: 1,
        kind: 'choice',
        prompt: 'Which is a producer?',
        choices: [
          { id: 'c1', text: 'Grass' },
          { id: 'c2', text: 'Hawk' },
        ],
        multiple: false,
        points: 1,
        tag_id: TAG,
        key: { answer: ['c1'], tolerance: null, why: 'Grass makes its own food.' },
      },
      {
        id: 'q2',
        position: 2,
        kind: 'text',
        prompt: 'Explain why.',
        choices: null,
        multiple: false,
        points: 2,
        tag_id: null,
        key: { answer: null, tolerance: null, why: null },
      },
    ],
    archived: [],
  };
  const tries = {
    students: [
      {
        enrollment_id: 's1',
        sent: 1,
        tries: [
          {
            attempt_id: 'a1',
            try: 1,
            started_at: '2026-11-10T16:00:00Z',
            sent_at: '2026-11-10T16:20:00Z',
            marked: {
              earned: 2,
              possible: 3,
              questions: { q1: { earned: 1, result: 'right' }, q2: { earned: 1, result: 'partly' } },
            },
            answers: [
              { question_id: 'q1', answer: ['c1'], given_points: null, note: null },
              { question_id: 'q2', answer: 'Plants need light', given_points: 1, note: 'Good start' },
            ],
          },
        ],
      },
    ],
  };
  const real = globalThis.quizzesOffered;
  afterEach(() => {
    globalThis.quizzesOffered = real;
  });

  it('lists each question with its right answer, and each answer sent with what was confirmed (Settings E5)', () => {
    seed({ assessments: [level('Lab')] });
    globalThis.quizzesOffered = () => true;
    const out = rows({ quizzes: (cid, aid) => (aid === 'Lab' ? { quiz: reply, tries } : null) });
    const q = sheet(out, 'Quizzes');
    expect(q.rows[0].slice(0, 9)).toEqual([
      'Science 9',
      'Lab',
      1,
      'Choice',
      'Which is a producer?',
      'Grass; Hawk',
      1,
      'T1 Questioning',
      'Grass',
    ]);
    expect(q.rows[0][10]).toBe('Grass makes its own food.');
    expect(q.rows[1][7]).toBe('Counts Toward No Competency');
    const a = sheet(out, 'Quiz Answers');
    expect(a.rows.map(r => r.slice(2))).toEqual([
      ['Teddy Okafor', 1, '2026-11-10', '2026-11-10', 1, 'Which is a producer?', 'Grass', 1, 'Right', '', '2 of 3'],
      [
        'Teddy Okafor',
        1,
        '2026-11-10',
        '2026-11-10',
        2,
        'Explain why.',
        'Plants need light',
        1,
        'Partly Right',
        'Good start',
        '2 of 3',
      ],
    ]);
  });

  it('has no sheet where the class offers no quizzes or the piece has none', () => {
    seed({ assessments: [level('Lab')] });
    let asked = 0;
    globalThis.quizzesOffered = () => false;
    const off = rows({ quizzes: () => (asked++, { quiz: reply, tries }) });
    expect(sheet(off, 'Quizzes')).toBeUndefined();
    expect(asked).toBe(0);
    globalThis.quizzesOffered = () => true;
    expect(sheet(rows({ quizzes: () => null }), 'Quizzes')).toBeUndefined();
    expect(sheet(rows(), 'Quiz Answers')).toBeUndefined();
  });
});
