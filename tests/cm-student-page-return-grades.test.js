/**
 * Class Settings › Student Page: Return Grades (S1-F4,
 * docs/plans/student-page-build-plan.md; board "Teacher: Class Settings,
 * Student Page").
 *
 * - Every class has the tab; Return Grades is on it only while the class's
 *   student page is on (the switch). A signed-in teacher's switch is the
 *   server's (S0-W1): the two settings on the device alone show the switch
 *   off and send nothing. Once the
 *   server has said the page is on, a choice is asked of the server (the
 *   count of grades waiting, or the change itself) before it shows.
 * - Each choice is saved through saveCourseConfig and read back.
 * - A class with no choice made is offered When I Return Them first, and
 *   opening the tab saves nothing.
 * - Leaving When I Return Them with grades waiting asks first; Return and
 *   Change returns every one and saves, Cancel changes nothing. With none
 *   waiting there is no question.
 * - With the switch off, Class Settings draws the switch alone on the tab,
 *   saves nothing and sends nothing.
 */
import { appSource } from './helpers/app-source.js';
import './setup.js';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { U, signIn, seedClass, clearClass, settle, serverSaysStudentPageOn } from './helpers/pin-save-paths.js';

const CID = 'c-sp';
const OTHER = 'c-other';
const SIX = ['details', 'students', 'questionnaires', 'grading', 'terms', 'competencies'];
const SEVEN = ['details', 'students', 'questionnaires', 'student-page', 'grading', 'terms', 'competencies'];
const HELD = { student_page_enabled: true, return_grades: 'on_return' };

const STUDENTS = ['s1', 's2', 's3', 's4'].map((id, i) => ({
  id,
  firstName: ['Jordan', 'Avery', 'Noor', 'Lena'][i],
  lastName: 'Test',
}));
const ASSESSMENTS = ['essay', 'lab', 'talk'].map((id, i) => ({
  id,
  title: ['Essay', 'Lab', 'Talk'][i],
  date: '2026-10-1' + i,
  type: 'summative',
  tagIds: ['t1'],
}));

