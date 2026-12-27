/**
 * Grades: a mark kept by the new data layer (layer/) counts as it should once the grade math has it.
 * The answers are worked by hand, or are the committed golden grades.
 */
import './setup.js';
import { readFileSync } from 'fs';
import { afterEach, expect, it, vi } from 'vitest';
import { clearClass, seedClass } from './helpers/pin-save-paths.js';
import {
  FROZEN_AT,
  GOLDEN,
  canonical,
  differences,
  loadDemoClass,
  loadEvalClass,
  recordClass,
} from './helpers/golden-grades.js';
import { marksForMath } from '../layer/for-math.ts';

const CID = 'new-layer';

afterEach(() => {
  vi.useRealTimers();
  clearClass(CID);
  localStorage.clear();
  clearProfCache();
});

const mark = (parts, given) => ({
  parts: Object.fromEntries(parts.map((part, n) => [n, part])),
  returned: given ? { given } : {},
});

/** The class's marks as the new layer keeps them, given to the grade math. */
function giveToMath(cid, marks, which = 'all') {
  const works = getAssessments(cid).map(a => ({
    id: a.id,
    date: a.date || '',
    scoring: { points: 'points', complete: 'complete' }[a.scoreMode] || 'levels',
    competencies: a.tagIds || [],
  }));
  const { scores, statuses } = marksForMath(works, marks, which, courseToday(cid));
  _cache.scores[cid] = scores;
  _cache.statuses[cid] = statuses;
  clearProfCache();
}

function quizOnTwoCompetencies() {
  const competencies = ['t1', 't2'];
  seedClass(CID, {
    students: [{ id: 'ada', firstName: 'Ada', lastName: 'L' }],
    assessments: [
      { id: 'quiz', title: 'Quiz', date: '2026-10-01', scoreMode: 'points', maxPoints: 10, tagIds: competencies },
    ],
    learningMaps: {
      subjects: [{ id: 's', name: 'Science' }],
      competencyGroups: [],
      sections: competencies.map(id => ({ id, name: id, subject: 's', tags: [{ id, label: id }] })),
    },
  });
  return () => competencies.map(id => getSectionProficiency(CID, 'ada', id));
}

// Ada's quiz is out of 9, not 10 (Colin, Dec 5: a student can have "a different total than the rest of the class").
// 8 of 9 is 88.9%, and Extending starts at 86%; 8 of 10 would be Proficient.
it('a points score counts for every competency on the work, out of their own total', () => {
  const levels = quizOnTwoCompetencies();
  giveToMath(CID, { 'ada/quiz': mark([{ part: 'score', put: { points: 8, outOf: 9 } }]) });
  expect(levels()).toEqual([4, 4]);
});

// 5 of 10 was returned and is Developing; the 9 typed since is a Draft.
it('returned grades hold the score the student was given, never the Draft over it, and none once taken back', () => {
  const levels = quizOnTwoCompetencies();
  const nine = [{ part: 'score', put: { points: 9, outOf: null } }];
  giveToMath(CID, { 'ada/quiz': mark(nine, [{ part: 'score', put: { points: 5, outOf: null } }]) }, 'returned');
  expect(levels()).toEqual([2, 2]);
  giveToMath(CID, { 'ada/quiz': mark(nine) }, 'returned');
  expect(levels()).toEqual([0, 0]);
});

/* ── The golden grades, read through the new layer ── */

const STATUS = { NS: 'missing', EXC: 'excused', LATE: 'late' };

/** What the old layer holds for a class, as the new one keeps it: a score once, and each level under its row. */
function asKept(cid) {
  const parts = {};
  const keep = (sid, aid, part) => (parts[`${sid}/${aid}`] ??= []).push(part);
  for (const a of getAssessments(cid)) {
    for (const [sid, entries] of Object.entries(getScores(cid))) {
      const own = entries.filter(e => e.assessmentId === a.id);
      const scored = own.find(e => e.score != null);
      if (scored && a.scoreMode === 'points') {
        keep(sid, a.id, { part: 'score', put: { points: scored.score, outOf: scored.outOf ?? null } });
      } else if (scored && a.scoreMode === 'complete') {
        keep(sid, a.id, { part: 'score', put: { complete: scored.score > 0 } });
      } else {
        const about = e => (e.tagId === 'overall' ? {} : { [a.rubricId ? 'criterion' : 'competency']: e.tagId });
        const levels = own.filter(e => e.score > 0);
        levels.forEach(e => keep(sid, a.id, { part: 'level', ...about(e), put: { level: e.score, sign: e.mod || 0 } }));
      }
    }
  }
  for (const [key, status] of Object.entries(getAssignmentStatuses(cid))) {
    keep(...key.split(':'), { part: 'status', put: STATUS[status] });
  }
  return Object.fromEntries(Object.entries(parts).map(([key, own]) => [key, mark(own)]));
}

it('the golden grades come out the same through the new layer', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(FROZEN_AT));
  const classes = {};
  for (const [name, load] of [
    ['demo-science-8', loadDemoClass],
    ['eval-history-12', loadEvalClass],
  ]) {
    const cid = load();
    giveToMath(cid, asKept(cid));
    classes[name] = recordClass(cid).record;
  }
  const golden = JSON.parse(readFileSync(GOLDEN, 'utf-8'));
  expect(differences(golden, canonical({ frozenAt: FROZEN_AT, classes }, ''))).toEqual([]);
});
