/**
 * A Draft assessment never counts toward a grade (docs/decisions/2026-12-23-drafts-count-toward-no-grade.md), even
 * one with a mark on it: each figure is what it is with no draft in the class, in all three grading styles. A mark can reach a draft
 * from another device or a restore; the screens don't offer it.
 */
import './setup.js';
import { afterEach, describe, expect, it } from 'vitest';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';

const CID = 'draft-counts';
const KID = 's1';
const DRAFT = 'draft';
const T = 'T1';
const CRITERION = 'crit1';
const score = (assessmentId, tagId, value) => ({ assessmentId, tagId, score: value, date: '2026-10-05' });
const POINTS = { scoreMode: 'points', maxPoints: 10 };

/** The marks a draft can hold: what the piece is, the score on it, its status. */
const MARKS = {
  points: { piece: POINTS, score: score(DRAFT, T, 2) },
  'a level': { piece: { scoreMode: 'proficiency' }, score: score(DRAFT, T, 1) },
  'a rubric level': { piece: { scoreMode: 'proficiency', rubricId: 'r1' }, score: score(DRAFT, CRITERION, 1) },
  Missing: { piece: POINTS, status: 'NS' },
};

function seed(gradingSystem, mark, isDraft = true) {
  const piece = { id: DRAFT, title: 'Lab', tagIds: [T], categoryId: 'c1', date: '2026-10-05', isDraft };
  seedClass(CID, {
    students: [{ id: KID, firstName: 'Kid', lastName: 'One' }],
    categories: [{ id: 'c1', name: 'Work', weight: 100 }],
    rubrics: [{ id: 'r1', name: 'R', criteria: [{ id: CRITERION, name: 'C', tagIds: [T] }] }],
    learningMaps: {
      subjects: [{ id: 'SUB', name: 'Science' }],
      sections: [{ id: 'sec1', subject: 'SUB', name: 'Question', tags: [{ id: T, label: 'Question' }] }],
      _customized: true,
    },
    assessments: [
      { id: 'quiz', title: 'Quiz', tagIds: [T], categoryId: 'c1', date: '2026-10-01', ...POINTS },
      ...(mark ? [{ ...piece, ...mark.piece }] : []),
    ],
    scores: { [KID]: [score('quiz', T, 8), ...(mark?.score ? [mark.score] : [])] },
    statuses: mark?.status ? { [KID + ':' + DRAFT]: mark.status } : {},
  });
  Object.assign(COURSES[CID], { gradingSystem, gradeLevel: '10' });
}

const figures = () => ({
  summary: studentGradeSummary(CID, KID),
  overall: getOverallProficiency(CID, KID),
  course: getCourseLetterData(CID, KID),
  category: getCategoryAverage(CID, KID, 'c1'),
  shares: categoryCourseShares(CID, KID),
  competency: getTagProficiency(CID, KID, T),
  evidence: getTagScores(CID, KID, T).map(entry => entry.assessmentId),
  section: getSectionProficiency(CID, KID, 'sec1'),
  growth: studentGrowthLine(CID, KID, [T]),
  classAverage: classGradeSummary(CID, [KID]),
});

afterEach(() => {
  setActiveTerm(CID, null);
  clearClass(CID);
});

describe.each(['proficiency', 'letter', 'both'])('a %s class', style => {
  it.each(Object.keys(MARKS))('counts nothing of a draft marked with %s', kind => {
    seed(style);
    const without = figures();
    expect(without.evidence).toEqual(['quiz']);
    seed(style, MARKS[kind]);
    expect(figures()).toEqual(without);
  });

  it('counts the same piece once it is assigned', () => {
    seed(style, MARKS.points);
    const before = figures().summary;
    saveAssessments(
      CID,
      getAssessments(CID).map(piece => ({ ...piece, isDraft: false })),
    );
    const assigned = figures();
    expect(assigned.summary).not.toEqual(before);
    expect(assigned.evidence).toContain(DRAFT);
  });
});

describe.each(['letter', 'both'])('what a piece is worth in a %s class', style => {
  const piece = id => getAssessments(CID).find(each => each.id === id);
  const shareOf = id => assessmentCategoryShare(CID, piece(id));

  it("leaves other drafts out of a piece's share, as Class Results' % of the course grade does", () => {
    seed(style, MARKS.points);
    expect(shareOf('quiz').parts.map(part => part.id)).toEqual(['quiz']);
    expect(shareOf('quiz').share).toBe(1);
    expect(assessmentCourseShare(CID, piece('quiz'))).toBe(100);
    seed(style, MARKS.points, false);
    expect(shareOf('quiz').share).toBe(0.5);
    expect(assessmentCourseShare(CID, piece('quiz'))).toBe(50);
  });

  it("shows a draft's own share beside the assigned work", () => {
    seed(style, MARKS.points);
    expect(shareOf(DRAFT).parts.map(({ id, share }) => [id, share])).toEqual([
      [DRAFT, 0.5],
      ['quiz', 0.5],
    ]);
  });

  it('leaves drafts out of the earlier work in Class Results', () => {
    const earlier = () =>
      earlierInCategory(CID, { ...piece('quiz'), date: '2026-10-09' }).map(row => row.assessment.id);
    seed(style, MARKS.points, false);
    _cache.assessments[CID].push({ ...piece('quiz'), id: 'first', date: '2026-09-20' });
    _cache.scores[CID][KID].push({ ...score('first', T, 6), date: '2026-09-20' });
    clearProfCache();
    expect(earlier()).toEqual([DRAFT, 'first']);
    piece(DRAFT).isDraft = true;
    expect(earlier()).toEqual(['first']);
  });
});

it('counts nothing of a marked draft as of a report either', () => {
  const terms = [{ ordinal: 1, label: 'Report 1', startsOn: '2026-09-01', endsOn: '2026-11-15' }];
  const was = globalThis.getReportingTerms;
  globalThis.getReportingTerms = () => terms;
  try {
    seed('both');
    setActiveTerm(CID, 1);
    const without = figures();
    seed('both', MARKS.points);
    expect(getActiveTerm(CID).ordinal).toBe(1);
    expect(figures()).toEqual(without);
  } finally {
    globalThis.getReportingTerms = was;
  }
});

it('keeps a score whose assessment has been deleted', () => {
  seed('both');
  const kept = figures();
  _cache.scores[CID][KID].push(score('deleted', T, 2));
  clearProfCache();
  expect(getTagScores(CID, KID, T).map(entry => entry.assessmentId)).toEqual([...kept.evidence, 'deleted']);
});
