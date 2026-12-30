/**
 * rubric: the tests that were tests/rubric-*.test.js, one describe
 * block per former file, named after it. Each block keeps its own setup
 * and hooks. Merged 2026-11-11 to cut the file count (CI time).
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { U, signIn, seedClass, clearClass, stored, settle } from './helpers/pin-save-paths.js';

describe('rubric-criterion-own-scores', () => {
  /**
   * Each rubric criterion keeps its own score, under its criterion id
   * (docs/DECISIONS.md, "Rubric criteria score on their own"). Two criteria on
   * one competency used to share one slot keyed by the competency, so scoring
   * one changed the other (Colin, 2026-10-29: "Rubric criterion are
   * influencing each other???"). A criterion's score now rolls up to each of
   * its competencies as its own evidence, and older competency-keyed saves
   * are moved to criterion keys when read.
   */

  const CID = '11111111-1111-1111-1111-111111111111';
  const AID = '22222222-2222-4222-8222-222222222222';
  const SID = '33333333-3333-4333-8333-333333333333';
  const RUBRIC = '55555555-5555-4555-8555-555555555555';
  const CRIT_Q1 = '66666666-6666-4666-8666-666666666661';
  const CRIT_Q2 = '66666666-6666-4666-8666-666666666662';
  const CRIT_Q3 = '66666666-6666-4666-8666-666666666663';
  const CI = '88888888-8888-4888-8888-888888888888';
  const CP = '99999999-9999-4999-8999-999999999999';

  const rubric = {
    id: RUBRIC,
    name: 'Reading Questions',
    criteria: [
      { id: CRIT_Q1, name: '1. What Is a Philosophical Question?', tagIds: [CI], levels: {} },
      { id: CRIT_Q2, name: '2. A Dialogue', tagIds: [CI], levels: {} },
      { id: CRIT_Q3, name: '3. Three Benefits', tagIds: [CP], levels: {} },
    ],
  };
  const assessment = {
    id: AID,
    title: 'Reading Questions',
    date: '2026-09-10',
    type: 'summative',
    tagIds: [CI, CP],
    rubricId: RUBRIC,
  };
  const entry = (key, score, extra) =>
    Object.assign(
      {
        id: AID + ':' + key,
        assessmentId: AID,
        tagId: key,
        score: score,
        date: '2026-09-10',
        type: 'summative',
        note: '',
      },
      extra || {},
    );

  function seed(scores) {
    saveStudents(CID, [{ id: SID, firstName: 'Owen', lastName: 'Martens' }]);
    saveRubrics(CID, [rubric]);
    saveAssessments(CID, [assessment]);
    saveScores(CID, { [SID]: scores });
    clearProfCache();
  }

  beforeEach(() => {
    localStorage.clear();
    ['scores', 'assessments', 'rubrics', 'students', 'statuses'].forEach(function (field) {
      if (_cache[field]) delete _cache[field][CID];
    });
  });

  describe('two criteria on one competency', () => {
    it('keep separate levels', () => {
      seed([]);
      upsertScore(CID, SID, AID, CRIT_Q1, 3, '2026-09-10', 'summative', '');
      upsertScore(CID, SID, AID, CRIT_Q2, 2, '2026-09-10', 'summative', '');
      const byKey = Object.fromEntries(getScores(CID)[SID].map(e => [e.tagId, e.score]));
      expect(byKey[CRIT_Q1]).toBe(3);
      expect(byKey[CRIT_Q2]).toBe(2);
      expect(byKey[CI]).toBeUndefined();
      expect(getAssessmentOverallScore(CID, SID, AID)).toBeCloseTo(2.5, 5);
    });

    it('are each evidence for the competency, named by criterion', () => {
      seed([entry(CRIT_Q1, 3, { mod: 1 }), entry(CRIT_Q2, 2)]);
      const ci = getTagScores(CID, SID, CI);
      expect(ci.map(s => [s.criterionId, s.level, s.score])).toEqual([
        [CRIT_Q1, 3, 3 + 1 / 3],
        [CRIT_Q2, undefined, 2],
      ]);
      expect(ci.map(s => s.criterionName)).toEqual(['1. What Is a Philosophical Question?', '2. A Dialogue']);
      expect(ci.every(s => s.tagId === CI)).toBe(true);
      expect(getTagScores(CID, SID, CP)).toEqual([]);
      COURSES[CID] = { id: CID, name: 'Philosophy 12', calcMethod: 'average' };
      expect(getTagProficiency(CID, SID, CI)).toBeCloseTo((3 + 1 / 3 + 2) / 2, 5);
    });

    it("give the gradebook's competency cell one level, or the lowest marked mixed", () => {
      seed([entry(CRIT_Q1, 3, { mod: 1 }), entry(CRIT_Q2, 3, { mod: 1 })]);
      expect(competencyLevelFromCriteria(CID, SID, assessment, CI)).toEqual({ score: 3, mod: 1, mixed: false });
      expect(competencyLevelFromCriteria(CID, SID, assessment, CP)).toBeNull();
      seed([entry(CRIT_Q1, 4), entry(CRIT_Q2, 2, { mod: 1 })]);
      expect(competencyLevelFromCriteria(CID, SID, assessment, CI)).toEqual({ score: 2, mod: 1, mixed: true });
      // 3 and 3−: the lowest is 3−, not 3.
      seed([entry(CRIT_Q1, 3), entry(CRIT_Q2, 3, { mod: -1 })]);
      expect(competencyLevelFromCriteria(CID, SID, assessment, CI)).toEqual({ score: 3, mod: -1, mixed: true });
      expect(rubricCompetencyIds(CID, assessment)).toEqual([CI, CP]);
      expect(scoreTagIds(assessment, CID)).toEqual([CRIT_Q1, CRIT_Q2, CRIT_Q3]);
    });

    it('count toward a Class Average competency column through their criteria', () => {
      seed([entry(CRIT_Q1, 4), entry(CRIT_Q2, 2)]);
      const stats = classColumnAverage(CID, getStudents(CID), { assessment: assessment, tagIds: [CI] });
      expect(stats.avg).toBeCloseTo(3, 5);
    });
  });

  describe('scores saved under competencies before', () => {
    it('move to their criteria once, keeping notes and ±', () => {
      seed([
        {
          id: 'old-ci',
          assessmentId: AID,
          tagId: CI,
          score: 3,
          mod: 1,
          critNote: 'Nice.',
          date: '2026-09-10',
          type: 'summative',
          note: '',
        },
        { id: 'old-cp', assessmentId: AID, tagId: CP, score: 4, date: '2026-09-10', type: 'summative', note: '' },
      ]);
      const entries = getScores(CID)[SID];
      const byKey = Object.fromEntries(entries.map(e => [e.tagId, e]));
      expect(Object.keys(byKey).sort()).toEqual([CRIT_Q1, CRIT_Q2, CRIT_Q3].sort());
      expect(byKey[CRIT_Q1]).toMatchObject({ id: AID + ':' + CRIT_Q1, score: 3, mod: 1, critNote: 'Nice.' });
      expect(byKey[CRIT_Q2]).toMatchObject({ score: 3, mod: 1 });
      expect(byKey[CRIT_Q3]).toMatchObject({ score: 4 });
      // Read again: nothing moves twice.
      expect(getScores(CID)[SID]).toHaveLength(3);
    });

    it('move when the rubric arrives after the scores', () => {
      seed([entry(CI, 3)]);
      _cache.rubrics[CID] = [];
      expect(getScores(CID)[SID].map(e => e.tagId)).toEqual([CI]);
      saveRubrics(CID, [rubric]);
      expect(
        getScores(CID)
          [SID].map(e => e.tagId)
          .sort(),
      ).toEqual([CRIT_Q1, CRIT_Q2].sort());
    });

    it("move a note the criterion's own entry lacks, and keep its level", () => {
      seed([
        entry(CRIT_Q1, 2),
        {
          id: 'old-ci',
          assessmentId: AID,
          tagId: CI,
          score: 3,
          critNote: 'Nice.',
          critBeyond: 'Extra',
          date: '2026-09-10',
          type: 'summative',
          note: '',
        },
      ]);
      const byKey = Object.fromEntries(getScores(CID)[SID].map(e => [e.tagId, e]));
      expect(byKey[CI]).toBeUndefined();
      expect(byKey[CRIT_Q1]).toMatchObject({ score: 2, critNote: 'Nice.', critBeyond: 'Extra' });
      expect(byKey[CRIT_Q2]).toMatchObject({ score: 3, critNote: 'Nice.' });
    });

    it('is downloaded again from any earlier schema; only a copy this code saved is reused', () => {
      // Since schema 6 (S0-F1e: assessments carry when they were made), no
      // older copy is used as it is, with or without old rubric keys
      // (tests/saved-copy-created-at.test.js).
      // Pin moved (the server move, step 1): the schema is 7; a schema 6 copy is downloaded again too.
      expect(_BUNDLE_SCHEMA).toBe(7);
      seed([entry(CRIT_Q1, 3)]);
      _teacherId = 'teacher-uuid';
      _saveClassMeta(CID, { schema: 3, owner: _teacherId, version: 9, lastOpenedAt: Date.now(), savedAt: Date.now() });
      expect(_savedCopyUsable(CID)).toBe(false);
      localStorage.setItem('gb-scores-' + CID, JSON.stringify({ [SID]: [entry(CI, 3)] }));
      expect(_savedCopyUsable(CID)).toBe(false);
      _saveClassMeta(CID, { schema: 4 });
      expect(_savedCopyUsable(CID)).toBe(false);
      _saveClassMeta(CID, { schema: 5 });
      expect(_savedCopyUsable(CID)).toBe(false);
      _saveClassMeta(CID, { schema: 6 });
      expect(_savedCopyUsable(CID)).toBe(false);
      _saveClassMeta(CID, { schema: 7 });
      expect(_savedCopyUsable(CID)).toBe(true);
    });

    it('leaves a scores object with nothing old untouched', () => {
      seed([entry(CRIT_Q1, 3), entry(CRIT_Q2, 2)]);
      const before = JSON.stringify(getScores(CID));
      expect(JSON.stringify(_migrateRubricScoreKeys(CID, JSON.parse(before)))).toBe(before);
    });

    it('leave a competency not fed by any criterion alone', () => {
      const OTHER = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
      seed([entry(OTHER, 2)]);
      expect(getScores(CID)[SID].map(e => e.tagId)).toEqual([OTHER]);
    });
  });

  describe('a criterion score goes to the server as its own rubric_score', () => {
    var originalGetSupabase;
    var originalUseSupabase;
    var client;

    beforeEach(() => {
      originalGetSupabase = getSupabase;
      originalUseSupabase = _useSupabase;
      _useSupabase = true;
      _teacherId = 'teacher-uuid';
      client = {
        calls: [],
        rpc(name, payload) {
          client.calls.push({ name: name, payload: payload || {} });
          return Promise.resolve({ data: null, error: null });
        },
      };
      globalThis.getSupabase = () => client;
      seed([]);
    });

    afterEach(() => {
      globalThis.getSupabase = originalGetSupabase;
      _useSupabase = originalUseSupabase;
    });

    it('sends upsert_rubric_score for that criterion only', () => {
      upsertScore(CID, SID, AID, CRIT_Q2, 2, '2026-09-10', 'summative', '');
      const names = client.calls.map(c => c.name).filter(n => /score/.test(n));
      expect(names).toEqual(['upsert_rubric_score']);
      expect(client.calls.find(c => c.name === 'upsert_rubric_score').payload).toMatchObject({
        p_enrollment_id: SID,
        p_assessment_id: AID,
        p_criterion_id: CRIT_Q2,
        p_value: 2,
      });
    });

    it('sends nothing for a competency key on rubric work', () => {
      upsertScore(CID, SID, AID, CI, 3, '2026-09-10', 'summative', '');
      expect(client.calls.map(c => c.name).filter(n => /score/.test(n))).toEqual([]);
    });

    it('sends a criterion this device cannot match yet, rather than dropping it', () => {
      // The rubric isn't loaded on this device (attached elsewhere, or still loading).
      _cache.rubrics[CID] = [];
      clearProfCache();
      const LATER = '66666666-6666-4666-8666-666666666669';
      upsertScore(CID, SID, AID, LATER, 3, '2026-09-10', 'summative', '');
      const sent = client.calls.filter(c => c.name === 'upsert_rubric_score');
      expect(sent).toHaveLength(1);
      expect(sent[0].payload).toMatchObject({ p_criterion_id: LATER, p_value: 3 });
      // A competency key is still never sent.
      client.calls = [];
      upsertScore(CID, SID, AID, CI, 2, '2026-09-10', 'summative', '');
      expect(client.calls.map(c => c.name).filter(n => /score/.test(n))).toEqual([]);
    });

    it('never clears criteria when the saved baseline still has competency keys', () => {
      // A copy saved before 2026-10-29: competency-keyed, no server baseline.
      const legacy = [
        { id: 'old-ci', assessmentId: AID, tagId: CI, score: 3, date: '2026-09-10', type: 'summative', note: '' },
        { id: 'old-cp', assessmentId: AID, tagId: CP, score: 4, date: '2026-09-10', type: 'summative', note: '' },
      ];
      localStorage.setItem('gb-scores-' + CID, JSON.stringify({ [SID]: legacy }));
      _cache.scores[CID] = { [SID]: structuredClone(legacy) };
      _forgetServerState(CID);
      client.calls = [];

      upsertScore(CID, SID, AID, CRIT_Q2, 2, '2026-09-10', 'summative', '');
      const rubric = client.calls.filter(c => c.name === 'upsert_rubric_score').map(c => c.payload);
      expect(rubric.map(p => [p.p_criterion_id, p.p_value])).toEqual([[CRIT_Q2, 2]]);
      expect(client.calls.map(c => c.name).filter(n => /score/.test(n))).toEqual(['upsert_rubric_score']);
    });

    it('hydrates a rubric_score row under its criterion', () => {
      const e = _scoreEntryFromCanonical(CID, assessment, CRIT_Q1, 3, '', 1, 'Label axes', null);
      expect(e).toMatchObject({ id: AID + ':' + CRIT_Q1, tagId: CRIT_Q1, score: 3, mod: 1, critNote: 'Label axes' });
    });
  });
});

