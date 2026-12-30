/**
 * grade: the tests that were tests/grade-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';

describe('grade-display-mode', () => {
  /**
   * Every screen shows grades the way the class is set to grade
   * (shared/calc.ts): Proficiency shows levels out of 4, Letter shows the
   * letter grade and %, Both shows both. A competency's level shows as a %
   * by level ÷ 4.
   */

  const CID = 'f0000000-0000-4000-8000-000000000001';

  describe('grades shown by grading setting', () => {
    var originalOverall;
    var originalLetter;
    var overall;
    var letter;

    beforeEach(() => {
      originalOverall = globalThis.getOverallProficiency;
      originalLetter = globalThis.getCourseLetterData;
      overall = { s1: 2.8, s2: 3.4, s3: 0 };
      letter = { s1: { S: 'B', R: 78.9 }, s2: { S: 'A', R: 91 }, s3: { S: null, R: null } };
      globalThis.getOverallProficiency = function (cid, sid) {
        return overall[sid] || 0;
      };
      globalThis.getCourseLetterData = function (cid, sid) {
        return letter[sid];
      };
      if (typeof COURSES === 'undefined') globalThis.COURSES = {};
    });

    afterEach(() => {
      globalThis.getOverallProficiency = originalOverall;
      globalThis.getCourseLetterData = originalLetter;
      delete COURSES[CID];
    });

    function setting(gradingSystem) {
      COURSES[CID] = { id: CID, name: 'Philosophy 12', gradingSystem: gradingSystem };
    }

    it('reads the class setting, Proficiency by default', () => {
      expect(courseGradeMode(CID)).toBe('proficiency');
      setting('letter');
      expect(courseGradeMode(CID)).toBe('letter');
      setting('both');
      expect(courseGradeMode(CID)).toBe('both');
    });

    it('shows a competency level as a level, a %, or both', () => {
      setting('proficiency');
      expect(formatLevel(CID, 2.8)).toBe('2.8');
      setting('letter');
      expect(formatLevel(CID, 2.8)).toBe('70%');
      setting('both');
      expect(formatLevel(CID, 2.8)).toBe('2.8 · 70%');
      expect(formatLevel(CID, 0)).toBe('—');
    });

    it("names a student's or competency's level, or gives its % in a Letter class", () => {
      setting('proficiency');
      expect(levelText(CID, 2.8)).toBe('Proficient');
      setting('both');
      expect(levelText(CID, 2.8)).toBe('Proficient');
      setting('letter');
      expect(levelText(CID, 2.8)).toBe('70%');
      expect(levelText(CID, 0)).toBe('');
      expect(levelText(CID, 0, 'No Evidence')).toBe('No Evidence');
    });

    it("shows a student's overall grade as the class grades", () => {
      setting('proficiency');
      expect(studentGradeSummary(CID, 's1')).toEqual({ text: '2.8', level: 3 });
      setting('letter');
      expect(studentGradeSummary(CID, 's1')).toEqual({ text: 'B 78.9%', level: 3 });
      setting('both');
      expect(studentGradeSummary(CID, 's1')).toEqual({ text: '2.8 · B 78.9%', level: 3 });
      expect(studentGradeSummary(CID, 's3').text).toBe('');
    });

    it('shows the roster grade as a proficiency code', () => {
      // The code follows the printed figure: 2.44 prints 2.4, 2.49 prints 2.5.
      expect([0, 1, 1.4, 1.5, 2.44, 2.49, 2.67, 3, 3.33, 3.5, 4].map(levelCode)).toEqual([
        'IE',
        'EMG',
        'EMG',
        'DEV',
        'DEV',
        'PRF',
        'PRF',
        'PRF',
        'PRF',
        'EXT',
        'EXT',
      ]);
      setting('proficiency');
      expect(studentRosterBadges(CID, 's1')).toEqual({
        prof: { text: 'PRF', level: 3, title: 'Proficient' },
        letter: null,
      });
      // No evidence reads IE, BC's Insufficient Evidence, not IC.
      expect(studentRosterBadges(CID, 's3').prof).toEqual({ text: 'IE', level: 0, title: 'No Evidence' });
      setting('both');
      expect(studentRosterBadges(CID, 's1').prof.text).toBe('PRF');
      expect(studentRosterBadges(CID, 's1').letter.text).toBe('B 78.9%');
      setting('letter');
      expect(studentRosterBadges(CID, 's1')).toEqual({
        prof: null,
        letter: { text: 'B 78.9%', grade: 'B', pct: '78.9%', level: 3 },
      });
      expect(studentRosterBadges(CID, 's3')).toEqual({ prof: null, letter: null });
    });

    it('colours a letter grade by its band', () => {
      setting('letter');
      expect(studentGradeSummary(CID, 's2').level).toBe(4);
      letter.s2 = { S: 'C', R: 62 };
      expect(studentGradeSummary(CID, 's2').level).toBe(2);
    });

    it('drops the proficiency word in a Letter class', () => {
      setting('letter');
      expect(levelWord(CID, 2.8)).toBe('');
      setting('both');
      expect(levelWord(CID, 2.8)).toBe(PROF_LABELS[3]);
    });

    it('averages the class the same way', () => {
      setting('proficiency');
      expect(classGradeSummary(CID, ['s1', 's2', 's3']).text).toBe('3.1');
      setting('letter');
      // (78.9 + 91) / 2 = 84.95, shown to one decimal as 85%, a B.
      expect(classGradeSummary(CID, ['s1', 's2', 's3']).text).toBe('B 85%');
    });
  });
});