describe('Class Settings › Student Page: Return Grades', () => {
  var mounts;
  var confirms;
  var original;

  function seed(cid, config) {
    clearClass(cid);
    seedClass(cid, {
      students: STUDENTS,
      assessments: ASSESSMENTS.map(a => structuredClone(a)),
      courseConfigs: config || {},
    });
  }
  function open(tab, cid) {
    DashClassManager.resetState();
    DashClassManager.configure({ activeCourse: cid || CID, onRender() {}, onCourseChange() {} });
    DashClassManager.openClassManager(tab || 'student-page');
  }
  const html = () => mounts.main.innerHTML;
  const tabIds = () => [...html().matchAll(/data-action="cmSetTab" data-tab="([^"]+)"/g)].map(m => m[1]);
  const activeTab = () => (html().match(/class="cm-tab active"[^>]*data-tab="([^"]+)"/) || [])[1] || null;
  // The Return Grades buttons as drawn: [{ value, label, checked }], in order.
  function choices() {
    var re =
      /<button type="button" class="seg-btn cm-seg-btn(?: active)?" id="sp-return-(\w+)" role="radio" aria-checked="(true|false)" data-action="spReturnGrades" data-value="(\w+)">([^<]+)<\/button>/g;
    return [...html().matchAll(re)].map(m => ({ value: m[3], label: m[4], checked: m[2] === 'true', id: m[1] }));
  }
  const checked = () =>
    choices()
      .filter(c => c.checked)
      .map(c => c.value);
  // A click on a choice, as the page's click handler hands it over.
  function choose(value, cid) {
    var card = { dataset: { cid: cid || CID } };
    var el = { tagName: 'BUTTON', dataset: { value: value }, closest: sel => (sel === '[data-cid]' ? card : null) };
    return DashClassManager.handleAction('spReturnGrades', el);
  }
  const level = (sid, aid, value) => Grader.setLevel(CID, sid, aid, 't1', value, 0);
  const stored = (key, cid) => localStorage.getItem('gb-' + key + '-' + (cid || CID));
  const drafts = () => {
    var n = 0;
    var rows = getGradeReturns(CID);
    Object.keys(rows).forEach(aid =>
      Object.keys(rows[aid]).forEach(sid => {
        if (rows[aid][sid].is_draft) n++;
      }),
    );
    return n;
  };

  beforeEach(() => {
    localStorage.clear();
    mounts = {
      main: { innerHTML: '' },
      'sidebar-mount': { innerHTML: '', style: {}, removeAttribute() {} },
      'page-toolbar-mount': { innerHTML: '' },
    };
    confirms = [];
    original = {
      getElementById: document.getElementById,
      setUrl: Router.setUrl,
      pathname: location.pathname,
      showConfirm: globalThis.showConfirm,
      useSupabase: _useSupabase,
      module: globalThis.CmStudentPage,
    };
    document.getElementById = id => mounts[id] || original.getElementById(id);
    Router.setUrl = () => {};
    location.pathname = '/dashboard';
    globalThis.showConfirm = (title, message, okLabel, okStyle, onConfirm) =>
      confirms.push({ title, message, okLabel, okStyle, onConfirm });
    _useSupabase = false;
    seed(CID, HELD);
    seed(OTHER, {});
  });

  afterEach(() => {
    DashClassManager.resetState();
    document.getElementById = original.getElementById;
    Router.setUrl = original.setUrl;
    location.pathname = original.pathname;
    globalThis.showConfirm = original.showConfirm;
    globalThis.CmStudentPage = original.module;
    _useSupabase = original.useSupabase;
    clearClass(CID);
    clearClass(OTHER);
    clearClass(U(1));
  });

  describe('which classes have the tab', () => {
    it('a class with its student page on has it, between Questionnaires and Grading', () => {
      expect(CmStudentPage.isShown(CID)).toBe(true);
      open();
      expect(tabIds()).toEqual(SEVEN);
      expect(activeTab()).toBe('student-page');
      expect(html()).toContain('<div class="cm-section sp-card" data-cid="' + CID + '">');
    });

    it('a class with it off has it too, with the switch alone: no Return Grades', () => {
      expect(CmStudentPage.isShown(OTHER)).toBe(true);
      expect(CmStudentPage.isShown(undefined)).toBe(false);
      expect(CmStudentPage.isShown('no-such-class')).toBe(false);
      open('student-page', OTHER);
      expect(tabIds()).toEqual(SEVEN);
      expect(activeTab()).toBe('student-page');
      expect(html()).toContain('id="sp-build-switch"');
      expect(html()).not.toContain('sp-card');
      expect(html()).not.toContain('Return Grades');
      // A choice made earlier does not bring Return Grades with the switch off.
      seed(OTHER, { return_grades: 'on_return' });
      expect(CmStudentPage.render(OTHER)).not.toContain('sp-card');
      // Nor does anything but true.
      seed(OTHER, { student_page_enabled: 'yes', return_grades: 'on_return' });
      expect(CmStudentPage.render(OTHER)).not.toContain('sp-card');
    });

    it('follows the class picked in the list, and the switch as it is turned on and off', () => {
      open();
      DashClassManager.handleAction('cmSelectClass', { tagName: 'BUTTON', dataset: { cid: OTHER } });
      expect(tabIds()).toEqual(SEVEN);
      expect(html()).not.toContain('sp-card');

      expect(setStudentPageSwitch(OTHER, true)).toBe(true);
      DashClassManager.renderClassManager();
      expect(html()).toContain('sp-card');
      setStudentPageSwitch(OTHER, false);
      DashClassManager.renderClassManager();
      expect(html()).not.toContain('sp-card');
    });

    it('a click meant for a class with its student page off saves nothing', () => {
      open('details', OTHER);
      var before = stored('courseconfig', OTHER);
      choose('on_return', OTHER);
      // Even handed straight to the module.
      CmStudentPage.handleAction('spReturnGrades', {
        dataset: { value: 'on_return' },
        closest: () => ({ dataset: { cid: OTHER } }),
      });
      expect(stored('courseconfig', OTHER)).toBe(before);
      expect(getReturnSettings(OTHER).return_grades).toBeNull();
    });
  });

  describe('the row, as the board words it', () => {
    it('draws the title, the two choices in order and both lines', () => {
      open();
      expect(html()).toContain('<h2 class="cm-grade-title">Student Page</h2>');
      expect(html()).toContain('<div class="sp-row-title" id="sp-return-label">Return Grades</div>');
      expect(html()).toContain(
        '<div class="cm-hint" id="sp-return-hint">When a grade shows on a student&#39;s page. Until then it&#39;s a draft only you can see.</div>',
      );
      expect(html()).toContain(
        '<div class="seg cm-seg" role="radiogroup" aria-labelledby="sp-return-label" aria-describedby="sp-return-hint">',
      );
      expect(choices().map(c => [c.value, c.label])).toEqual([
        ['on_return', 'When I Return Them'],
        ['on_save', 'As Soon As I Save'],
      ]);
      expect(choices().every(c => c.id === c.value)).toBe(true);
      expect(html()).toContain(
        '<div class="cm-hint">A change to a returned grade follows the same rule, and the student sees it marked Updated.</div>',
      );
    });

    it('draws no other row of the board yet, but the last one, Questionnaires', () => {
      open();
      ['Send Work', 'Photos stay', 'Reflect on Feedback', 'Show Overall Grade'].forEach(label =>
        expect(html(), label).not.toContain(label),
      );
      expect((html().match(/class="sp-row"/g) || []).length).toBe(1);
      expect(html()).toContain(
        '<div class="sp-row-title">Reflections</div><div class="cm-hint">Students answer them on their page’s Reflect tab, with the same card. Turn them on under Reflect, here in Class Settings.</div>',
      );
      // Student Cards came with S0-W1, in a card of its own under this one
      // (tests/student-cards.test.js), not as a row of it.
      expect((html().match(/class="cm-section sp-card"/g) || []).length).toBe(1);
      expect((html().match(/class="cm-section sc-card"/g) || []).length).toBe(1);
      expect(html().indexOf('sc-card')).toBeGreaterThan(html().indexOf('sp-return-hint'));
    });
  });

  describe('each choice is saved and read back', () => {
    it('As Soon As I Save, then When I Return Them', () => {
      open();
      expect(checked()).toEqual(['on_return']);

      expect(choose('on_save')).toBe(true);
      expect(confirms).toEqual([]);
      expect(getReturnSettings(CID)).toEqual({ student_page: true, return_grades: 'on_save' });
      expect(JSON.parse(stored('courseconfig'))).toEqual({ student_page_enabled: true, return_grades: 'on_save' });
      expect(checked()).toEqual(['on_save']);

      expect(choose('on_return')).toBe(true);
      expect(getReturnSettings(CID).return_grades).toBe('on_return');
      expect(JSON.parse(stored('courseconfig')).return_grades).toBe('on_return');
      expect(checked()).toEqual(['on_return']);

      // As a reload reads it: from what is stored, not the cache.
      delete _cache.courseConfigs[CID];
      DashClassManager.renderClassManager();
      expect(checked()).toEqual(['on_return']);
    });

    it('keeps every other setting of the class', () => {
      seed(CID, Object.assign({ calcMethod: 'decayingAvg', roundPercent: false, levelOrder: 'desc' }, HELD));
      open();
      choose('on_save');
      expect(getCourseConfig(CID)).toEqual({
        calcMethod: 'decayingAvg',
        roundPercent: false,
        levelOrder: 'desc',
        student_page_enabled: true,
        return_grades: 'on_save',
      });
    });

    it('a save under each choice does what the choice says', () => {
      open();
      level('s1', 'essay', 3);
      expect(GradeState.stateOf(CID, 's1', 'essay')).toBe('draft');
      Grader.returnGrades(CID, 'essay', ['s1']);
      choose('on_save');
      level('s2', 'essay', 3);
      expect(GradeState.stateOf(CID, 's2', 'essay')).toBe('returned');
      choose('on_return');
      level('s3', 'essay', 3);
      expect(GradeState.stateOf(CID, 's3', 'essay')).toBe('draft');
    });

    it('the choice already made, or one it does not know, saves nothing', () => {
      open();
      var saves = 0;
      var save = globalThis.saveCourseConfig;
      globalThis.saveCourseConfig = function () {
        saves++;
        return save.apply(this, arguments);
      };
      try {
        choose('on_return');
        choose('sometimes');
        choose(undefined);
        expect(saves).toBe(0);
        choose('on_save');
        expect(saves).toBe(1);
      } finally {
        globalThis.saveCourseConfig = save;
      }
      expect(getReturnSettings(CID).return_grades).toBe('on_save');
    });
  });

  describe('a class with no choice made', () => {
    beforeEach(() => seed(CID, { student_page_enabled: true, calcMethod: 'mostRecent' }));

    it('is offered When I Return Them first, with neither marked as chosen', () => {
      open();
      expect(choices().map(c => c.value)).toEqual(['on_return', 'on_save']);
      expect(checked()).toEqual([]);
      expect(html()).not.toContain('seg-btn cm-seg-btn active" id="sp-return-');
      expect(html()).toContain(
        '<div class="cm-hint" id="sp-return-unset">You haven&#39;t chosen yet. Until you do, a grade shows as soon as you save it.</div>',
      );
    });

    it('opening the tab saves nothing and changes nothing about the class', () => {
      var before = stored('courseconfig');
      var saves = 0;
      var save = globalThis.saveCourseConfig;
      globalThis.saveCourseConfig = function () {
        saves++;
        return save.apply(this, arguments);
      };
      try {
        open();
        DashClassManager.renderClassManager();
        open('grading');
        open();
      } finally {
        globalThis.saveCourseConfig = save;
      }
      expect(saves).toBe(0);
      expect(stored('courseconfig')).toBe(before);
      expect(getCourseConfig(CID)).toEqual({ student_page_enabled: true, calcMethod: 'mostRecent' });
      expect(getReturnSettings(CID).return_grades).toBeNull();
      // It still returns each grade as it is saved.
      level('s1', 'essay', 3);
      expect(GradeState.stateOf(CID, 's1', 'essay')).toBe('returned');
      expect(GradeState.draftsWaiting(CID)).toBe(0);
    });

    it('choosing When I Return Them saves it, with no question, and the line goes', () => {
      open();
      choose('on_return');
      expect(confirms).toEqual([]);
      expect(getReturnSettings(CID).return_grades).toBe('on_return');
      expect(checked()).toEqual(['on_return']);
      expect(html()).not.toContain('sp-return-unset');
      level('s1', 'essay', 3);
      expect(GradeState.stateOf(CID, 's1', 'essay')).toBe('draft');
    });

    it('choosing As Soon As I Save saves it, with no question', () => {
      open();
      level('s1', 'essay', 3);
      choose('on_save');
      expect(confirms).toEqual([]);
      expect(JSON.parse(stored('courseconfig')).return_grades).toBe('on_save');
      expect(checked()).toEqual(['on_save']);
      expect(html()).not.toContain('sp-return-unset');
    });
  });

  describe('leaving When I Return Them', () => {
    function twelveDrafts() {
      ASSESSMENTS.forEach(a => STUDENTS.forEach(s => level(s.id, a.id, 3)));
    }

    it('with grades waiting asks first, in the ruling’s words, and changes nothing yet', () => {
      twelveDrafts();
      open();
      var before = { config: stored('courseconfig'), rows: stored('grade-returns'), scores: stored('scores') };
      expect(choose('on_save')).toBe(true);
      expect(confirms.length).toBe(1);
      expect(confirms[0]).toMatchObject({
        title: 'Return 12 Grades Now?',
        message: '12 grades are waiting as drafts. Changing this returns them to students now.',
        okLabel: 'Return and Change',
        okStyle: 'primary',
      });
      expect(stored('courseconfig')).toBe(before.config);
      expect(stored('grade-returns')).toBe(before.rows);
      expect(checked()).toEqual(['on_return']);
    });

    it('Cancel leaves the setting and every waiting grade as they were', () => {
      twelveDrafts();
      Grader.returnGrades(CID, 'essay', ['s1']);
      level('s1', 'essay', 4); // a change to a returned grade waits too
      open();
      var before = {
        config: stored('courseconfig'),
        rows: stored('grade-returns'),
        scores: stored('scores'),
        html: html(),
      };
      choose('on_save');
      // Cancel, Escape and a click outside all close the dialog without
      // calling back: nothing more happens.
      expect(confirms.length).toBe(1);
      expect(stored('courseconfig')).toBe(before.config);
      expect(stored('grade-returns')).toBe(before.rows);
      expect(stored('scores')).toBe(before.scores);
      expect(getReturnSettings(CID).return_grades).toBe('on_return');
      expect(drafts()).toBe(12);
      expect(GradeState.draftsWaiting(CID)).toBe(12);
      expect(
        getReturnedScores(CID)
          .s1.filter(e => e.assessmentId === 'essay')
          .map(e => e.score),
      ).toEqual([3]);
      DashClassManager.renderClassManager();
      expect(html()).toBe(before.html);
    });

    it('Return and Change returns every one and saves the choice', () => {
      twelveDrafts();
      Grader.returnGrades(CID, 'essay', ['s1']);
      level('s1', 'essay', 4);
      open();
      choose('on_save');
      confirms[0].onConfirm();

      expect(getReturnSettings(CID).return_grades).toBe('on_save');
      expect(JSON.parse(stored('courseconfig'))).toEqual({ student_page_enabled: true, return_grades: 'on_save' });
      expect(checked()).toEqual(['on_save']);
      expect(drafts()).toBe(0);
      expect(GradeState.draftsWaiting(CID)).toBe(0);
      ASSESSMENTS.forEach(a =>
        STUDENTS.forEach(s => {
          var row = getGradeReturn(CID, s.id, a.id);
          expect(row.is_draft, s.id + ' ' + a.id).toBe(false);
          expect(row.returned_at, s.id + ' ' + a.id).toBeTruthy();
          expect(row.returned_copy, s.id + ' ' + a.id).toBeUndefined();
          expect(GradeState.stateOf(CID, s.id, a.id)).toBe('returned');
        }),
      );
      // The student is given the working grade, and the changed one is marked.
      expect(
        getReturnedScores(CID)
          .s1.filter(e => e.assessmentId === 'essay')
          .map(e => e.score),
      ).toEqual([4]);
      expect(getGradeReturn(CID, 's1', 'essay').updated_at).toBeTruthy();
      // As a reload reads it.
      expect(JSON.parse(stored('grade-returns')).talk.s4.is_draft).toBe(false);
    });

    it('names one grade in the singular', () => {
      level('s1', 'essay', 3);
      open();
      choose('on_save');
      expect(confirms[0]).toMatchObject({
        title: 'Return 1 Grade Now?',
        message: '1 grade is waiting as a draft. Changing this returns it to the student now.',
        okLabel: 'Return and Change',
      });
    });

    it('counts what waits when the question is asked, not when the tab was drawn', () => {
      open();
      level('s1', 'essay', 3);
      level('s2', 'essay', 3);
      Grader.returnGrades(CID, 'essay', ['s2']);
      choose('on_save');
      expect(confirms[0].message).toBe('1 grade is waiting as a draft. Changing this returns it to the student now.');
    });

    it('with none waiting asks nothing and saves', () => {
      open();
      choose('on_save');
      expect(confirms).toEqual([]);
      expect(getReturnSettings(CID).return_grades).toBe('on_save');

      // The same once every grade has been returned.
      choose('on_return');
      level('s1', 'essay', 3);
      level('s2', 'essay', 2);
      Grader.returnGrades(CID, 'essay', ['s1', 's2']);
      choose('on_save');
      expect(confirms).toEqual([]);
      expect(getReturnSettings(CID).return_grades).toBe('on_save');
      expect(checked()).toEqual(['on_save']);
    });

    it('going to When I Return Them never asks', () => {
      seed(CID, { student_page_enabled: true, return_grades: 'on_save' });
      level('s1', 'essay', 3);
      open();
      choose('on_return');
      expect(confirms).toEqual([]);
      expect(getReturnSettings(CID).return_grades).toBe('on_return');
      // What was returned stays returned.
      expect(GradeState.stateOf(CID, 's1', 'essay')).toBe('returned');
    });

    it('a grade under Missing shows no Draft mark and is not counted; the change still leaves no draft behind', () => {
      level('s1', 'essay', 3);
      saveAssignmentStatuses(CID, { 's1:essay': 'NS' });
      expect(getGradeReturn(CID, 's1', 'essay').is_draft).toBe(true);
      open();
      choose('on_save');
      expect(confirms).toEqual([]);
      expect(getReturnSettings(CID).return_grades).toBe('on_save');
      expect(drafts()).toBe(0);
      // Missing still wins: the student is given no grade for it.
      expect(getReturnedScores(CID).s1.filter(e => e.assessmentId === 'essay' && Number(e.score) > 0)).toEqual(
        getScores(CID).s1.filter(e => e.assessmentId === 'essay' && Number(e.score) > 0),
      );
      expect(GradeState.stateOf(CID, 's1', 'essay')).toBe('returned');
    });

    it('answering the question after the tab is gone saves nothing', () => {
      level('s1', 'essay', 3);
      open();
      choose('on_save');
      setStudentPageSwitch(CID, false); // returns what waited, and hides the tab
      var before = stored('courseconfig');
      confirms[0].onConfirm();
      expect(stored('courseconfig')).toBe(before);
      expect(JSON.parse(before).return_grades).toBe('on_return');
    });
  });

  describe('a signed-in teacher', () => {
    var session;
    const REAL = U(1);

    beforeEach(() => {
      session = signIn();
      seed(REAL, Object.assign({ levelOrder: 'asc' }, HELD));
    });
    afterEach(() => session.signOut());
    // Everything sent but Class Settings' own reads (family contacts, categories).
    const writes = () => session.sent().filter(c => !/^(list|get)_/.test(c[0]));

    // As before S0-W1: the two settings on this device alone are not the
    // server's word (shared/data.ts _serverSaysStudentPage). These three are
    // the tests main had, but for the console switch, which now asks the
    // server for a signed-in teacher (tests/grade-return-server.test.js).
    it('shows the switch off, whatever the class holds on this device', () => {
      expect(getReturnSettings(REAL).student_page).toBe(false);
      open('student-page', REAL);
      expect(tabIds()).toEqual(SEVEN);
      expect(html()).toMatch(/id="sp-build-switch" data-action-change="spBuildSwitch">/);
      expect(html()).not.toContain('sp-card');
      SIX.forEach(tab => {
        DashClassManager.handleAction('cmSetTab', { tagName: 'BUTTON', dataset: { tab: tab } });
        expect(html(), tab).not.toContain('Return Grades');
        expect(html(), tab).not.toContain('sp-card');
        expect(html(), tab).not.toContain('sc-card');
        expect(html(), tab).not.toContain('sp-build');
      });
    });

    it('never sends the setting: a click that reaches the module saves and sends nothing', async () => {
      open('details', REAL);
      var before = stored('courseconfig', REAL);
      choose('on_save', REAL);
      CmStudentPage.handleAction('spReturnGrades', {
        dataset: { value: 'on_save' },
        closest: () => ({ dataset: { cid: REAL } }),
      });
      CmStudentPage.handleAction('spCardsMake', { closest: () => ({ dataset: { cid: REAL } }) });
      await settle();
      expect(confirms).toEqual([]);
      expect(stored('courseconfig', REAL)).toBe(before);
      expect(writes()).toEqual([]);
      // Nor is anything read that main does not read.
      expect(session.sent().filter(c => /grade_return|student_card|draft_count/.test(c[0]))).toEqual([]);
    });

    it('and a class setting saved beside it goes without the two keys', async () => {
      var cfg = Object.assign({}, getCourseConfig(REAL), { levelOrder: 'desc', return_grades: 'on_save' });
      saveCourseConfig(REAL, cfg);
      await settle();
      var sent = writes();
      expect(sent.map(c => c[0])).toEqual(['update_course']);
      expect(sent[0][1].p_patch).toEqual({ level_order: 'desc' });
      expect(JSON.stringify(sent)).not.toMatch(/return_grades|student_page/);
    });

    describe('whose class has its student page off on the server', () => {
      beforeEach(() => {
        seed(REAL, { levelOrder: 'asc', return_grades: 'on_return' });
        serverSaysStudentPageOn(REAL, false);
      });

      it('shows the switch alone, whatever Return Grades the class holds', () => {
        expect(getReturnSettings(REAL).student_page).toBe(false);
        open('student-page', REAL);
        expect(tabIds()).toEqual(SEVEN);
        expect(activeTab()).toBe('student-page');
        expect(html()).not.toContain('sp-card');
      });

      it('and a class setting saved goes without the two keys, as it always has', async () => {
        saveCourseConfig(REAL, Object.assign({}, getCourseConfig(REAL), { levelOrder: 'desc' }));
        await settle();
        var sent = writes();
        expect(sent.map(c => c[0])).toEqual(['update_course']);
        expect(sent[0][1].p_patch).toEqual({ level_order: 'desc' });
      });
    });

    describe('once the server has said its student page is on', () => {
      /* After an ask of the server that fails, shared/data.ts reads the
         class again (_convergeOnServer; tests/grade-return-server.test.js
         walks it against a server that has a class to send). This file's
         recording client has none, so the read is noted here, not made. */
      var readAgain;
      var realConverge;
      beforeEach(() => {
        serverSaysStudentPageOn(REAL);
        readAgain = [];
        realConverge = globalThis._convergeOnServer;
        globalThis._convergeOnServer = cid => readAgain.push(cid);
      });
      afterEach(() => {
        globalThis._convergeOnServer = realConverge;
        serverSaysStudentPageOn(REAL, false);
      });
      // The server's count of the grades that wait.
      const serverCounts = n => session.fake.on('course_draft_count', () => ({ data: n, error: null }));
      const note = row =>
        (html().match(new RegExp('id="sp-' + row + '-note" role="status">([^<]*)<')) || [])[1] || null;

      it('has the tab, with Return Grades and Student Cards', () => {
        expect(getReturnSettings(REAL)).toEqual({ student_page: true, return_grades: 'on_return' });
        expect(CmStudentPage.isShown(REAL)).toBe(true);
        open('student-page', REAL);
        expect(tabIds()).toEqual(SEVEN);
        expect(activeTab()).toBe('student-page');
        expect(checked()).toEqual(['on_return']);
        expect(html()).toContain('sc-card');
        // The switch is there too, on, above the rest.
        expect(html()).toMatch(/id="sp-build-switch" data-action-change="spBuildSwitch" checked>/);
      });

      it('As Soon As I Save with nothing waiting: the server is asked how many wait, then that one setting is sent', async () => {
        serverCounts(0);
        open('student-page', REAL);
        expect(choose('on_save', REAL)).toBe(true);
        // Not yet: the count is on its way.
        expect(getReturnSettings(REAL).return_grades).toBe('on_return');
        expect(note('return')).toBe('Changing…');
        await settle();
        expect(confirms).toEqual([]);
        expect(getReturnSettings(REAL).return_grades).toBe('on_save');
        expect(checked()).toEqual(['on_save']);
        expect(note('return')).toBe(null);
        await settle();
        expect(writes()).toEqual([
          ['course_draft_count', { p_course_id: REAL }],
          ['update_course', { p_course_id: REAL, p_patch: { return_grades: 'on_save' }, p_idempotency_key: '<key>' }],
        ]);
      });

      it('the question names the server’s number, not this device’s (a class with drafts it has not read)', async () => {
        // This device's rows know of no draft; the server holds three.
        expect(GradeState.draftsWaiting(REAL)).toBe(0);
        serverCounts(3);
        open('student-page', REAL);
        choose('on_save', REAL);
        await settle();
        expect(confirms.length).toBe(1);
        expect(confirms[0]).toMatchObject({
          title: 'Return 3 Grades Now?',
          message: '3 grades are waiting as drafts. Changing this returns them to students now.',
          okLabel: 'Return and Change',
        });
        // Nothing has changed while it asks; Cancel is never answering.
        expect(getReturnSettings(REAL).return_grades).toBe('on_return');
        expect(writes().map(c => c[0])).toEqual(['course_draft_count']);
        confirms[0].onConfirm();
        expect(getReturnSettings(REAL).return_grades).toBe('on_save');
        await settle();
        expect(writes().map(c => c[0])).toEqual(['course_draft_count', 'update_course']);
      });

      it('when the number cannot be read the change is not made, and the row says so', async () => {
        session.fake.on('course_draft_count', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
        open('student-page', REAL);
        var before = stored('courseconfig', REAL);
        choose('on_save', REAL);
        await settle();
        expect(confirms).toEqual([]);
        expect(stored('courseconfig', REAL)).toBe(before);
        expect(checked()).toEqual(['on_return']);
        expect(note('return')).toBe(
          'Could not check for grades waiting to be returned. Check the connection and try again.',
        );
        expect(writes().map(c => c[0])).toEqual(['course_draft_count']);
        // Asked and not answered: the class is read again from the server.
        expect(readAgain).toEqual([REAL]);
      });

      it('When I Return Them is asked of the server first, and shows only when it has answered', async () => {
        seed(REAL, { levelOrder: 'asc', student_page_enabled: true, return_grades: 'on_save' });
        var answer;
        session.fake.on('update_course', () => new Promise(r => (answer = () => r({ data: null, error: null }))));
        open('student-page', REAL);
        expect(choose('on_return', REAL)).toBe(true);
        await settle();
        expect(getReturnSettings(REAL).return_grades).toBe('on_save');
        expect(checked()).toEqual(['on_save']);
        expect(note('return')).toBe('Changing…');
        // A second click while it waits does nothing.
        choose('on_return', REAL);
        await settle();
        expect(writes()).toEqual([
          ['update_course', { p_course_id: REAL, p_patch: { return_grades: 'on_return' }, p_idempotency_key: '<key>' }],
        ]);
        answer();
        await settle();
        expect(getReturnSettings(REAL).return_grades).toBe('on_return');
        expect(checked()).toEqual(['on_return']);
        expect(note('return')).toBe(null);
      });

      it('refused or offline, it is not changed, and the row says so', async () => {
        seed(REAL, { levelOrder: 'asc', student_page_enabled: true, return_grades: 'on_save' });
        session.fake.on('update_course', () => ({ data: null, error: { message: 'network: failed to fetch' } }));
        open('student-page', REAL);
        var before = stored('courseconfig', REAL);
        choose('on_return', REAL);
        await settle();
        expect(stored('courseconfig', REAL)).toBe(before);
        expect(checked()).toEqual(['on_save']);
        expect(note('return')).toBe('Could not change this. Check the connection and try again.');
        // The server may have made the change and only its answer been lost:
        // the class is read again.
        expect(readAgain).toEqual([REAL]);
        // Tried again with the connection back, the line goes.
        session.fake.on('update_course', () => ({ data: null, error: null }));
        choose('on_return', REAL);
        await settle();
        expect(checked()).toEqual(['on_return']);
        expect(note('return')).toBe(null);
      });

      // Verify pass on PR 999, finding 1: an answer that comes after
      // Class Settings was closed draws nothing and asks nothing.
      it('the count arrives after Class Settings was closed: no question over the other page, nothing changed', async () => {
        var answer;
        session.fake.on('course_draft_count', () => new Promise(r => (answer = () => r({ data: 3, error: null }))));
        open('student-page', REAL);
        choose('on_save', REAL);
        await settle();
        try {
          DashClassManager.closeClassManager();
        } catch (e) {
          /* the harness has no page behind Class Settings to draw */
        }
        expect(DashClassManager.classManagerOpen).toBe(false);
        mounts.main.innerHTML = '<div id="gradebook">THE GRADEBOOK</div>';
        answer();
        await settle();
        expect(confirms).toEqual([]);
        expect(mounts.main.innerHTML).toBe('<div id="gradebook">THE GRADEBOOK</div>');
        expect(getReturnSettings(REAL).return_grades).toBe('on_return');
        expect(writes().map(c => c[0])).toEqual(['course_draft_count']);
      });

      it('the server’s answer to When I Return Them arrives after Class Settings was closed: nothing is drawn', async () => {
        seed(REAL, { levelOrder: 'asc', student_page_enabled: true, return_grades: 'on_save' });
        var answer;
        session.fake.on('update_course', () => new Promise(r => (answer = () => r({ data: null, error: null }))));
        open('student-page', REAL);
        choose('on_return', REAL);
        await settle();
        try {
          DashClassManager.closeClassManager();
        } catch (e) {
          /* as above */
        }
        mounts.main.innerHTML = '<div id="gradebook">THE GRADEBOOK</div>';
        answer();
        await settle();
        expect(mounts.main.innerHTML).toBe('<div id="gradebook">THE GRADEBOOK</div>');
        expect(getReturnSettings(REAL).return_grades).toBe('on_return');
      });

      it('and any class setting saved beside it carries neither of the two', async () => {
        saveCourseConfig(REAL, Object.assign({}, getCourseConfig(REAL), { levelOrder: 'desc' }));
        await settle();
        var sent = writes();
        expect(sent.map(c => c[0])).toEqual(['update_course']);
        expect(sent[0][1].p_patch).toEqual({ level_order: 'desc' });
      });
    });
  });

  describe('the tab names no server function', () => {
    // Until the review of PR 999 this said "writes only through
    // saveCourseConfig". The two settings now have a writer of their own
    // (saveReturnSettings), and saveCourseConfig no longer sends or changes
    // them: the tab's one way to write is that one.
    it('teacher/cm-student-page.ts writes only through saveReturnSettings', () => {
      const src = appSource(new URL('../teacher/cm-student-page.ts', import.meta.url));
      expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|_writeRpc|\.rpc\(|getSupabase/);
      expect(src).not.toMatch(/localStorage|_cache\b|_saveCourseField|setStudentPageSwitch/);
      expect((src.match(/saveReturnSettings\(/g) || []).length).toBe(1);
      // S13-W2: Show My Learning no longer keeps itself with saveCourseConfig:
      // like Reflect on Feedback it writes through setCourseFeedbackOptions,
      // which is Demo Mode's settings or set_course_feedback_options signed in.
      expect(src.match(/saveCourseConfig\(/g) || []).toEqual([]);
      const writer = src.slice(src.indexOf('function _turnLearning('), src.indexOf('function _previewStudent('));
      expect(writer).toMatch(/if \(!cid \|\| !learningSettings\(cid\)\.offered\) return;/);
      expect(writer).toMatch(/setCourseFeedbackOptions\(cid, \{ show_my_learning: on \}, key\)/);
    });
  });
});

/* With the build switch off, Class Settings draws byte for byte what main
   draws. tests/fixtures/cm-student-page-on-main.js.txt is main's
   teacher/cm-student-page.ts as PR 978 left it (the tab hidden for every
   class); nothing else of Class Settings is changed by S1-F4. Each class
   below is drawn on every tab, and from the tab's own address, once with
   main's module and once with this one. */
describe('Class Settings with the switch off: the switch alone, nothing saved or sent', () => {
  const ON_MAIN = readFileSync(new URL('./fixtures/cm-student-page-on-main.js.txt', import.meta.url), 'utf-8');
  const mainModule = () => new Function(ON_MAIN + '\nreturn CmStudentPage;')();
  var mounts;
  var original;

  function seed(cid, config) {
    clearClass(cid);
    seedClass(cid, {
      students: STUDENTS,
      assessments: ASSESSMENTS.map(a => structuredClone(a)),
      scores: { s1: [{ assessmentId: 'essay', tagId: 't1', score: 3, date: '2026-10-10', type: 'summative' }] },
      courseConfigs: config,
    });
  }
  // Everything Class Settings draws for a class: each tab, the tab's own
  // address, and a click on a choice that is not there.
  function drawn(cid) {
    var out = [];
    var all = () => JSON.stringify([mounts.main.innerHTML, mounts['sidebar-mount'].innerHTML, mounts.bar.innerHTML]);
    DashClassManager.resetState();
    DashClassManager.configure({ activeCourse: cid, onRender() {}, onCourseChange() {} });
    DashClassManager.openClassManager('student-page');
    out.push(all());
    SIX.forEach(tab => {
      DashClassManager.handleAction('cmSetTab', { tagName: 'BUTTON', dataset: { tab: tab } });
      out.push(all());
    });
    DashClassManager.handleAction('cmSetTab', { tagName: 'BUTTON', dataset: { tab: 'student-page' } });
    DashClassManager.handleAction('spReturnGrades', {
      tagName: 'BUTTON',
      dataset: { value: 'on_save' },
      closest: () => ({ dataset: { cid: cid } }),
    });
    DashClassManager.renderClassManager();
    out.push(all());
    DashClassManager.resetState();
    return out;
  }

  beforeEach(() => {
    localStorage.clear();
    mounts = {
      main: { innerHTML: '' },
      'sidebar-mount': { innerHTML: '', style: {}, removeAttribute() {} },
      bar: { innerHTML: '' },
    };
    original = {
      getElementById: document.getElementById,
      setUrl: Router.setUrl,
      pathname: location.pathname,
      useSupabase: _useSupabase,
      module: globalThis.CmStudentPage,
    };
    document.getElementById = id =>
      id === 'page-toolbar-mount' ? mounts.bar : mounts[id] || original.getElementById(id);
    Router.setUrl = () => {};
    location.pathname = '/dashboard';
    _useSupabase = false;
  });
  afterEach(() => {
    DashClassManager.resetState();
    document.getElementById = original.getElementById;
    Router.setUrl = original.setUrl;
    location.pathname = original.pathname;
    globalThis.CmStudentPage = original.module;
    _useSupabase = original.useSupabase;
    clearClass(CID);
    clearClass(U(1));
  });

  it("the fixture is main's module: hidden for every class", () => {
    var onMain = mainModule();
    expect(onMain).not.toBe(original.module);
    expect(onMain.isShown(CID)).toBe(false);
    expect(onMain.render(CID)).toBe('');
  });

  it.each([
    ['no setting at all', {}],
    ['a Return Grades choice left from before, switch off', { return_grades: 'on_return' }],
    ['As Soon As I Save, switch off', { return_grades: 'on_save', levelOrder: 'desc' }],
    ['a switch that is not true', { student_page_enabled: 'true', return_grades: 'on_return' }],
  ])('a Demo Mode class with %s', (name, config) => {
    seed(CID, config);
    var before = localStorage.getItem('gb-courseconfig-' + CID);
    globalThis.CmStudentPage = mainModule();
    var onMain = drawn(CID);
    globalThis.CmStudentPage = original.module;
    var here = drawn(CID);
    expect(here.length).toBe(8);
    // Main's six tabs are drawn as they were; the Student Page tab is added.
    expect(onMain[0]).not.toContain('student-page');
    expect(here[0]).toContain('student-page');
    expect(here[0]).toContain('sp-build-switch');
    expect(here.join('')).not.toContain('sp-return');
    expect(here.join('')).not.toContain('sp-card');
    // And looking saved nothing.
    expect(localStorage.getItem('gb-courseconfig-' + CID)).toBe(before);
  });

  // As main had it: the two settings on this device alone are not the
  // server's word, and draw nothing.
  it('a signed-in class, even one that holds the switch', async () => {
    var session = signIn();
    try {
      seed(U(1), HELD);
      globalThis.CmStudentPage = mainModule();
      var onMain = drawn(U(1));
      globalThis.CmStudentPage = original.module;
      var here = drawn(U(1));
      expect(onMain[0]).not.toContain('student-page');
      expect(here[0]).toContain('sp-build-switch');
      expect(here.join('')).not.toContain('sp-card');
      await settle();
      // Class Settings reads; it writes nothing.
      expect(session.sent().filter(c => !/^(list|get)_/.test(c[0]))).toEqual([]);
    } finally {
      session.signOut();
    }
  });

  // And signed in, with every Return Grades choice a class can hold while
  // its student page is off.
  it.each([
    ['no setting at all', {}],
    ['When I Return Them, as every class made since Batch A holds', { return_grades: 'on_return' }],
    ['As Soon As I Save', { return_grades: 'on_save' }],
    ['no choice made, as the server sends it', { return_grades: null }],
  ])('a signed-in class with its student page off and %s', async (name, config) => {
    var session = signIn();
    try {
      seed(U(1), config);
      globalThis.CmStudentPage = mainModule();
      var onMain = drawn(U(1));
      await settle();
      globalThis.CmStudentPage = original.module;
      var here = drawn(U(1));
      expect(onMain[0]).not.toContain('student-page');
      expect(here[0]).toContain('sp-build-switch');
      expect(here.join('')).not.toContain('sp-card');
      await settle();
      // Class Settings reads; it writes nothing.
      expect(session.sent().filter(c => !/^(list|get)_/.test(c[0]))).toEqual([]);
      // And it reads nothing of the student page's.
      expect(session.sent().filter(c => /grade_return|student_card|draft_count/.test(c[0]))).toEqual([]);
    } finally {
      session.signOut();
    }
  });

  it('and the check can tell for a signed-in class too: one the server says is on is not what main draws', () => {
    var session = signIn();
    try {
      seed(U(1), HELD);
      serverSaysStudentPageOn(U(1));
      globalThis.CmStudentPage = mainModule();
      var onMain = drawn(U(1));
      globalThis.CmStudentPage = original.module;
      var here = drawn(U(1));
      expect(here).not.toEqual(onMain);
      expect(here[0]).toContain('Return Grades');
    } finally {
      serverSaysStudentPageOn(U(1), false);
      session.signOut();
    }
  });

  it('and the check can tell: a class with the switch on is not what main draws', () => {
    seed(CID, HELD);
    globalThis.CmStudentPage = mainModule();
    var onMain = drawn(CID);
    globalThis.CmStudentPage = original.module;
    var here = drawn(CID);
    expect(here).not.toEqual(onMain);
    expect(here[0]).toContain('Return Grades');
    expect(onMain.join('')).not.toContain('Return Grades');
  });
});