describe('rubric-criterion-weights', () => {
  /**
   * Rubric assessment overall (getAssessmentOverallScore). Each criterion
   * counts once, at its level's point value, and criteria are combined by
   * their weights (docs/backend-design/read-paths.md §1.1, matching the
   * server's fv_assessment_overall). Reported 2026-10-15: the overall was a
   * plain average of every competency score, so criterion weights and level
   * point values changed nothing, and a criterion linked to two competencies
   * counted twice.
   */

  const CID = 'course-rubric';
  const SID = 'stu-1';

  const rubric = criteria => ({ id: 'r1', name: 'Essay rubric', criteria });
  const crit = (id, tagIds, weight, levelValues) => ({
    id,
    name: id,
    tagIds,
    levels: { 4: '', 3: '', 2: '', 1: '' },
    weight,
    levelValues: levelValues || null,
  });
  const assessment = { id: 'a1', title: 'Essay', rubricId: 'r1', tagIds: ['t1', 't2', 't3'], type: 'summative' };
  const score = (tagId, value, mod) => ({ assessmentId: 'a1', tagId, score: value, mod: mod || 0, date: '2026-10-10' });

  function seed({ criteria, scores, statuses, assessments }) {
    _cache.rubrics[CID] = [rubric(criteria)];
    _cache.assessments[CID] = assessments || [assessment];
    _cache.scores[CID] = { [SID]: scores };
    _cache.statuses[CID] = statuses || {};
    _cache.categories[CID] = [];
    _cache.courseConfigs[CID] = {};
    clearProfCache();
  }

  describe('rubric assessment overall', () => {
    beforeEach(() => localStorage.clear());

    it('weights criteria by their weight', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 3)],
        scores: [score('t1', 4), score('t2', 2)],
      });
      // (1 × 4 + 3 × 2) / 4 — a plain average would give 3.
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(2.5, 5);
    });

    it('counts a criterion linked to two competencies once', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2', 't3'], 1)],
        scores: [score('t1', 4), score('t2', 2), score('t3', 2)],
      });
      // (4 + 2) / 2 — counting B twice would give 2.67.
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(3, 5);
    });

    it('keeps one level per criterion under its own id, even on a shared competency', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t1'], 1)],
        scores: [score('A', 4), score('B', 2)],
      });
      // (4 + 2) / 2: two criteria on one competency are two levels.
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(3, 5);
    });

    it("uses a criterion's level point values", () => {
      seed({
        criteria: [crit('A', ['t1'], 1, { 3: 3.5 }), crit('B', ['t2'], 1)],
        scores: [score('t1', 3), score('t2', 2)],
      });
      // A's level 3 is worth 3.5: (3.5 + 2) / 2
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(2.75, 5);
    });

    it('moves + and − a third of the way to the next level value', () => {
      seed({
        criteria: [crit('A', ['t1'], 1, { 4: 4, 3: 3.5 }), crit('B', ['t2'], 1)],
        scores: [score('t1', 3, 1), score('t2', 3, -1)],
      });
      // A: 3.5 + (4 − 3.5) / 3; B: 3 − 1/3
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo((3.5 + 0.5 / 3 + (3 - 1 / 3)) / 2, 5);
    });

    it('keeps default rubrics on the level scale', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 1)],
        scores: [score('t1', 3, 1), score('t2', 2)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo((10 / 3 + 2) / 2, 5);
    });

    it('keeps the overall on the 0–4 scale when a level is worth more than 4', () => {
      seed({
        criteria: [crit('A', ['t1'], 1, { 4: 6 }), crit('B', ['t2'], 1)],
        scores: [score('t1', 4), score('t2', 4)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBe(4);
    });

    it('skips criteria that are not scored yet', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 3)],
        scores: [score('t1', 4)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBe(4);
    });

    it('leaves out a criterion weighted 0', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 0)],
        scores: [score('t1', 4), score('t2', 1)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBe(4);
    });

    it('counts equally when every scored criterion is weighted 0', () => {
      seed({
        criteria: [crit('A', ['t1'], 0), crit('B', ['t2'], 0)],
        scores: [score('t1', 4), score('t2', 2)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBe(3);
    });

    it('treats a missing weight as 1', () => {
      seed({
        criteria: [crit('A', ['t1'], undefined), crit('B', ['t2'], 3)],
        scores: [score('t1', 4), score('t2', 2)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(2.5, 5);
    });

    it('finds the score of a criterion with no competencies by its id', () => {
      seed({
        criteria: [crit('A', [], 1), crit('B', ['t2'], 3)],
        scores: [score('A', 4), score('t2', 2)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(2.5, 5);
    });

    it('returns null when nothing is scored', () => {
      seed({ criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 3)], scores: [] });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeNull();
    });

    it('keeps excused as null and not submitted as 0', () => {
      const criteria = [crit('A', ['t1'], 1), crit('B', ['t2'], 3)];
      const scores = [score('t1', 4), score('t2', 2)];
      seed({ criteria, scores, statuses: { [SID + ':a1']: 'EXC' } });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeNull();
      seed({ criteria, scores, statuses: { [SID + ':a1']: 'NS' } });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBe(0);
    });

    it('changes when a criterion weight is saved', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 1)],
        scores: [score('t1', 4), score('t2', 2)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBe(3);
      saveRubrics(CID, [rubric([crit('A', ['t1'], 1), crit('B', ['t2'], 3)])]);
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(2.5, 5);
    });

    it('carries the weighting into the course grade', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 3)],
        scores: [score('t1', 4), score('t2', 2)],
      });
      const letter = getCourseLetterData(CID, SID);
      expect(letter.Q).toBeCloseTo(2.5, 5);
      expect(letter.R).toBe(62.5);
    });

    it('gives the gradebook and report views the same weighted value', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 3)],
        scores: [score('A', 4), score('B', 2), { ...score('A', 1), assessmentId: 'other' }],
      });
      expect(getRubricAssessmentScore(CID, assessment, _cache.scores[CID][SID])).toBeCloseTo(2.5, 5);
      expect(getRubricAssessmentScore(CID, assessment, [])).toBeNull();
      expect(getRubricAssessmentScore(CID, { id: 'a2', tagIds: ['t1'] }, _cache.scores[CID][SID])).toBeUndefined();
    });

    it('leaves non-rubric assessments as a plain average', () => {
      const plain = { id: 'a1', title: 'Quiz', tagIds: ['t1', 't2'], type: 'summative' };
      seed({
        assessments: [plain],
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 3)],
        scores: [score('t1', 4), score('t2', 2)],
      });
      expect(getAssessmentOverallScore(CID, SID, 'a1')).toBe(3);
    });

    it('leaves competency proficiency unweighted', () => {
      seed({
        criteria: [crit('A', ['t1'], 1), crit('B', ['t2'], 3)],
        scores: [score('t1', 4), score('t2', 2)],
      });
      expect(getTagScores(CID, SID, 't1').map(s => s.score)).toEqual([4]);
      expect(getTagScores(CID, SID, 't2').map(s => s.score)).toEqual([2]);
    });

    describe('custom level points', () => {
      const tenPoint = crit('A', ['t1'], 1, { 4: 10, 3: 8, 2: 6, 1: 4 });

      it('counts a level as its share of the top value on the 0–4 scale', () => {
        seed({ criteria: [tenPoint], scores: [score('t1', 2)] });
        // 6 of 10 points = 2.4; it was clamped to 4 before.
        expect(getAssessmentOverallScore(CID, SID, 'a1')).toBeCloseTo(2.4, 5);
      });

      it('counts rubric points in the course %', () => {
        seed({ criteria: [tenPoint], scores: [score('t1', 2)] });
        expect(getCourseLetterData(CID, SID).R).toBe(60);
      });

      it('pools rubric points with points work', () => {
        const quiz = { id: 'q1', title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: ['t2'], type: 'summative' };
        seed({
          assessments: [assessment, quiz],
          criteria: [tenPoint],
          scores: [score('t1', 2), { ...score('t2', 8), assessmentId: 'q1' }],
        });
        // (6 + 8) / (10 + 10)
        expect(getCourseLetterData(CID, SID).R).toBe(70);
      });

      it('weights criteria points by criterion weight', () => {
        seed({
          criteria: [tenPoint, crit('B', ['t2'], 3)],
          scores: [score('t1', 2), score('t2', 4)],
        });
        // (1 × 6 + 3 × 4) / (1 × 10 + 3 × 4) = 18 / 22
        expect(getCourseLetterData(CID, SID).R).toBe(81.8);
      });

      it('counts not submitted as 0 of the full rubric and leaves excused out', () => {
        const quiz = { id: 'q1', title: 'Quiz', scoreMode: 'points', maxPoints: 10, tagIds: ['t2'], type: 'summative' };
        const base = {
          assessments: [assessment, quiz],
          criteria: [tenPoint],
          scores: [{ ...score('t2', 8), assessmentId: 'q1' }],
        };
        seed({ ...base, statuses: { [SID + ':a1']: 'NS' } });
        // 8 / (10 + 10)
        expect(getCourseLetterData(CID, SID).R).toBe(40);
        seed({ ...base, statuses: { [SID + ':a1']: 'EXC' } });
        expect(getCourseLetterData(CID, SID).R).toBe(80);
      });
    });
  });
});