describe('grade-report', () => {
  /**
   * The Grade Report (shared/grade-report.ts): a row per assessment this
   * term, a summary by category and the term grade, and the Feedback
   * Pages. One Report prints its parts with these pieces.
   */

  const G = GradeReport;

  const keep = {};
  afterEach(() => {
    Object.keys(keep).forEach(k => {
      globalThis[k] = keep[k];
      delete keep[k];
    });
  });

  describe('options', () => {
    it('fills the defaults and keeps only known choices', () => {
      expect(G.options(null)).toEqual({
        summary: true,
        ungraded: true,
        numbers: false,
        order: 'oldest',
        name: 'preferred',
        feedback: false,
        rubrics: true,
        comments: true,
        observations: false,
        termComment: false,
        range: 'all',
        missingOnly: false,
      });
      expect(
        G.options({
          summary: false,
          ungraded: false,
          numbers: true,
          comment: true,
          order: 'newest',
          name: 'first',
          junk: 1,
        }),
      ).toEqual({
        summary: false,
        ungraded: false,
        numbers: true,
        order: 'newest',
        name: 'first',
        feedback: false,
        rubrics: true,
        comments: true,
        observations: false,
        termComment: false,
        range: 'all',
        missingOnly: false,
      });
    });

    it('keeps the Feedback Pages choices when they are true or false, nothing else', () => {
      const o = G.options({ feedback: true, rubrics: false, comments: false, observations: true, termComment: 'yes' });
      expect(o).toMatchObject({
        feedback: true,
        rubrics: false,
        comments: false,
        observations: true,
        termComment: false,
      });
      expect(G.options({ feedback: 1 }).feedback).toBe(false);
    });
  });
});

