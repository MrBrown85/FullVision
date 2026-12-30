import './setup.js';
import { parseHTML } from 'linkedom';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

describe('dash-comp-views', () => {
  /**
   * The dashboard's Curricular Competencies card (docs/plans/dashboard-cards-plan.md,
   * part B): four views (Class Average, Level Mix, Needs Support, Change) in
   * both grading styles, the default view per style and the remembered pick,
   * and the page's competency filter (the bar above the students, the cards
   * weakest first on the picked competency). competencyMonthlyAverages in
   * shared/calc.ts gives the Change view its months.
   */

  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const CID = 'comp-views';
  const TODAY = '2026-11-15';
  const STUDENTS = [
    { id: 's1', firstName: 'Ava', lastName: 'Chan' },
    { id: 's2', firstName: 'Ben', lastName: 'Diaz' },
    { id: 's3', firstName: 'Cy', lastName: 'Eng' },
  ];
  const IDS = STUDENTS.map(s => s.id);
  const sec = (id, name, code) => ({ id, name, shortName: name, tags: [{ id, code, label: name }] });

  let n = 0;
  const sc = (tagId, score, date) => ({ assessmentId: 'a' + ++n, tagId, score, date });

  /* Inquiry (IN): Ava 2s (Developing), Ben 3s, Cy 4s. Evidence (EV): Ava 1s,
   Ben 2s, Cy not scored. Three scores each, so the rule (below Proficient,
   at least 3 scores) catches Ava on both and Ben on Evidence. */
  function setClass(mode) {
    n = 0;
    COURSES[CID] = { id: CID, name: 'Socials 9', gradingSystem: mode };
    _cache.students[CID] = STUDENTS;
    _cache.learningMaps[CID] = {
      subjects: [],
      sections: [sec('IN', 'Inquiry', 'IN1'), sec('EV', 'Evidence', 'EV1')],
      competencyGroups: [],
      _customized: true,
      _version: 1,
    };
    _cache.categories[CID] = [];
    const scores = {
      s1: [
        sc('IN', 2, '2026-09-05'),
        sc('IN', 2, '2026-09-20'),
        sc('IN', 2, '2026-11-03'),
        sc('EV', 1, '2026-09-08'),
        sc('EV', 1, '2026-10-08'),
        sc('EV', 1, '2026-11-08'),
      ],
      s2: [
        sc('IN', 3, '2026-09-10'),
        sc('IN', 3, '2026-11-10'),
        sc('IN', 3, '2026-11-12'),
        sc('EV', 2, '2026-09-11'),
        sc('EV', 2, '2026-09-12'),
        sc('EV', 2, '2026-09-13'),
      ],
      s3: [sc('IN', 4, '2026-09-01'), sc('IN', 4, '2026-11-01'), sc('IN', 4, '2026-11-02')],
    };
    _cache.scores[CID] = scores;
    _cache.assessments[CID] = Object.values(scores)
      .flat()
      .map(s => ({ id: s.assessmentId, title: s.assessmentId, date: s.date, tagIds: [s.tagId] }));
    _cache.statuses[CID] = {};
    _cache.rubrics[CID] = [];
    _cache.overrides[CID] = {};
    _cache.observations[CID] = {};
    _cache.courseConfigs[CID] = { calcMethod: 'average' };
    clearProfCache();
  }

  function dom(html) {
    return parseHTML(
      '<!doctype html><html><body><div id="root">' + html + '</div></body></html>',
    ).document.getElementById('root');
  }
  const texts = (el, sel) => Array.from(el.querySelectorAll(sel)).map(x => x.textContent);

  afterEach(() => {
    delete COURSES[CID];
  });

  describe('competencyMonthlyAverages', () => {
    beforeEach(() => {
      setClass('proficiency');
      // Two students; Ava in August and September, Ben in September and
      // November; nobody in October; Ben's December score is after today and
      // a 0 is no score.
      _cache.scores[CID] = {
        s1: [
          sc('IN', 1, '2026-08-30'),
          sc('IN', 3, '2026-09-05'),
          sc('IN', 2, '2026-09-20'),
          sc('IN', 0, '2026-10-01'),
        ],
        s2: [sc('IN', 3, '2026-09-10'), sc('IN', 4, '2026-11-03'), sc('IN', 2, '2026-12-01')],
      };
      _cache.assessments[CID] = Object.values(_cache.scores[CID])
        .flat()
        .map(s => ({ id: s.assessmentId, title: s.assessmentId, tagIds: [s.tagId] }));
      clearProfCache();
    });

    it("averages each student's month, then the class, skipping empty months", () => {
      expect(competencyMonthlyAverages(CID, ['s1', 's2'], { sectionId: 'IN' }, TODAY)).toEqual([
        { month: '2026-08', avg: 1, students: 1 },
        { month: '2026-09', avg: 2.75, students: 2 },
        { month: '2026-11', avg: 4, students: 1 },
      ]);
    });

    it("a score with no date takes its assessment's", () => {
      _cache.scores[CID].s1[0].date = '';
      _cache.assessments[CID][0].date = '2026-10-04';
      clearProfCache();
      const months = competencyMonthlyAverages(CID, ['s1'], { sectionId: 'IN' }, TODAY).map(m => m.month);
      expect(months).toEqual(['2026-09', '2026-10']);
    });

    it('prints the change in levels in a Proficiency class and in points of a percent otherwise', () => {
      expect(levelMoveText(CID, 1, 4)).toEqual({ text: '↑ 3.0', dir: 1 });
      expect(levelMoveText(CID, 2.75, 2.71)).toEqual({ text: '↓ 0.1', dir: -1 });
      COURSES[CID].gradingSystem = 'letter';
      expect(levelMoveText(CID, 1, 4)).toEqual({ text: '↑ 75', dir: 1 });
      COURSES[CID].gradingSystem = 'both';
      expect(levelMoveText(CID, 3, 3)).toEqual({ text: '→ 0', dir: 0 });
      expect(levelMoveText(CID, 0, 3)).toBeNull();
    });
  });
});