describe('rubric-draft', () => {
  /**
   * A rubric criterion drafted from a curricular competency
   * (shared/rubric-draft.ts): named after it, linked to it, descriptors from
   * its I-can statements and the BC proficiency scale.
   */

  const metal = {
    id: 'tag-metal',
    label: 'Design Metal Objects Considering',
    i_can_statements: [
      'I can develop designs for metal fabrication',
      'I can consider metalworking process capabilities',
      'I can design for welding and joining methods',
      'I can design with material and cost constraints',
    ],
  };

  describe('rubric draft from a competency', () => {
    it('writes the four levels in the student voice from the I-can statements', () => {
      const d = RubricDraft.draftLevels(metal);
      expect(d.generic).toBe(false);
      expect(d.levels[4]).toBe(
        'Independently and in new situations, I can develop designs for metal fabrication, and I can explain my thinking to others.',
      );
      expect(d.levels[3]).toBe(
        'I can develop designs for metal fabrication. I can consider metalworking process capabilities. I can design for welding and joining methods.',
      );
      expect(d.levels[2]).toBe(
        'In familiar situations and with some help, I can develop designs for metal fabrication.',
      );
      expect(d.levels[1]).toBe('With support, I am beginning to develop designs for metal fabrication.');
    });

    it('keeps at most three statements in the Proficient column', () => {
      const d = RubricDraft.draftLevels(metal);
      expect(d.levels[3].split('I can ').length - 1).toBe(RubricDraft.MAX_PROFICIENT);
    });

    it('reads the server text when the class has no statement list', () => {
      const tag = {
        id: 't',
        label: 'Question and Predict',
        i_can_text: 'I can ask questions.\nI can make predictions.',
      };
      expect(RubricDraft.statementsOf(tag)).toEqual(['I can ask questions', 'I can make predictions']);
      expect(RubricDraft.draftLevels(tag).levels[3]).toBe('I can ask questions. I can make predictions.');
    });

    it('falls back to the scale words when there is no I-can text', () => {
      const d = RubricDraft.draftLevels({ id: 't', label: 'Collaboration' });
      expect(d.generic).toBe(true);
      expect(d.levels[1]).toBe('With support, I am beginning to show this competency.');
    });

    it('keeps a statement that does not start with "I can" as written', () => {
      expect(RubricDraft.actionOf('Use tools safely.')).toBe('Use tools safely');
      expect(RubricDraft.actionOf('  I can   trace   patterns. ')).toBe('trace patterns');
    });

    it('builds a criterion named after and linked to the competency', () => {
      let n = 0;
      const crit = RubricDraft.draftCriterion(metal, () => 'id' + ++n);
      expect(crit).toMatchObject({
        id: 'id1',
        name: 'Design Metal Objects Considering',
        tagIds: ['tag-metal'],
        weight: 1,
        levelValues: null,
      });
      expect(Object.keys(crit.levels).sort()).toEqual(['1', '2', '3', '4']);
    });

    it('knows an untouched criterion from one with work in it', () => {
      const blank = { name: 'Criterion 1', tagIds: [], levels: { 4: '', 3: '', 2: '', 1: '' } };
      expect(RubricDraft.isBlankCriterion(blank)).toBe(true);
      expect(RubricDraft.isBlankCriterion({ ...blank, name: 'Safety' })).toBe(false);
      expect(RubricDraft.isBlankCriterion({ ...blank, tagIds: ['t'] })).toBe(false);
      expect(RubricDraft.isBlankCriterion({ ...blank, levels: { 4: 'x' } })).toBe(false);
      expect(RubricDraft.hasDescriptors(blank)).toBe(false);
      expect(RubricDraft.hasDescriptors({ levels: { 2: ' some ' } })).toBe(true);
    });
  });

  describe('a teacher’s own wording for a competency', () => {
    const q8 = {
      id: 'a-t1',
      label: 'Question and Predict',
      i_can_statements: ['I can ask questions', 'I can predict'],
    };

    it('keys a competency by label and I-can text, never by tag id', () => {
      const otherClass = { ...q8, id: 'b-t9' };
      expect(RubricDraft.competencyKey(q8)).toBe(RubricDraft.competencyKey(otherClass));
      expect(RubricDraft.competencyKey(q8)).toMatch(/^question and predict#[0-9a-z]+$/);
      const grade9 = { ...q8, i_can_statements: ['I can ask testable questions'] };
      expect(RubricDraft.competencyKey(grade9)).not.toBe(RubricDraft.competencyKey(q8));
      // The server keeps the statements as one text; the key is the same.
      expect(
        RubricDraft.competencyKey({
          id: 'x',
          label: 'Question and Predict',
          i_can_text: 'I can ask questions\nI can predict.',
        }),
      ).toBe(RubricDraft.competencyKey(q8));
      expect(RubricDraft.competencyKey({ id: 'x', label: 'Collaboration' })).toBe('collaboration');
      expect(RubricDraft.competencyKey({ id: 'x' })).toBe('');
    });

    it('uses saved wording level by level and says so', () => {
      const d = RubricDraft.draftLevels(q8, { 4: 'Mine for extending', 2: '  ' });
      expect(d.fromSaved).toBe(true);
      expect(d.levels[4]).toBe('Mine for extending');
      expect(d.levels[2]).toBe('In familiar situations and with some help, I can ask questions.');
      expect(RubricDraft.draftLevels(q8, null).fromSaved).toBe(false);
      expect(RubricDraft.draftCriterion(q8, () => 'c1', { 1: 'Starting out' }).levels[1]).toBe('Starting out');
    });

    it('learns only the teacher’s own text from a saved rubric', () => {
      const plain = RubricDraft.draftLevels(q8).levels;
      const key = RubricDraft.competencyKey(q8);
      const rubric = {
        criteria: [
          { id: 'c1', tagIds: ['a-t1'], levels: { 4: 'Rewritten', 3: plain[3], 2: 'Already saved', 1: '' } },
          { id: 'c2', tagIds: ['a-t1', 'a-t2'], levels: { 4: 'Two competencies: skipped' } },
          { id: 'c3', tagIds: [], levels: { 4: 'No competency: skipped' } },
        ],
      };
      const tags = { 'a-t1': q8 };
      const entries = RubricDraft.savedEntries(
        rubric,
        id => tags[id],
        k => (k === key ? { 2: 'Already saved' } : null),
      );
      expect(entries).toEqual([{ key, level: 4, text: 'Rewritten' }]);
    });
  });
});

describe('rubric-mixed-mark-blocks', () => {
  /**
   * Mixed rubric criteria on one competency (Colin, 2026-11-03): Progress in
   * One Area, Next Steps (Latest) and Generate's trend read the competency's
   * mark on the piece as the gradebook shows it, the lowest when the criteria
   * disagree (calc.js tagMarksByAssessment, #831), not the criteria's average
   * (tagScoresByAssessment). Thesis 4 and Evidence Use 1 on Significance: the
   * gradebook cell says 1, striped; these blocks said 2.5. Start of Term (and
   * Generate's start and now) stay on the level's footing, each criterion its
   * own score, so they compare like with like with Now (Nov 3 review).
   */

  const CID = 'rubric-mixed-blocks';
  const SID = 'stu-1';
  const STUDENT = { id: SID, firstName: 'Owen', lastName: 'Martens' };

  const rubric = {
    id: 'rub-1',
    name: 'Essay',
    criteria: [
      { id: 'crit-thesis', name: 'Thesis', tagIds: ['t1'], levels: {} },
      { id: 'crit-evidence', name: 'Evidence Use', tagIds: ['t1'], levels: {} },
    ],
  };
  const debate = { id: 'debate', title: 'Treaty Debate', date: '2026-10-01', tagIds: ['t1'] };
  const essay = { id: 'essay', title: 'Causes of the War', date: '2026-10-12', tagIds: ['t1'], rubricId: 'rub-1' };
  const sc = (assessmentId, tagId, score, date) => ({ assessmentId, tagId, score, date });

  function seed() {
    COURSES[CID] = { id: CID, name: 'Socials 10', gradingSystem: 'proficiency' };
    _cache.students[CID] = [STUDENT];
    _cache.learningMaps[CID] = {
      subjects: [],
      sections: [{ id: 'sec-1', name: 'Significance', tags: [{ id: 't1', label: 'Significance' }] }],
      competencyGroups: [],
      _customized: true,
      _version: 1,
    };
    _cache.categories[CID] = [];
    _cache.assessments[CID] = [debate, essay];
    _cache.scores[CID] = {
      [SID]: [
        sc('debate', 't1', 3, '2026-10-01'),
        sc('essay', 'crit-thesis', 4, '2026-10-12'),
        sc('essay', 'crit-evidence', 1, '2026-10-12'),
      ],
    };
    _cache.statuses[CID] = {};
    _cache.rubrics[CID] = [rubric];
    _cache.overrides[CID] = {};
    _cache.courseConfigs[CID] = { calcMethod: 'average' };
    clearProfCache();
  }
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  describe('a competency fed by two rubric criteria that disagree', () => {
    afterEach(() => delete COURSES[CID]);

    it('Next Steps prints the latest piece at the gradebook’s mark', () => {
      seed();
      expect(tagMarksByAssessment(CID, SID, 't1').find(m => m.assessmentId === 'essay')).toMatchObject({
        score: 1,
        mixed: true,
      });
      const out = text(ReportBlocks.renderBlockNextSteps(CID, STUDENT, {}, {}));
      // The gradebook's mark, 1, as a student reads it (DECISIONS, "Student-facing levels are proficiencies").
      expect(out).toContain('Latest: Causes of the War, Oct 12 · Emerging');
      expect(out).not.toContain('2.5');
    });

    it('Progress in One Area lists the piece at the gradebook’s mark', () => {
      seed();
      const out = text(ReportBlocks.renderBlockProgress(CID, STUDENT, {}, {}));
      expect(out).toContain('Causes of the War');
      expect(out).toContain('Latest Causes of the War, Oct 12 · Emerging');
      expect(out).not.toMatch(/\d\.\d/);
    });

    it('steady essays whose criteria disagree show no change from Start of Term', () => {
      seed();
      // Thesis 4 and Evidence Use 1 on four essays, two weeks apart.
      const essays = [0, 1, 2, 3].map(i => ({
        id: 'e' + i,
        title: 'Essay ' + (i + 1),
        date: '2026-09-' + String(7 + i * 7).padStart(2, '0'),
        tagIds: ['t1'],
        rubricId: 'rub-1',
      }));
      _cache.assessments[CID] = essays;
      _cache.scores[CID] = {
        [SID]: essays.flatMap(a => [sc(a.id, 'crit-thesis', 4, a.date), sc(a.id, 'crit-evidence', 1, a.date)]),
      };
      clearProfCache();
      expect(getSectionProficiency(CID, SID, 'sec-1')).toBe(2.5);
      const out = text(ReportBlocks.renderBlockProgress(CID, STUDENT, {}, {}));
      // Words, not figures (DECISIONS, "Student-facing levels are proficiencies").
      expect(out).toContain('Start of term Proficient Now Proficient (Same this term)');
      expect(out).toContain('Latest Essay 4, Sep 28 · Emerging');
      // The Proficiency block's Start of Term agrees.
      expect(text(ReportBlocks.renderBlockProficiency(CID, STUDENT, {}, { compare: 'start' }))).toContain(
        'Significance Proficient Proficient Same',
      );
    });

    it('Generate does not write up disagreeing criteria as growth', () => {
      seed();
      _cache.learningMaps[CID].sections[0].tags[0].bank_id = 'bc.ss10.cc.3';
      // Early essays 4 and 1 (mark 1), later ones 3 and 2 (mark 2): the marks
      // rise, the level holds at 2.5.
      const essays = [0, 1, 2, 3, 4, 5].map(i => ({
        id: 'e' + i,
        title: 'Essay ' + (i + 1),
        date: '2026-09-' + String(2 + i * 6).padStart(2, '0'),
        tagIds: ['t1'],
        rubricId: 'rub-1',
      }));
      _cache.assessments[CID] = essays;
      _cache.scores[CID] = {
        [SID]: essays.flatMap((a, i) =>
          i < 3
            ? [sc(a.id, 'crit-thesis', 4, a.date), sc(a.id, 'crit-evidence', 1, a.date)]
            : [sc(a.id, 'crit-thesis', 3, a.date), sc(a.id, 'crit-evidence', 2, a.date)],
        ),
      };
      clearProfCache();
      const f = CommentBank.facts(CID, STUDENT, null);
      const comp = f.comps.find(c => c.id === 'sec-1');
      expect(comp.scores.map(s => s.v)).toEqual([1, 1, 1, 2, 2, 2]);
      expect(comp.start).toBeCloseTo(2.5, 9);
      expect(comp.level).toBe(2.5);
      expect(CommentBank.progressOf(f)).toBeNull();
    });

    it('Generate’s trend reads the same mark', () => {
      seed();
      const comp = CommentBank.facts(CID, STUDENT, null).comps.find(c => c.id === 'sec-1');
      expect(comp.scores.map(s => s.id + ' ' + s.v)).toEqual(['debate 3', 'essay 1']);
    });
  });
});

describe('rubric-piece-percent', () => {
  /**
   * A rubric piece's own % (Colin, 2026-11-03; Nov 3 bug sweep, step 4 group
   * 2 #1). Local History Inquiry is the only work in Projects, on the BC
   * Letter Bands (3- = 73, 4 = 100). Its criteria are 3- and 4, so its
   * category counts (73 + 100) / 2 = 86.5%, "A 87%". Its row on the Quick
   * Report and in Assignment Grades, and its gradebook cell, averaged the
   * levels first (3.33 = 3+ = 86%). Every reader now prints the category's
   * math for the piece, from calc.js assessmentCellValue.
   */

  const CID = 'rubric-piece-pct';
  const SID = 'stu-1';
  const STUDENT = { id: SID, firstName: 'Zoe', lastName: 'Chen' };

  const rubric = {
    id: 'rub-1',
    name: 'Inquiry Project',
    criteria: [
      { id: 'crit-inquiry', name: 'Inquiry', tagIds: ['t1'], levels: {} },
      { id: 'crit-evidence', name: 'Evidence', tagIds: ['t2'], levels: {} },
    ],
  };
  const inquiry = {
    id: 'lhi',
    title: 'Local History Inquiry',
    date: '2026-10-01',
    categoryId: 'cat-proj',
    tagIds: ['t1', 't2'],
    rubricId: 'rub-1',
  };
  const plain = { id: 'quiz', title: 'Map Quiz', date: '2026-10-02', categoryId: 'cat-quiz', tagIds: ['t1'] };
  const sc = (assessmentId, tagId, score, extra) => ({ assessmentId, tagId, score, date: '2026-10-05', ...extra });

  function seed(mode) {
    COURSES[CID] = { id: CID, name: 'Social Studies 10', gradeLevel: '10', gradingSystem: mode };
    _cache.students[CID] = [STUDENT];
    _cache.learningMaps[CID] = {
      subjects: [],
      sections: [
        { id: 'sec-1', name: 'Inquiry', tags: [{ id: 't1', label: 'Inquiry' }] },
        { id: 'sec-2', name: 'Evidence', tags: [{ id: 't2', label: 'Evidence' }] },
      ],
      competencyGroups: [],
      _customized: true,
      _version: 1,
    };
    _cache.categories[CID] = [
      { id: 'cat-proj', name: 'Projects', weight: 50 },
      { id: 'cat-quiz', name: 'Quizzes', weight: 50 },
    ];
    _cache.assessments[CID] = [inquiry, plain];
    _cache.scores[CID] = {
      [SID]: [
        sc('lhi', 'crit-inquiry', 3, { mod: -1 }),
        sc('lhi', 'crit-evidence', 4),
        sc('quiz', 't1', 3, { mod: 1 }),
      ],
    };
    _cache.statuses[CID] = {};
    _cache.rubrics[CID] = [rubric];
    _cache.overrides[CID] = {};
    _cache.courseConfigs[CID] = {
      calcMethod: 'average',
      gradingScale: { boundaries: DEFAULT_GRADING_SCALE.boundaries, percents: { ...BC_LETTER_BAND_PERCENTS } },
    };
    clearProfCache();
  }
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  describe('a rubric piece alone in its category', () => {
    afterEach(() => delete COURSES[CID]);

    it('Generate’s best and weakest piece print the same %', () => {
      seed('letter');
      const f = CommentBank.facts(CID, STUDENT, null);
      const w = f.work.find(x => x.id === 'lhi');
      expect(w.pct).toBeCloseTo(86.5, 9);
      expect(CommentBank.workMark(f, w)).toBe(assessmentCellValue(CID, SID, inquiry).percentText);
      expect(CommentBank.workMark(f, w)).toBe('87%');
      // Plain proficiency work keeps its level's % (3+ = 86).
      expect(
        CommentBank.workMark(
          f,
          f.work.find(x => x.id === 'quiz'),
        ),
      ).toBe('86%');
    });

    it('a Both class pairs the level with the same %', () => {
      seed('both');
      expect(assessmentCellValue(CID, SID, inquiry)).toMatchObject({ text: '3.3 · 87%', percentText: '87%' });
    });

    it('other proficiency work keeps the % its level counts as', () => {
      seed('letter');
      // 3+ on the BC Letter Bands is 86.
      expect(assessmentCellValue(CID, SID, plain)).toMatchObject({ percentText: '86%', text: '86%' });
      expect(formatLevel(CID, 10 / 3)).toBe('86%');
    });
  });
});

describe('rubric-print-tracking', () => {
  /**
   * Printed rubrics (migrations/20261102_rubric_print.sql): the prints in the
   * data layer (getRubricPrint / setRubricPrints and their set_rubric_printed
   * write, the bundle's print_rows), and in teacher/rubric-print.ts the
   * fingerprint, each student's print state, Not Yet Printed / Changed Since
   * Printed, marking a print job and the marker beside a name.
   */

  const CID = '11111111-1111-1111-1111-111111111111';
  const AID = '22222222-2222-4222-8222-222222222222';
  const SID = '33333333-3333-4333-8333-333333333333';
  const SID2 = '44444444-4444-4444-8444-444444444444';
  const SID3 = '45454545-4545-4545-8545-454545454545';
  const RUBRIC = '55555555-5555-4555-8555-555555555555';
  const CRIT_A = '66666666-6666-4666-8666-666666666666';
  const CRIT_B = '77777777-7777-4777-8777-777777777777';

  function entry(sid, tagId, score) {
    return {
      id: sid + ':' + tagId,
      assessmentId: AID,
      tagId: tagId,
      score: score,
      date: '2026-10-03',
      type: 'summative',
      note: '',
    };
  }

  function seedClass() {
    saveStudents(CID, [
      { id: SID, firstName: 'Ada', lastName: 'Lovelace' },
      { id: SID2, firstName: 'Alan', lastName: 'Turing' },
      { id: SID3, firstName: 'Grace', lastName: 'Hopper' },
    ]);
    saveRubrics(CID, [
      {
        id: RUBRIC,
        name: 'Lab rubric',
        criteria: [
          { id: CRIT_A, name: 'Inquiry', tagIds: [], levels: { 4: 'a', 3: 'b', 2: 'c', 1: 'd' } },
          { id: CRIT_B, name: 'Communication', tagIds: [], levels: { 4: 'a', 3: 'b', 2: 'c', 1: 'd' } },
        ],
      },
    ]);
    saveAssessments(CID, [
      { id: AID, title: 'Cell lab', date: '2026-10-03', type: 'summative', tagIds: [], rubricId: RUBRIC },
    ]);
    // Ada and Alan are scored; Grace is not.
    saveScores(CID, {
      [SID]: [entry(SID, CRIT_A, 3), entry(SID, CRIT_B, 2)],
      [SID2]: [entry(SID2, CRIT_A, 4), entry(SID2, CRIT_B, 4)],
    });
  }

  function makeRecordingClient() {
    var calls = [];
    return {
      calls: calls,
      rpc(name, payload) {
        calls.push({ name: name, payload: payload || {} });
        return Promise.resolve({ data: null, error: null });
      },
    };
  }

  beforeEach(() => {
    localStorage.clear();
    ['scores', 'assessments', 'rubrics', 'students', 'rubricPrints'].forEach(function (field) {
      if (_cache[field]) delete _cache[field][CID];
    });
    seedClass();
  });

  describe('prints in the data layer', () => {
    var originalGetSupabase;
    var originalUseSupabase;
    var client;

    beforeEach(() => {
      originalGetSupabase = getSupabase;
      originalUseSupabase = _useSupabase;
      client = makeRecordingClient();
      globalThis.getSupabase = () => client;
      _useSupabase = true;
    });
    afterEach(() => {
      globalThis.getSupabase = originalGetSupabase;
      _useSupabase = originalUseSupabase;
    });

    function rpcCalls() {
      return client.calls.filter(function (c) {
        return c.name === 'set_rubric_printed';
      });
    }

    it('keeps prints in the cache and localStorage', () => {
      setRubricPrints(CID, AID, [{ sid: SID, hash: 'abc', at: '2026-10-30T18:00:00.000Z' }]);
      expect(getRubricPrint(CID, SID, AID)).toEqual({ at: '2026-10-30T18:00:00.000Z', hash: 'abc' });
      expect(JSON.parse(localStorage.getItem('gb-rubric-prints-' + CID))).toEqual({
        [SID + ':' + AID]: { at: '2026-10-30T18:00:00.000Z', hash: 'abc' },
      });
    });

    it('writes set_rubric_printed for a print and for a clear, and nothing for a repeat', async () => {
      var at = '2026-10-30T18:00:00.000Z';
      setRubricPrints(CID, AID, [{ sid: SID, hash: 'abc', at: at }]);
      setRubricPrints(CID, AID, [{ sid: SID, hash: 'abc', at: at }]); // the same
      setRubricPrints(CID, AID, [{ sid: SID, hash: null }]);
      setRubricPrints(CID, AID, [{ sid: SID2, hash: null }]); // nothing to clear
      await Promise.resolve();
      var calls = rpcCalls();
      expect(calls).toHaveLength(2);
      expect(calls[0].payload).toMatchObject({
        p_enrollment_id: SID,
        p_assessment_id: AID,
        p_hash: 'abc',
        p_printed_at: at,
      });
      expect(calls[1].payload).toMatchObject({
        p_enrollment_id: SID,
        p_assessment_id: AID,
        p_hash: null,
        p_printed_at: null,
      });
      // Every write RPC is idempotent by key (CLAUDE.md rule 7).
      expect(FV_IDEMPOTENT_RPCS.set_rubric_printed).toBe(true);
    });

    it('sends nothing in Demo Mode', () => {
      localStorage.setItem('gb-demo-mode', '1');
      setRubricPrints(CID, AID, [{ sid: SID, hash: 'abc' }]);
      expect(getRubricPrint(CID, SID, AID)).not.toBeNull();
      expect(rpcCalls()).toHaveLength(0);
    });

    it('is echo-safe: a print landing does not reload the class', () => {
      expect(_ECHO_SAFE_RPCS.set_rubric_printed).toBe(true);
    });

    it('rebuilds { sid:aid → { at, hash } } from the bundle print_rows', () => {
      var gb = {
        students: [{ enrollment_id: SID }, { enrollment_id: SID2 }],
        assessments: [{ id: AID }],
        print_rows: [
          [1, 0, '2026-10-30T18:00:00+00:00', 'def'],
          [0, 0, '2026-10-29T18:00:00+00:00', 'abc'],
          [0, 3, '2026-10-29T18:00:00+00:00', 'zzz'], // an assessment not in the list is skipped
        ],
      };
      expect(_bundleRubricPrints(gb)).toEqual({
        [SID + ':' + AID]: { at: '2026-10-29T18:00:00+00:00', hash: 'abc' },
        [SID2 + ':' + AID]: { at: '2026-10-30T18:00:00+00:00', hash: 'def' },
      });
      // A bundle from before print_rows has none.
      expect(_bundleRubricPrints({ students: [], assessments: [] })).toEqual({});
    });
  });
});

describe('rubric-print', () => {
  /**
   * Printable graded rubric handouts — teacher/rubric-print.ts, and the
   * criterion comment it prints (shared/data.ts: rubric_score.comment).
   */

  const CID = '11111111-1111-1111-1111-111111111111';
  const AID = '22222222-2222-4222-8222-222222222222';
  const SID = '33333333-3333-4333-8333-333333333333';
  const SID2 = '44444444-4444-4444-8444-444444444444';
  const RUBRIC = '55555555-5555-4555-8555-555555555555';
  const CRIT_A = '66666666-6666-4666-8666-666666666666';
  const CRIT_B = '77777777-7777-4777-8777-777777777777';
  const TAG_1 = '88888888-8888-4888-8888-888888888888';
  const TAG_2 = '99999999-9999-4999-8999-999999999999';

  function seedClass() {
    saveStudents(CID, [
      { id: SID, firstName: 'Ada', lastName: 'Lovelace', preferred: 'Ada' },
      { id: SID2, firstName: 'Alan', lastName: 'Turing' },
    ]);
    saveRubrics(CID, [
      {
        id: RUBRIC,
        name: 'Lab rubric',
        criteria: [
          {
            id: CRIT_A,
            name: 'Inquiry',
            tagIds: [TAG_1, TAG_2],
            levels: {
              4: 'Designs a fair test alone.',
              3: 'Plans a fair test.',
              2: 'Follows a plan.',
              1: 'Needs help.',
            },
          },
          {
            id: CRIT_B,
            name: 'Communication',
            tagIds: [],
            levels: { 4: 'Clear and precise.', 3: 'Clear.', 2: 'Mostly clear.', 1: 'Hard to follow.' },
          },
        ],
      },
    ]);
    saveAssessments(CID, [
      { id: AID, title: 'Cell lab', date: '2026-10-03', type: 'summative', tagIds: [TAG_1, TAG_2], rubricId: RUBRIC },
    ]);
    saveScores(CID, {
      [SID]: [
        {
          id: 'e1',
          assessmentId: AID,
          tagId: TAG_1,
          score: 3,
          mod: 1,
          date: '2026-10-03',
          type: 'summative',
          note: '',
        },
        {
          id: 'e2',
          assessmentId: AID,
          tagId: TAG_2,
          score: 3,
          mod: 1,
          date: '2026-10-03',
          type: 'summative',
          note: '',
        },
        { id: 'e3', assessmentId: AID, tagId: CRIT_B, score: 2, date: '2026-10-03', type: 'summative', note: '' },
      ],
    });
  }

  beforeEach(() => {
    localStorage.clear();
    ['scores', 'assessments', 'rubrics', 'students'].forEach(function (field) {
      if (_cache[field]) delete _cache[field][CID];
    });
    seedClass();
  });

  describe('criterion comments in the data layer', () => {
    var originalGetSupabase;
    var originalUseSupabase;
    var client;

    beforeEach(() => {
      originalGetSupabase = getSupabase;
      originalUseSupabase = _useSupabase;
      _useSupabase = true;
      _teacherId = 'teacher-uuid';
      client = {
        calls: [],
        rpc(name, payload) {
          client.calls.push({ name: name, payload: payload || {} });
          return Promise.resolve({ data: null, error: null });
        },
      };
      globalThis.getSupabase = () => client;
    });

    afterEach(() => {
      globalThis.getSupabase = originalGetSupabase;
      _useSupabase = originalUseSupabase;
    });

    function rubricCalls() {
      return client.calls.filter(c => c.name === 'upsert_rubric_score');
    }

    it("stores the comment on the criterion's entry and sends it with the level", () => {
      saveRubricCriterionComment(CID, SID, AID, CRIT_A, 'Good control of variables.');
      const entries = getScores(CID)[SID];
      expect(entries.find(e => e.tagId === CRIT_A).critNote).toBe('Good control of variables.');
      expect(entries.some(e => e.tagId === TAG_1 || e.tagId === TAG_2)).toBe(false);
      expect(getRubricCriterionComment(CID, SID, AID, getRubricById(CID, RUBRIC).criteria[0])).toBe(
        'Good control of variables.',
      );
      const calls = rubricCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].payload.p_criterion_id).toBe(CRIT_A);
      expect(calls[0].payload.p_value).toBe(3);
      expect(calls[0].payload.p_modifier).toBe(1);
      expect(calls[0].payload.p_comment).toBe('Good control of variables.');
    });

    it('clearing sends an empty string, which the server reads as "remove"', () => {
      saveRubricCriterionComment(CID, SID, AID, CRIT_A, 'Note');
      saveRubricCriterionComment(CID, SID, AID, CRIT_A, '');
      expect(getScores(CID)[SID].find(e => e.tagId === CRIT_A).critNote).toBeUndefined();
      const calls = rubricCalls();
      expect(calls).toHaveLength(2);
      expect(calls[1].payload.p_comment).toBe('');
    });

    it('a level change on a criterion with no comment sends null, which keeps the saved one', () => {
      upsertScore(CID, SID, AID, CRIT_A, 4, '2026-10-03', 'summative', '');
      const calls = rubricCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].payload.p_comment).toBeNull();
    });

    it('reads the comment from the class bundle criterion_rows sixth element', () => {
      const cells = _bundleCells({
        students: [{ enrollment_id: SID }],
        assessments: [{ id: AID }],
        tag_index: [],
        criterion_index: [CRIT_A],
        score_rows: [],
        tag_rows: [],
        criterion_rows: [[0, 0, 0, 3, 1, 'Nice work']],
      });
      expect(cells[SID][AID].rubric_scores[0]).toEqual({
        criterion_id: CRIT_A,
        value: 3,
        modifier: 1,
        comment: 'Nice work',
        beyond: null,
        own: null,
      });
    });

    it('reads Went Beyond from the seventh element and saves it on its own', () => {
      const cells = _bundleCells({
        students: [{ enrollment_id: SID }],
        assessments: [{ id: AID }],
        tag_index: [],
        criterion_index: [CRIT_A],
        score_rows: [],
        tag_rows: [],
        criterion_rows: [[0, 0, 0, 3, 0, 'Label axes', 'Added a trend line']],
      });
      expect(cells[SID][AID].rubric_scores[0].beyond).toBe('Added a trend line');
      const entry = _scoreEntryFromCanonical(CID, getAssessments(CID)[0], CRIT_A, 3, '', 0, 'Label axes', 'Extra');
      expect(entry.critBeyond).toBe('Extra');

      saveRubricCriterionBeyond(CID, SID, AID, CRIT_A, 'Added a trend line');
      expect(getRubricCriterionBeyond(CID, SID, AID, getRubricById(CID, RUBRIC).criteria[0])).toBe(
        'Added a trend line',
      );
      const calls = rubricCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].payload.p_beyond).toBe('Added a trend line');
      // No comment is cached, so it goes as null and the server keeps its own.
      expect(calls[0].payload.p_comment).toBeNull();
      // A level change sends the saved Went Beyond along.
      upsertScore(CID, SID, AID, CRIT_A, 4, '2026-10-03', 'summative', '');
      expect(rubricCalls()[1].payload.p_beyond).toBe('Added a trend line');
    });

    it('a line for one student is theirs: saved and sent for them alone, kept when the group grade is copied', () => {
      const list = getAssessments(CID);
      Object.assign(
        list.find(a => a.id === AID),
        { collaboration: 'group', groups: [[SID, SID2]] },
      );
      saveAssessments(CID, list);
      const crit = getRubricById(CID, RUBRIC).criteria[0];

      saveRubricCriterionOwn(CID, SID2, AID, CRIT_A, 'Your table was the clearest.');
      expect(getRubricCriterionOwn(CID, SID2, AID, crit)).toBe('Your table was the clearest.');
      expect(getRubricCriterionOwn(CID, SID, AID, crit)).toBe('');
      let calls = rubricCalls();
      expect(calls).toHaveLength(1);
      expect(calls[0].payload.p_enrollment_id).toBe(SID2);
      expect(calls[0].payload.p_own_comment).toBe('Your table was the clearest.');

      // The group's comment, written on the first member, fills both; the
      // second keeps their own line and the first never gets it.
      saveRubricCriterionComment(CID, SID, AID, CRIT_A, 'Clear variables.');
      expect(getRubricCriterionComment(CID, SID2, AID, crit)).toBe('Clear variables.');
      expect(getRubricCriterionOwn(CID, SID2, AID, crit)).toBe('Your table was the clearest.');
      expect(getRubricCriterionOwn(CID, SID, AID, crit)).toBe('');
      calls = rubricCalls().slice(1);
      calls.forEach(c => {
        const mine = c.payload.p_enrollment_id === SID2 && c.payload.p_criterion_id === CRIT_A;
        if (mine) expect(c.payload.p_own_comment).toBe('Your table was the clearest.');
        else expect('p_own_comment' in c.payload).toBe(false);
      });
      expect(calls.some(c => c.payload.p_enrollment_id === SID2 && c.payload.p_criterion_id === CRIT_A)).toBe(true);
      // Their own line does not make them Graded Separately.
      expect(
        isGradedSeparately(
          getAssessments(CID).find(a => a.id === AID),
          SID2,
        ),
      ).toBe(false);

      // Cleared, it goes as '' (the server removes it).
      saveRubricCriterionOwn(CID, SID2, AID, CRIT_A, '');
      expect(rubricCalls().pop().payload.p_own_comment).toBe('');
      expect(getRubricCriterionOwn(CID, SID2, AID, crit)).toBe('');
    });

    it('reads the line for one student from the eighth element', () => {
      const cells = _bundleCells({
        students: [{ enrollment_id: SID }],
        assessments: [{ id: AID }],
        tag_index: [],
        criterion_index: [CRIT_A],
        score_rows: [],
        tag_rows: [],
        criterion_rows: [[0, 0, 0, 3, 0, 'Group note', null, 'Just yours']],
      });
      expect(cells[SID][AID].rubric_scores[0].own).toBe('Just yours');
    });

    it('knows the single-point style', () => {
      expect(rubricStyle({ style: 'single_point' })).toBe('single_point');
      expect(rubricStyle({ style: 'advanced' })).toBe('advanced');
      expect(rubricStyle({ style: 'odd' })).toBe('standard');
      expect(rubricStyle(null)).toBe('standard');
    });

    it('fans the server comment out to each score key and drops it when the server clears it', () => {
      const assessment = getAssessments(CID)[0];
      const withComment = _scoreEntryFromCanonical(CID, assessment, TAG_1, 3, '', 1, 'From server');
      expect(withComment.critNote).toBe('From server');
      const scores = {};
      _pushHydratedScore(scores, SID, withComment);
      _pushHydratedScore(scores, SID, _scoreEntryFromCanonical(CID, assessment, TAG_1, 3, '', 1, null));
      expect(scores[SID]).toHaveLength(1);
      expect(scores[SID][0].critNote).toBeUndefined();
    });
  });
});