describe('grade-state-drafts-in', () => {
  /**
   * GradeState.draftsIn (S1-F1, docs/plans/student-page-build-plan.md 1.4):
   * the students whose piece of work is a draft. A screen's To Return count
   * for a piece is the length of this list, and Return N Graded returns it,
   * so the gradebook, the graders and the phone count from one place.
   *
   * It is stateOf, the function the desktop grader dialog reads for its Draft
   * row, asked for each student: the same test of a cell as
   * GradeState.draftsWaiting (S1-F4), the class's whole count. So the lengths
   * over every student and assessment add up to draftsWaiting(cid).
   */

  const CID = 'c-drafts-in';
  const ESSAY = { id: 'essay', title: 'Essay', date: '2026-10-10', type: 'summative', tagIds: ['t1', 't2'] };
  const QUIZ = { id: 'quiz', title: 'Quiz', date: '2026-10-12', scoreMode: 'points', maxPoints: 10, tagIds: ['t1'] };
  const TALK = {
    id: 'talk',
    title: 'Talk',
    date: '2026-10-15',
    type: 'summative',
    tagIds: ['t1'],
    collaboration: 'pair',
    pairs: [['s1', 's2']],
  };
  const BENCH = { id: 'bench', title: 'Reading Benchmark', date: '2026-10-16', scoreMode: 'dibels', tagIds: [] };
  const IDS = ['s1', 's2', 's3', 's4'];
  const STUDENTS = IDS.map((id, i) => ({ id, firstName: ['Jordan', 'Avery', 'Noor', 'Lena'][i], lastName: 'Test' }));

  const level = (sid, aid, value) => upsertScore(CID, sid, aid, 't1', value, '2026-10-10', 'summative', '', 0);
  const drafts = (aid, ids = IDS) => GradeState.draftsIn(CID, aid, ids);

  function seed(config) {
    localStorage.clear();
    clearClass(CID);
    seedClass(CID, {
      students: STUDENTS,
      assessments: [ESSAY, QUIZ, TALK, BENCH].map(a => structuredClone(a)),
      courseConfigs: config || {},
    });
  }

  beforeEach(() => seed({ student_page_enabled: true, return_grades: 'on_return' }));
  afterEach(() => {
    clearClass(CID);
    localStorage.clear();
  });

  describe('GradeState.draftsIn', () => {
    it('lists the students with a draft, in the order asked, and no one else', () => {
      expect(drafts('essay')).toEqual([]);
      level('s3', 'essay', 3);
      level('s1', 'essay', 2);
      expect(drafts('essay')).toEqual(['s1', 's3']);
      expect(drafts('essay', ['s4', 's3', 's1'])).toEqual(['s3', 's1']);
      // Only the students asked about.
      expect(drafts('essay', ['s2', 's3'])).toEqual(['s3']);
      expect(drafts('essay', [])).toEqual([]);
      expect(drafts('essay', null)).toEqual([]);
      // Another piece of work has its own.
      expect(drafts('quiz')).toEqual([]);
    });

    it('agrees with stateOf, which the grader dialog reads, for every student and piece', () => {
      level('s1', 'essay', 3);
      setPointsScore(CID, 's2', 'quiz', 7);
      setPointsScore(CID, 's3', 'quiz', 0);
      level('s1', 'talk', 4);
      Grader.returnGrades(CID, 'quiz', ['s2']);
      ['essay', 'quiz', 'talk'].forEach(aid => {
        expect(drafts(aid), aid).toEqual(IDS.filter(sid => GradeState.stateOf(CID, sid, aid) === GradeState.DRAFT));
      });
      expect(drafts('quiz')).toEqual(['s3']);
      // Pair work: one save is a draft for both.
      expect(drafts('talk')).toEqual(['s1', 's2']);
    });

    it('a returned grade is not in it; changed since, it is again', () => {
      level('s1', 'essay', 3);
      Grader.returnGrades(CID, 'essay', drafts('essay'));
      expect(drafts('essay')).toEqual([]);
      level('s1', 'essay', 4);
      expect(drafts('essay')).toEqual(['s1']);
      // Put back to what was returned: nothing waits.
      level('s1', 'essay', 3);
      expect(drafts('essay')).toEqual([]);
    });

    it('Missing, Excused and Late alone are never drafts; Missing or Excused over a draft hides it', () => {
      applyAssignmentStatus(CID, 's1', 'essay', 'NS');
      applyAssignmentStatus(CID, 's2', 'essay', 'EXC');
      applyAssignmentStatus(CID, 's3', 'essay', 'LATE');
      expect(drafts('essay')).toEqual([]);
      // Late is only a label: a grade under it is a draft like any other.
      level('s3', 'essay', 3);
      expect(drafts('essay')).toEqual(['s3']);
      // Missing set over a draft's grade leaves no draft to show.
      level('s4', 'essay', 2);
      const statuses = getAssignmentStatuses(CID);
      statuses['s4:essay'] = 'NS';
      saveAssignmentStatuses(CID, statuses);
      expect(GradeState.stateOf(CID, 's4', 'essay')).toBe(null);
      expect(drafts('essay')).toEqual(['s3']);
    });

    it('over every student and assessment the lengths add up to draftsWaiting', () => {
      const total = () => [ESSAY, QUIZ, TALK, BENCH].reduce((n, a) => n + drafts(a.id).length, 0);
      expect(total()).toBe(0);
      expect(GradeState.draftsWaiting(CID)).toBe(0);
      level('s1', 'essay', 3);
      level('s2', 'essay', 2);
      setPointsScore(CID, 's3', 'quiz', 7);
      level('s1', 'talk', 4); // the pair: two drafts
      applyAssignmentStatus(CID, 's4', 'quiz', 'LATE');
      expect(total()).toBe(5);
      expect(GradeState.draftsWaiting(CID)).toBe(5);
      // A grade under Missing shows no Draft mark and is in neither count.
      const statuses = getAssignmentStatuses(CID);
      statuses['s2:essay'] = 'NS';
      saveAssignmentStatuses(CID, statuses);
      expect(total()).toBe(4);
      expect(GradeState.draftsWaiting(CID)).toBe(4);
      Grader.returnGrades(CID, 'talk', drafts('talk'));
      expect(total()).toBe(2);
      expect(GradeState.draftsWaiting(CID)).toBe(2);
      // A DIBELS benchmark has no Draft or Returned state, whatever is saved
      // on it (stateOf), so neither count has it.
      saveScoreComment(CID, 's1', 'bench', 'Read with expression.');
      expect(GradeState.stateOf(CID, 's1', 'bench')).toBe(null);
      expect(drafts('bench')).toEqual([]);
      expect(total()).toBe(2);
      expect(GradeState.draftsWaiting(CID)).toBe(2);
    });

    it('work that is not in the class has none', () => {
      expect(drafts('no-such-work')).toEqual([]);
    });

    it('a class that returns each save at once has none', () => {
      seed({ student_page_enabled: true, return_grades: 'on_save' });
      level('s1', 'essay', 3);
      expect(drafts('essay')).toEqual([]);
      seed({});
      level('s1', 'essay', 3);
      expect(drafts('essay')).toEqual([]);
    });
  });
});

