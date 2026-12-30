/** Tests of the old computer app (teacher/), from tests/demo-mode-no-server-calls.test.js. They go with it. */
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { assignFiles } from './helpers/assign-sources.js';

const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));

describe('Demo Mode sends nothing to Supabase', () => {
  var calls;
  var alerts;
  var originals;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('gb-demo-mode', '1');
    calls = [];
    alerts = [];
    originals = {
      getSupabase: globalThis.getSupabase,
      isDemoMode: globalThis.isDemoMode,
      alert: globalThis.alert,
      index: CURRICULUM_INDEX,
    };
    // The anon client a Demo Mode page has: every call fails as anon.
    globalThis.getSupabase = () => ({
      rpc(name) {
        calls.push(name);
        return Promise.resolve({ data: null, error: { message: 'permission denied', status: 401 } });
      },
      from(table) {
        calls.push('from:' + table);
        return { select: () => Promise.resolve({ data: [], error: null }) };
      },
      auth: { getSession: () => Promise.resolve({ data: { session: null } }) },
    });
    globalThis.isDemoMode = () => true;
    globalThis.alert = message => alerts.push(message);
    _useSupabase = false;
  });

  afterEach(() => {
    globalThis.getSupabase = originals.getSupabase;
    globalThis.isDemoMode = originals.isDemoMode;
    globalThis.alert = originals.alert;
    CURRICULUM_INDEX = originals.index;
    localStorage.clear();
    DashClassManager.resetState();
  });

  it('saves categories locally from the class manager', async () => {
    const cid = 'course-demo-cats';
    saveCourses({ [cid]: { id: cid, name: 'Science 8', gradingSystem: 'letter' } });
    _cache.assessments[cid] = [];
    adoptCategoriesFromServer(cid, [
      { id: 'd1', name: 'Labs', weight: 60, displayOrder: 0 },
      { id: 'd2', name: 'Quizzes', weight: 40, displayOrder: 1 },
    ]);
    DashClassManager.resetState();
    DashClassManager.configure({ activeCourse: cid, onRender() {}, onCourseChange() {} });
    DashClassManager.openClassManager();
    await tick();

    DashClassManager.handleAction('cmCatAdd', { dataset: {} });
    DashClassManager.handleInput({ dataset: { actionInput: 'cmCatNameLive', idx: '2' }, value: 'Homework' });
    DashClassManager.handleInput({ dataset: { actionInput: 'cmCatWeightLive', idx: '0' }, value: '50' });
    DashClassManager.handleInput({ dataset: { actionInput: 'cmCatWeightLive', idx: '1' }, value: '30' });
    DashClassManager.handleInput({ dataset: { actionInput: 'cmCatWeightLive', idx: '2' }, value: '20' });
    DashClassManager.handleAction('cmCatSave', { dataset: {} });
    await tick();

    const cats = getCategories(cid);
    expect(cats.map(c => [c.name, c.weight])).toEqual([
      ['Labs', 50],
      ['Quizzes', 30],
      ['Homework', 20],
    ]);
    expect(cats[2].id).toBeTruthy();
    expect(calls).toEqual([]);
  });

  it('creates a class with a curriculum without a sync warning', async () => {
    CURRICULUM_INDEX = {
      SCI9: {
        course_name: 'Science 9',
        subject: 'Science',
        categories: [
          {
            name: 'Questioning and Predicting',
            competencies: [{ tag: 'QAP1', short_label: 'Curiosity', raw: 'Demonstrate a sustained curiosity' }],
          },
        ],
      },
    };
    saveCourses({});
    DashClassManager.resetState();
    DashClassManager.configure({ activeCourse: null, onRender() {}, onCourseChange() {} });
    DashClassManager.openClassManager();
    DashClassManager.handleAction('cmStartCreate', { dataset: {} });
    DashClassManager.handleAction('cwToggleCourse', { dataset: { tag: 'SCI9' } });
    DashClassManager.handleAction('cwGoToStep2', { dataset: {} });
    const originalGetElementById = document.getElementById;
    document.getElementById = id => (id === 'cm-new-name' ? { value: 'Science 9 Demo' } : originalGetElementById(id));
    DashClassManager.handleAction('cwFinishCreate', { dataset: {} });
    document.getElementById = originalGetElementById;
    await tick(50);

    const cid = Object.keys(COURSES).find(id => COURSES[id].name === 'Science 9 Demo');
    expect(cid).toBeTruthy();
    expect(getSections(cid).map(s => s.tags[0].code)).toEqual(['QAP1']);
    expect(alerts).toEqual([]);
    expect(calls).toEqual([]);
  });
});

