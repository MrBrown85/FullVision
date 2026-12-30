/** Tests of the old computer app (teacher/), from tests/class.test.js. They go with it. */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('class-insights', () => {
  /**
   * The dashboard's class insights (teacher/dash-insights.ts) and the calc.js
   * helpers behind them: how many students sit at each proficiency on a
   * competency, Missing and Late, and the class average's
   * change since the term before.
   */

  const CID = 'course-insights';
  const STUDENTS = [
    { id: 's1', firstName: 'Raj', lastName: 'Venkatesh' },
    { id: 's2', firstName: 'Sam', lastName: 'Blackwood' },
    { id: 's3', firstName: 'Noor', lastName: 'Al-Rashid' },
    { id: 's4', firstName: 'Ethan', lastName: 'Dubois' },
  ];
  const SECTIONS = [
    { id: 'q', name: 'Questioning and Predicting', shortName: 'Questioning', color: '#00f', tags: [{ id: 'tq' }] },
    { id: 'p', name: 'Processing', shortName: 'Processing', color: '#0f0', tags: [{ id: 'tp' }] },
    { id: 'c', name: 'Communicating', shortName: 'Communicating', color: '#f00', tags: [{ id: 'tc' }] },
  ];
  // Each student's proficiency on each competency; 0 is not scored.
  const PROF = {
    s1: { q: 2, p: 1, c: 2 },
    s2: { q: 2, p: 2, c: 2.3 },
    s3: { q: 4, p: 3.6, c: 4 },
    s4: { q: 3, p: 2, c: 0 },
  };

  const STUBBED = [
    'getSectionProficiency',
    'getGroupProficiency',
    'getGroupedSections',
    'getSections',
    'getSectionEvidenceCount',
    'getAssessments',
    'getAssignmentStatus',
    'assessmentCellValue',
  ];
  let saved;
  let evidence;

  beforeEach(() => {
    saved = {};
    STUBBED.forEach(name => {
      saved[name] = globalThis[name];
    });
    evidence = 3;
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency' };
    globalThis.getSectionProficiency = (cid, sid, secId) => (PROF[sid] && PROF[sid][secId]) || 0;
    globalThis.getGroupedSections = () => ({ groups: [], ungrouped: SECTIONS });
    globalThis.getSections = () => SECTIONS;
    globalThis.getSectionEvidenceCount = () => evidence;
  });

  afterEach(() => {
    STUBBED.forEach(name => {
      globalThis[name] = saved[name];
    });
    delete COURSES[CID];
    setActiveTerm(CID, null);
  });

  const IDS = STUDENTS.map(s => s.id);

  describe('the Missing and Late cell', () => {
    it('says so at zero and counts each kind otherwise', () => {
      expect(DashInsights.missingGlanceHtml([], CID)).toContain('Nothing is missing or late.');
      const html = DashInsights.missingGlanceHtml([{ kind: 'ns' }, { kind: 'late' }, { kind: 'late' }], CID);
      expect(html).toContain('<b>1</b> Missing · <b>2</b> Late</span>');
      expect(html).not.toContain('Past Due');
    });

    it('opens the gradebook, whether or not anything is missing or late (plan F.8; every card is a link, Nov 26)', () => {
      const html = DashInsights.missingGlanceHtml([{ kind: 'ns' }], CID);
      expect(html).toMatch(/^<a class="dash-glance-cell dash-glance-missing" role="link" tabindex="0"/);
      expect(html).toContain('data-href="/gradebook?course=' + CID + '"');
      expect(html).not.toContain('naFilter');
      const none = DashInsights.missingGlanceHtml([], CID);
      expect(none).toMatch(/^<a class="dash-glance-cell dash-glance-missing" role="link" tabindex="0"/);
      expect(none).toContain('Nothing is missing or late.');
    });

    it('the Needs Attention card and the Who Needs Help rule are gone (Nov 25: the competency filter went with the old tile)', () => {
      ['attentionCardHtml', 'attentionModel', 'belowLists', 'readRule', 'isBelowRule'].forEach(name =>
        expect(DashInsights[name]).toBeUndefined(),
      );
    });
  });

  describe('Missing and Late', () => {
    it('lists work labelled Missing or Late in the active term, never an empty cell past its due date', () => {
      const A = [
        { id: 'a1', title: 'Lab', date: '2026-10-01', dueDate: '2026-10-05' },
        { id: 'a2', title: 'Quiz', date: '2026-10-10', dueDate: '2026-10-30' },
      ];
      globalThis.getAssessments = () => A;
      // s3 has nothing on the Lab, which is past due: not missing.
      globalThis.getAssignmentStatus = (cid, sid, aid) =>
        sid === 's1' && aid === 'a2' ? 'NS' : sid === 's2' && aid === 'a1' ? 'LATE' : null;
      const items = DashInsights.missingItems(CID, STUDENTS);
      expect(items.map(it => [it.kind, it.student.id, it.assessment.id])).toEqual([
        ['ns', 's1', 'a2'],
        ['late', 's2', 'a1'],
      ]);
    });
  });
});