describe('grade-state-drafts-waiting', () => {
  /**
   * GradeState.draftsWaiting(cid): how many grades in a class wait as drafts
   * (S1-F4). It counts what a screen shows as Draft (GradeState.stateOf), so
   * the number Class Settings names when a class leaves When I Return Them is
   * the number of Draft marks the teacher can find.
   */

  const CID = 'c-waiting';
  const ESSAY = { id: 'essay', title: 'Essay', date: '2026-10-10', type: 'summative', tagIds: ['t1'] };
  const QUIZ = { id: 'quiz', title: 'Quiz', date: '2026-10-12', scoreMode: 'points', maxPoints: 10, tagIds: ['t1'] };
  const STUDENTS = ['s1', 's2', 's3'].map((id, i) => ({
    id,
    firstName: ['Jordan', 'Avery', 'Noor'][i],
    lastName: 'Test',
  }));

  function seed(config) {
    localStorage.clear();
    clearClass(CID);
    seedClass(CID, {
      students: STUDENTS,
      assessments: [ESSAY, QUIZ].map(a => structuredClone(a)),
      courseConfigs: config,
    });
  }
  const level = (sid, value) => Grader.setLevel(CID, sid, 'essay', 't1', value, 0);

  describe('GradeState.draftsWaiting', () => {
    var originalUseSupabase;
    beforeEach(() => {
      originalUseSupabase = _useSupabase;
      _useSupabase = false;
      seed({ student_page_enabled: true, return_grades: 'on_return' });
      return () => {
        _useSupabase = originalUseSupabase;
        clearClass(CID);
      };
    });

    it('is 0 in a class with no rows, and in a class nobody has heard of', () => {
      expect(GradeState.draftsWaiting(CID)).toBe(0);
      expect(GradeState.draftsWaiting('no-such-class')).toBe(0);
      expect(GradeState.draftsWaiting(undefined)).toBe(0);
    });

    it('counts each grade that waits, across assessments, and drops one once it is returned', () => {
      level('s1', 3);
      level('s2', 2);
      Grader.setPoints(CID, 's1', 'quiz', 7);
      expect(GradeState.draftsWaiting(CID)).toBe(3);

      Grader.returnGrades(CID, 'essay', ['s1']);
      expect(GradeState.draftsWaiting(CID)).toBe(2);

      // A change to the returned grade waits again.
      level('s1', 4);
      expect(GradeState.draftsWaiting(CID)).toBe(3);
    });

    it('agrees with stateOf cell by cell', () => {
      level('s1', 3);
      level('s3', 1);
      Grader.setPoints(CID, 's2', 'quiz', 4);
      Grader.returnGrades(CID, 'essay', ['s3']);
      var marks = 0;
      ['essay', 'quiz'].forEach(aid =>
        STUDENTS.forEach(s => {
          if (GradeState.stateOf(CID, s.id, aid) === GradeState.DRAFT) marks++;
        }),
      );
      expect(marks).toBe(2);
      expect(GradeState.draftsWaiting(CID)).toBe(marks);
    });

    it('leaves out a draft under Missing or Excused: the screen shows the status, not Draft', () => {
      level('s1', 3);
      level('s2', 3);
      level('s3', 3);
      // A screen refuses Missing or Excused on scored work, but a class can
      // hold one (a status that arrived from another device): the whole list,
      // as a load saves it.
      saveAssignmentStatuses(CID, { 's1:essay': 'NS', 's2:essay': 'EXC' });
      expect(GradeState.stateOf(CID, 's1', 'essay')).toBeNull();
      expect(GradeState.stateOf(CID, 's2', 'essay')).toBeNull();
      expect(getGradeReturn(CID, 's1', 'essay').is_draft).toBe(true);
      expect(GradeState.draftsWaiting(CID)).toBe(1);
      // Late is only a label.
      saveAssignmentStatuses(CID, { 's1:essay': 'NS', 's2:essay': 'EXC', 's3:essay': 'LATE' });
      expect(GradeState.draftsWaiting(CID)).toBe(1);
    });

    it('leaves out a row whose student or assessment is no longer in the class', () => {
      level('s1', 3);
      level('s2', 3);
      Grader.setPoints(CID, 's1', 'quiz', 7);
      expect(GradeState.draftsWaiting(CID)).toBe(3);
      // The rows stay; the class no longer lists the student or the piece.
      _cache.students[CID] = STUDENTS.filter(s => s.id !== 's2');
      expect(GradeState.draftsWaiting(CID)).toBe(2);
      _cache.assessments[CID] = [structuredClone(ESSAY)];
      expect(GradeState.draftsWaiting(CID)).toBe(1);
      expect(getGradeReturn(CID, 's2', 'essay').is_draft).toBe(true);
    });

    it('is 0 where nothing is held: As Soon As I Save, or the switch off', () => {
      seed({ student_page_enabled: true, return_grades: 'on_save' });
      level('s1', 3);
      expect(GradeState.draftsWaiting(CID)).toBe(0);
      seed({});
      level('s1', 3);
      expect(GradeState.draftsWaiting(CID)).toBe(0);
    });
  });
});