describe('Demo Mode sends nothing for Draft and Returned', () => {
  const CID = 'c-demo-held';
  let calls;
  let originals;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('gb-demo-mode', '1');
    calls = [];
    originals = { getSupabase: globalThis.getSupabase, isDemoMode: globalThis.isDemoMode, useSupabase: _useSupabase };
    globalThis.getSupabase = () => ({
      rpc(name) {
        calls.push(name);
        return Promise.resolve({ data: null, error: { message: 'permission denied', status: 401 } });
      },
      from(table) {
        calls.push('from:' + table);
        return { select: () => Promise.resolve({ data: [], error: null }) };
      },
      auth: { getSession: () => Promise.resolve({ data: { session: null } }) },
    });
    globalThis.isDemoMode = () => true;
    COURSES[CID] = { id: CID, name: 'Science 8', gradingSystem: 'proficiency', gradeLevel: '8' };
    saveStudents(CID, [{ id: 's1', firstName: 'Jordan', lastName: 'Test' }]);
    saveAssessments(CID, [{ id: 'essay', title: 'Essay', date: '2026-10-10', type: 'summative', tagIds: ['t1'] }]);
    saveScores(CID, {});
  });

  afterEach(() => {
    globalThis.getSupabase = originals.getSupabase;
    globalThis.isDemoMode = originals.isDemoMode;
    _useSupabase = originals.useSupabase;
    Object.keys(_cache).forEach(field => {
      if (_cache[field] && typeof _cache[field] === 'object') delete _cache[field][CID];
    });
    delete COURSES[CID];
    localStorage.clear();
  });

  it.each([false, true])(
    'student cards: Make and Print and marking them printed (signed in behind it: %s)',
    async signedIn => {
      _useSupabase = signedIn;
      const fetched = [];
      const realFetch = globalThis.fetch;
      const realSheet = QrSlips.printSheet;
      const printed = [];
      globalThis.fetch = async url => {
        fetched.push(String(url));
        throw new TypeError('Failed to fetch');
      };
      // The sheet itself is drawn elsewhere (tests/student-cards.test.js); here, what goes on it.
      QrSlips.printSheet = items => printed.push(items.length);
      try {
        setStudentPageSwitch(CID, true);
        expect((await listStudentCards(CID)).data).toEqual([]);
        const made = (await makeStudentCards(CID, [{ enrollment_id: 's1', replaces: null }])).data;
        expect(made.results[0].result).toBe('made');
        expect((await markStudentCardsPrinted(CID, [made.results[0].card_id])).data.printed).toBe(1);
        // A second student, and the screen's own press: it makes and prints a card, on the device.
        saveStudents(CID, getStudents(CID).concat([{ id: 's2', firstName: 'Avery', lastName: 'Test' }]));
        const realQuery = document.querySelector;
        const wasOpen = DashClassManager.classManagerOpen;
        const realDraw = DashClassManager.renderClassManager;
        document.querySelector = sel =>
          sel === '.sc-card' ? { dataset: { cid: CID } } : realQuery.call(document, sel);
        DashClassManager.classManagerOpen = true;
        DashClassManager.renderClassManager = () => {};
        const realConfirm = globalThis.showConfirm;
        // Every question is answered Yes.
        globalThis.showConfirm = (title, message, ok, style, onOk) => onOk();
        let pressed;
        try {
          StudentCards._reset();
          StudentCards.render(CID);
          await StudentCards.load(CID);
          pressed = await StudentCards.makeAndPrint(CID);
          // Print New Card, New Codes for This Class, Unlock and Unlock All: on the device too.
          await StudentCards.printNewCard(CID, 's1');
          await tick();
          StudentCards.newCodes(CID);
          await tick();
          const kept = JSON.parse(localStorage.getItem('gb-student-cards-' + CID));
          kept.forEach(c => (c.locked_at = new Date().toISOString()));
          localStorage.setItem('gb-student-cards-' + CID, JSON.stringify(kept));
          await StudentCards.load(CID);
          StudentCards.unlock(CID, kept[0].id);
          StudentCards.unlockAll(CID);
          await tick();
        } finally {
          document.querySelector = realQuery;
          DashClassManager.classManagerOpen = wasOpen;
          DashClassManager.renderClassManager = realDraw;
          globalThis.showConfirm = realConfirm;
        }
        expect(pressed).toBe(1);
        expect(printed).toEqual([1, 1, 2]);
        // Unlock and Unlock All finish after their screens' own steps: waited for, not timed (a 20 ms tick was too
        // short once on a busy CI runner, main's run of #2681).
        await vi.waitFor(() =>
          expect(JSON.parse(localStorage.getItem('gb-student-cards-' + CID)).every(c => !c.locked_at)).toBe(true),
        );
        await tick();
        expect(calls).toEqual([]);
        expect(fetched).toEqual([]);
        const kept = localStorage.getItem('gb-student-cards-' + CID);
        expect(JSON.parse(kept).length).toBe(2);
        expect(JSON.parse(kept).every(c => !!c.printed_at)).toBe(true);
        expect(kept).not.toContain(made.results[0].code);
        expect(kept).not.toMatch(/"(code|password)":/);
        // Nothing waits in an outbox either.
        expect(localStorage.getItem('fv-sync-queue-v1')).toBe(null);
      } finally {
        globalThis.fetch = realFetch;
        QrSlips.printSheet = realSheet;
        StudentCards._reset();
      }
    },
  );

  it('Mark Up and the Assignments page name no server function', () => {
    const markup = readFileSync(new URL('../teacher/markup.ts', import.meta.url), 'utf-8');
    expect(markup).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|_writeRpc|\.rpc\(|getSupabase/);
    // The Assignments page is teacher/page-assignments.ts and the teacher/assign-*.ts cut from it.
    assignFiles().forEach(file => {
      const src = readFileSync(new URL('../' + file, import.meta.url), 'utf-8');
      expect(src, file).not.toMatch(/['"`](return_grades|list_course_grade_returns|course_draft_count)['"`]\s*,/);
      expect(src, file).not.toMatch(/rpc:\s*['"`](return_grades|list_course_grade_returns|course_draft_count)/);
    });
  });
});