describe('rubric-attached-to-scored-work', () => {
  /**
   * Work graded by competency, then given a rubric (the assessment form's
   * Save Changes, a linked copy's edit, another tab). The marks under the
   * competencies move to the rubric's criteria when the scores are read
   * (_migrateRubricScoreKeys), as a reload moves them. They used to stay
   * where they were until a reload, once the scores had been read under the
   * same rubrics: the criteria read blank, the next grade anywhere in a
   * class that holds grades made every student's grade on the work a
   * Draft, and signed in, a whole-class save sent upsert_score 0 for every
   * student on the work, because the server writers read the piece as the
   * class load sent it (_assessmentById), without its rubric.
   */
  const CID = U(901);
  const SIDS = [U(911), U(912), U(913)];
  const ESSAY = U(931); // graded by competency, then given the rubric
  const QUIZ = U(932); // other work, graded after
  const RUBRIC = U(971);
  const Q1 = U(972);
  const Q2 = U(973);
  const Q3 = U(974);
  const CI = U(981);
  const CP = U(982);

  const rubric = {
    id: RUBRIC,
    name: 'Reading Questions',
    criteria: [
      { id: Q1, name: 'Question 1', tagIds: [CI], levels: {} },
      { id: Q2, name: 'Question 2', tagIds: [CI], levels: {} },
      { id: Q3, name: 'Question 3', tagIds: [CP], levels: {} },
    ],
  };
  const essay = { id: ESSAY, title: 'Essay', date: '2026-10-10', type: 'summative', tagIds: [CI, CP] };
  const quiz = { id: QUIZ, title: 'Quiz', date: '2026-10-12', type: 'summative', tagIds: [CI] };
  const mark = (sid, aid, tid, score) => ({
    id: sid + ':' + aid + ':' + tid,
    assessmentId: aid,
    tagId: tid,
    score,
    date: '2026-10-10',
    type: 'summative',
    note: '',
    created: '2026-10-10T17:00:00.000Z',
  });
  // CI and CP levels per student, before the rubric.
  const LEVELS = [
    [3, 2],
    [4, 3],
    [2, 1],
  ];
  const byCriterion = LEVELS.map(([ci, cp]) => ({ [Q1]: ci, [Q2]: ci, [Q3]: cp }));

  function seed(withRubric) {
    const scores = {};
    SIDS.forEach((sid, i) => {
      scores[sid] = withRubric
        ? [mark(sid, ESSAY, Q1, LEVELS[i][0]), mark(sid, ESSAY, Q2, LEVELS[i][0]), mark(sid, ESSAY, Q3, LEVELS[i][1])]
        : [mark(sid, ESSAY, CI, LEVELS[i][0]), mark(sid, ESSAY, CP, LEVELS[i][1])];
    });
    seedClass(CID, {
      students: SIDS.map((id, i) => ({ id, firstName: ['Ava', 'Ben', 'Cy'][i], lastName: 'Test' })),
      assessments: [Object.assign({}, essay, withRubric ? { rubricId: RUBRIC } : {}), structuredClone(quiz)],
      rubrics: [structuredClone(rubric)],
      scores,
      courseConfigs: { student_page_enabled: true, return_grades: 'on_return' },
    });
    _noteRubricsSet(CID);
  }
  /* The class's pieces as the class load keeps them (_v2GradebookToCache):
     the server's rows, read by the server writers through _assessmentById. */
  function loadedRows() {
    _cache.v2Gradebook[CID] = {
      assessments: getAssessments(CID).map(a => ({
        id: a.id,
        title: a.title,
        score_mode: 'proficiency',
        rubric_id: a.rubricId || null,
        has_rubric: !!a.rubricId,
        tag_ids: a.tagIds.slice(),
        collab_mode: null,
      })),
    };
  }
  // Attach the rubric as the assessment form's Save Changes does: the stored
  // row changed in place, then the list saved.
  function attach() {
    const list = getAssessments(CID);
    list.find(a => a.id === ESSAY).rubricId = RUBRIC;
    saveAssessments(CID, list);
  }
  const essayLevels = blob =>
    SIDS.map(sid => {
      const out = {};
      (blob[sid] || []).forEach(e => {
        if (e.assessmentId === ESSAY) out[e.tagId] = e.score;
      });
      return out;
    });
  const scoreCalls = calls => calls.filter(([name]) => /score|clear/.test(name));
  const onEssay = calls => scoreCalls(calls).filter(([, p]) => p.p_assessment_id === ESSAY);

  afterEach(() => {
    if (_cache.v2Gradebook) delete _cache.v2Gradebook[CID];
    clearClass(CID);
  });

  describe('on this device only', () => {
    beforeEach(() => {
      localStorage.clear();
      seed(false);
    });

    it('moves the marks to the criteria at once, and the next grade makes no Draft on the work', () => {
      // A screen read the scores before the rubric was attached.
      expect(essayLevels(getScores(CID))).toEqual(LEVELS.map(([ci, cp]) => ({ [CI]: ci, [CP]: cp })));
      attach();
      expect(essayLevels(getScores(CID))).toEqual(byCriterion);
      // Each criterion reads its level through the key the screens use.
      expect(
        SIDS.map(sid =>
          rubric.criteria.map(c => {
            const keys = rubricCriterionScoreKeys(c);
            const e = getScores(CID)[sid].find(x => x.assessmentId === ESSAY && keys.includes(x.tagId));
            return e ? e.score : null;
          }),
        ),
      ).toEqual(byCriterion.map(b => [b[Q1], b[Q2], b[Q3]]));

      upsertScore(CID, SIDS[1], QUIZ, CI, 4, '2026-10-12', 'summative', '');
      // Work graded before, with no row, reads as Returned; none is a Draft.
      SIDS.forEach(sid => expect(GradeState.stateOf(CID, sid, ESSAY)).not.toBe('draft'));
      expect(getGradeReturns(CID)[ESSAY]).toBeUndefined();
      // The quiz's own grade is a Draft, as any grade in a class that holds them.
      expect(GradeState.stateOf(CID, SIDS[1], QUIZ)).toBe('draft');
      // No level changed, on the screen or in the saved copy.
      expect(essayLevels(getScores(CID))).toEqual(byCriterion);
      expect(essayLevels(stored('scores', CID))).toEqual(byCriterion);
    });

    it('a whole-class save after the attach makes no Draft on the work either', () => {
      getScores(CID);
      attach();
      const scores = getScores(CID);
      scores[SIDS[0]].push(mark(SIDS[0], QUIZ, CI, 3));
      saveScores(CID, scores);
      // Work graded before, with no row, reads as Returned; none is a Draft.
      SIDS.forEach(sid => expect(GradeState.stateOf(CID, sid, ESSAY)).not.toBe('draft'));
      expect(essayLevels(stored('scores', CID))).toEqual(byCriterion);
    });
  });

  describe('signed in', () => {
    let session;
    beforeEach(() => {
      localStorage.clear();
      session = signIn();
    });
    afterEach(() => session.signOut());

    it('a whole-class save after the attach sends nothing for the work', async () => {
      seed(false);
      loadedRows();
      getScores(CID);
      attach();
      await settle();
      session.since();
      const scores = getScores(CID);
      scores[SIDS[0]].push(mark(SIDS[0], QUIZ, CI, 3));
      saveScores(CID, scores);
      await settle();
      const sent = session.since();
      expect(onEssay(sent)).toEqual([]);
      expect(scoreCalls(sent)).toEqual([
        ['upsert_tag_score', expect.objectContaining({ p_assessment_id: QUIZ, p_tag_id: CI, p_value: 3 })],
      ]);
      expect(essayLevels(getScores(CID))).toEqual(byCriterion);
    });

    it('a criterion graded after the attach goes up as its rubric score', async () => {
      seed(false);
      loadedRows();
      getScores(CID);
      attach();
      await settle();
      session.since();
      upsertScore(CID, SIDS[0], ESSAY, Q3, 4, '2026-10-10', 'summative', '');
      await settle();
      expect(onEssay(session.since())).toEqual([
        ['upsert_rubric_score', expect.objectContaining({ p_enrollment_id: SIDS[0], p_criterion_id: Q3, p_value: 4 })],
      ]);
    });

    it('a competency graded after the rubric is taken off goes up as its competency score', async () => {
      seed(true);
      loadedRows();
      getScores(CID);
      const list = getAssessments(CID);
      list.find(a => a.id === ESSAY).rubricId = undefined;
      saveAssessments(CID, list);
      await settle();
      session.since();
      upsertScore(CID, SIDS[0], ESSAY, CP, 4, '2026-10-10', 'summative', '');
      await settle();
      expect(onEssay(session.since())).toEqual([
        ['upsert_tag_score', expect.objectContaining({ p_enrollment_id: SIDS[0], p_tag_id: CP, p_value: 4 })],
      ]);
    });

    it('the writers read the piece as this page holds it (tests/marks-read-current-piece.test.js)', () => {
      seed(false);
      loadedRows();
      getScores(CID);
      attach();
      expect(_assessmentById(CID, ESSAY)).toBe(getAssessments(CID).find(a => a.id === ESSAY));
      expect(_assessmentById(CID, QUIZ)).toBe(getAssessments(CID).find(a => a.id === QUIZ));
    });
  });
});
