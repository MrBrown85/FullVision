/**
 * The CSV export's folder, competency and Overall columns read as the class
 * shows its grades (CLAUDE.md rule 3). They printed every level with two
 * decimals, "2.67", in every grading style, Letter included.
 */
import { appScript } from './helpers/app-source.js';
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runInThisContext } from 'vm';

const CID = 'c-csv-grades';
const SID = 'st1';

function seed(gradingSystem) {
  saveCourses({ [CID]: { id: CID, name: 'Science 9', gradeLevel: '9', gradingSystem } });
  _cache.courseConfigs[CID] = {};
  _cache.categories[CID] = [];
  _cache.students[CID] = [{ id: SID, firstName: 'Ana', lastName: 'Lee' }];
  _cache.learningMaps[CID] = {
    subjects: [],
    competencyGroups: [{ id: 'g1', name: 'Inquiry', sortOrder: 0 }],
    sections: [
      { id: 'sec1', name: 'Questioning', groupId: 'g1', tags: [{ id: 't1', label: 'Questioning' }] },
      { id: 'sec2', name: 'Planning', groupId: 'g1', tags: [{ id: 't2', label: 'Planning' }] },
    ],
    _customized: true,
    _version: 1,
  };
  _cache.assessments[CID] = [{ id: 'a1', title: 'Lab', tagIds: ['t1', 't2'], date: '2026-10-01' }];
  _cache.scores[CID] = {
    [SID]: [
      { assessmentId: 'a1', tagId: 't1', score: 3, type: 'summative' },
      { assessmentId: 'a1', tagId: 't2', score: 2, type: 'summative' },
    ],
  };
  _cache.statuses[CID] = {};
  clearProfCache();
}

describe('the CSV export’s grade columns', () => {
  const real = {
    Blob: globalThis.Blob,
    create: URL.createObjectURL,
    revoke: URL.revokeObjectURL,
    element: document.createElement,
  };
  let csv;

  beforeEach(() => {
    localStorage.clear();
    globalThis.Blob = function (parts) {
      csv = parts.join('');
    };
    URL.createObjectURL = () => 'blob:csv';
    URL.revokeObjectURL = () => {};
    document.createElement = tag => Object.assign(real.element.call(document, tag), { click() {} });
    runInThisContext(appScript('teacher/gradebook-csv.js'), { filename: 'teacher/gradebook-csv.js' });
  });
  afterEach(() => {
    globalThis.Blob = real.Blob;
    URL.createObjectURL = real.create;
    URL.revokeObjectURL = real.revoke;
    document.createElement = real.element;
  });

  function exported() {
    GradebookCsv.configure(CID, {
      _getStudentLetterData: (cid, sid) => getCourseLetterData(cid, sid) || { Q: null, R: null, S: null },
      _getDisplayedFinalPercent: () => null,
      _csvAverageText: () => '',
    });
    GradebookCsv.exportScoresCSV();
    const [head, row] = csv.split('\n').map(l => l.slice(1, -1).split('","'));
    return Object.fromEntries(head.map((h, i) => [h, row[i]]));
  }

  it.each([
    ['proficiency', { 'Inquiry (Group Avg)': '2.5', Questioning: '3.0', Planning: '2.0', Overall: '2.5' }],
    ['letter', { 'Inquiry (Group Avg)': '63%', Questioning: '75%', Planning: '50%', Overall: 'C 62.5%' }],
    [
      'both',
      {
        'Inquiry (Group Avg)': '2.5 · 63%',
        Questioning: '3.0 · 75%',
        Planning: '2.0 · 50%',
        Overall: '2.5 · C 62.5%',
      },
    ],
  ])('a %s class: as the class shows them', (style, expected) => {
    seed(style);
    const row = exported();
    Object.keys(expected).forEach(col => expect(row[col], col).toBe(expected[col]));
    expect(row.Overall).toBe(studentGradeSummary(CID, SID).text);
    expect(row.Questioning).toBe(formatLevel(CID, getSectionProficiency(CID, SID, 'sec1')));
  });
});