describe('class-preload', () => {
  /**
   * Every class is loaded at sign-in, not only the one the teacher opens with:
   * preloadClasses loads the rest one at a time, and loadClass shares one load
   * per class. Class Settings shows a class's student count once it is in,
   * and a class picked before its data arrives shows "Loading this class…"
   * instead of an empty roster that could be edited.
   */

  const A = 'e0000000-0000-4000-8000-0000000000a1';
  const B = 'e0000000-0000-4000-8000-0000000000b2';
  const C = 'e0000000-0000-4000-8000-0000000000c3';

  var originalInit;
  var originalUse;
  var calls;
  var release;

  beforeEach(() => {
    localStorage.clear();
    ['students', 'learningMaps', 'courseConfigs'].forEach(f => {
      [A, B, C].forEach(cid => delete _cache[f][cid]);
    });
    saveCourses({
      [A]: { id: A, name: 'Humanities 8', gradingSystem: 'proficiency' },
      [B]: { id: B, name: 'Social Studies 10', gradingSystem: 'letter' },
      [C]: { id: C, name: 'Philosophy 12', gradingSystem: 'letter', archived: true },
    });
    _classLoads = {};
    _classLoads[A] = true; // the class the page opened with
    calls = [];
    release = {};
    originalInit = globalThis.initData;
    originalUse = _useSupabase;
    _useSupabase = true;
    globalThis.initData = function (cid) {
      calls.push(cid);
      return new Promise(resolve => {
        release[cid] = function () {
          _cache.students[cid] = [{ id: 's-' + cid, firstName: 'Ana', lastName: 'Lee' }];
          resolve();
        };
      });
    };
  });

  afterEach(() => {
    globalThis.initData = originalInit;
    _useSupabase = originalUse;
  });

  const tick = () => new Promise(r => setTimeout(r, 0));

  describe('Class Settings while classes load', () => {
    var main;
    var sidebar;
    var originalGetElementById;
    var originalQuery;
    beforeEach(() => {
      main = { innerHTML: '' };
      sidebar = { innerHTML: '', style: {}, removeAttribute() {} };
      originalGetElementById = document.getElementById;
      document.getElementById = function (id) {
        if (id === 'sidebar-mount') return sidebar;
        return id === 'main' ? main : originalGetElementById(id);
      };
      DashClassManager.resetState();
      DashClassManager.configure({ activeCourse: A, onRender() {}, onCourseChange() {} });
    });
    afterEach(() => {
      document.getElementById = originalGetElementById;
    });

    it('shows Loading for a class not yet in, then its count; a picked class waits for its data', async () => {
      DashClassManager.openClassManager();
      // The class list sits where the student list goes.
      expect(sidebar.innerHTML).toContain('Loading…');
      DashClassManager.handleAction('cmSelectClass', { dataset: { cid: B } });
      expect(main.innerHTML).toContain('Loading this class…');
      expect(main.innerHTML).not.toContain('data-tab="students"');
      await tick();
      expect(calls).toEqual([B]);
      release[B]();
      await tick();
      await tick();
      expect(main.innerHTML).not.toContain('Loading this class');
      expect(main.innerHTML).toContain('1 Student');
      expect(main.innerHTML).toContain('data-tab="students"');
    });
  });
});
