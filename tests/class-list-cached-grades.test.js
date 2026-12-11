/**
 * The server's class list (_takeBootstrap) leaves no grade worked out under
 * this device's old class settings.
 *
 * On start-up the saved class list and class are drawn first, so grades are
 * worked out and kept (shared/calc.js) under the settings this device last
 * had. The server's list comes next and may carry a calculation method or
 * grade level changed on another computer. Its redraw read the kept grades,
 * so the old settings' grades stayed on screen.
 */
import './setup.js';
import { beforeEach, describe, expect, it } from 'vitest';

const CID = 'c-class-list-grades';
const SID = 'st1';
const ROW = {
  id: CID,
  name: 'Science 9',
  grade_level: '9',
  grading_system: 'both',
  calc_method: 'average',
  decay_weight: 0.65,
};

function seed() {
  localStorage.clear();
  saveCourses({
    [CID]: { id: CID, name: 'Science 9', gradeLevel: '9', gradingSystem: 'both', calcMethod: 'average' },
  });
  _cache.courseConfigs[CID] = {};
  _cache.categories[CID] = [];
  _cache.students[CID] = [{ id: SID, firstName: 'Ana', lastName: 'Lee' }];
  _cache.learningMaps[CID] = {
    subjects: [],
    sections: [{ id: 'sec1', name: 'Questioning', tags: [{ id: 't1', label: 'Questioning' }] }],
    _customized: true,
    _version: 1,
  };
  _cache.assessments[CID] = ['2026-10-01', '2026-10-08', '2026-10-15'].map((date, i) => ({
    id: 'a' + i,
    title: 'Lab ' + i,
    tagIds: ['t1'],
    date: date,
  }));
  _cache.scores[CID] = {
    [SID]: [2, 2, 4].map((score, i) => ({ assessmentId: 'a' + i, tagId: 't1', score: score, type: 'summative' })),
  };
  _cache.statuses[CID] = {};
  clearProfCache();
}

const shown = () => studentGradeSummary(CID, SID).text;

describe('the server’s class list after the saved one was drawn', () => {
  beforeEach(seed);

  it.each([
    ['a calculation method', { calc_method: 'mostRecent' }],
    ['a grade level (the course % rounds to a whole number in grades 10–12)', { grade_level: '11' }],
  ])('changed on another computer: %s shows at once', (_, change) => {
    const drawn = shown();
    _takeBootstrap({ teacher: { id: 't1' }, courseRows: [Object.assign({}, ROW, change)] });
    const read = shown();
    clearProfCache();
    expect(shown()).not.toBe(drawn);
    expect(read).toBe(shown());
  });
});
