/**
 * The rebuild's Class Results (features/class-results/model/, data-api/) against today's panel
 * (teacher/class-results.ts) on classes fast-check makes up: every average, middle, spread, count, list and chart must
 * say the same. tests/class-results-old-vs-new.test.js holds the ordinary class, the reading benchmark and the other
 * classes; this is the odd ones. FC_RUNS sets how many. It goes when the old panel does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { click, mount, unmount } from './helpers/gradebook-dom.js';
import { readAssessment, readCategories } from '../data-api/assessments.ts';
import { readResultRows } from '../data-api/resultRows.ts';
import {
  readBelow,
  readClassFigure,
  readCompletion,
  readCourseShare,
  readFeedback,
  readLevelCounts,
  readSpan,
  readStanding,
  readTrend,
} from '../data-api/results.ts';
import { readScoreSpread } from '../data-api/scoreSpread.ts';
import { subtitle } from '../features/class-results/model/heading.ts';
import { rowPicks } from '../features/class-results/model/picks.ts';
import { arcs, shareOf } from '../features/class-results/model/ring.ts';
import { across, bars } from '../features/class-results/model/spread.ts';
import { trendPlaces, trendWords } from '../features/class-results/model/trend.ts';
import { completionWords, scoredWords, strength, withoutName } from '../features/class-results/model/words.ts';

// Loaded before the page starts, as teacher/app.html does.
for (const file of ['teacher/assessment-copy.ts', 'teacher/class-results.ts'])
  runInThisContext(appSource(file), { filename: file });

const RUNS = Number(process.env.FC_RUNS) || 200;
const CLASS_SIZE = 14; // past the twelve a list shows before Show All
const RUBRIC = {
  id: 'R1',
  name: 'Lab',
  criteria: [
    { id: 'C1', name: 'Ideas', competencyId: 'T1', tagIds: ['T1'], displayOrder: 1 },
    { id: 'C2', name: 'Data', competencyId: 'T2', tagIds: ['T2'], displayOrder: 2 },
  ],
};

/* One student's mark on one piece. `part` is the share of the total a points mark is; above 1 is bonus. `outOf` is a
   total of their own. `levels` are for each competency or criterion. */
const level = fc.record({ level: fc.option(fc.integer({ min: 1, max: 4 })), mod: fc.constantFrom(-1, 0, 1) });
const mark = fc.record({
  levels: fc.tuple(level, level),
  part: fc.option(fc.oneof(fc.constantFrom(0, 0.5, 1, 1.2, 2), fc.double({ min: 0, max: 1, noNaN: true }))),
  outOf: fc.constantFrom(null, null, null, null, 8),
  status: fc.constantFrom(null, null, null, 'NS', 'EXC', 'LATE'),
  comment: fc.constantFrom('', '', 'Say more.'),
});
const piece = fc.record({
  kind: fc.constantFrom('proficiency', 'rubric', 'points', 'points', 'complete'),
  maxPoints: fc.oneof(fc.constantFrom(1, 7.5, 10), fc.integer({ min: 1, max: 100 })),
  tagIds: fc.subarray(['T1', 'T2']),
  date: fc.constantFrom('', '2026-10-01', '2026-10-01', '2026-11-05', '2025-12-01'),
  dueDate: fc.constantFrom('', '2026-11-20'),
  category: fc.nat(2), // past the class's last category: none
  marks: fc.array(mark, { minLength: CLASS_SIZE, maxLength: CLASS_SIZE }),
});
const madeUpClass = fc.record({
  gradingSystem: fc.constantFrom('proficiency', 'letter', 'both'),
  levelOrder: fc.constantFrom(undefined, 'asc'),
  students: fc.nat(CLASS_SIZE),
  categories: fc.array(fc.integer({ min: 0, max: 100 }), { maxLength: 2 }),
  pieces: fc.array(piece, { minLength: 1, maxLength: 4 }),
});

function entriesOf({ id, scoreMode, rubricId, tagIds, maxPoints, date }, { levels, part, outOf, comment }) {
  const keys = rubricId ? ['C1', 'C2'] : tagIds.length ? tagIds : [UNLINKED_TAG_ID];
  return keys.flatMap((tagId, i) => {
    let score = levels[i].level;
    // Points are kept to a quarter. Complete work is 1 or 0.
    if (scoreMode === 'points') score = part === null ? null : Math.round(part * (outOf ?? maxPoints) * 4) / 4;
    if (scoreMode === 'complete') score = part === null ? null : Number(part >= 0.5);
    if (score === null) return [];
    const mod = scoreMode === 'proficiency' ? normalizeScoreMod(score, levels[i].mod) : 0;
    const own = scoreMode === 'points' && outOf ? { outOf } : {};
    return [{ assessmentId: id, tagId, score, mod, date, note: i ? '' : comment, critNote: '', ...own }];
  });
}

function seed(cid, made) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem: made.gradingSystem };
  const tag = id => ({ id, code: id, label: 'Wording of ' + id, shortName: 'Short ' + id });
  _cache.learningMaps[cid] = {
    subjects: [{ id: 'SUB', name: 'Science' }],
    sections: ['T1', 'T2'].map(id => ({ id: 'sec' + id, subject: 'SUB', name: 'Group ' + id, tags: [tag(id)] })),
  };
  _cache.rubrics[cid] = [RUBRIC];
  _cache.categories[cid] = made.categories.map((weight, i) => ({
    id: 'c' + i,
    name: 'Cat ' + i,
    weight,
    displayOrder: i,
  }));
  const students = Array.from({ length: made.students }, (_, i) => 's' + i);
  _cache.students[cid] = students.map((id, i) => ({ id, firstName: 'Student', lastName: 'Number ' + i }));
  const work = made.pieces.map(({ kind, maxPoints, category, marks, ...a }, i) => ({
    ...a,
    id: 'a' + i,
    title: 'Work ' + i,
    scoreMode: kind === 'rubric' ? 'proficiency' : kind,
    maxPoints: kind === 'points' ? maxPoints : 1,
    categoryId: category < made.categories.length ? 'c' + category : null,
    ...(kind === 'rubric' && { rubricId: 'R1', tagIds: ['T1', 'T2'] }),
  }));
  _cache.assessments[cid] = work;
  _cache.courseConfigs[cid] = { levelOrder: made.levelOrder };
  _cache.statuses[cid] = {};
  _cache.scores[cid] = {};
  students.forEach((sid, s) => {
    _cache.scores[cid][sid] = work.flatMap((a, i) => {
      const each = made.pieces[i].marks[s];
      if (each.status) _cache.statuses[cid][sid + ':' + a.id] = each.status;
      return entriesOf(a, each);
    });
  });
}

const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const panel = () => document.getElementById('class-results');
const all = selector => [...panel().querySelectorAll(selector)];
const press = selector => click(panel().querySelector(selector));
const levelIn = el => Number(/--score-(\d)/.exec(el?.getAttribute('style') || '')?.[1] || 0);
const inStyle = (el, name) => new RegExp(`(?:^|;)${name}:([^;]+)`).exec(el.getAttribute('style') || '')?.[1];
const called = ids => ids.map(id => 'Student Number ' + id.slice(1));
/* A section's names, in its order. */
function listed(title) {
  const section = all('.cr-sec').find(s => text(s.querySelector('h3')).startsWith(title));
  return section ? [...section.querySelectorAll('.cr-stu')].map(text) : [];
}
const drawnArcs = () =>
  all('circle[stroke-dasharray]').map(c => [
    c.getAttribute('stroke-dasharray'),
    Number(c.getAttribute('stroke-dashoffset')) || 0,
  ]);
const madeArcs = (...ring) =>
  arcs(...ring)
    .filter(Boolean)
    .map(({ dashes, offset }) => [dashes, offset || 0]);

/* Where things are drawn, "28.8%" along a chart or 21.7 down the trend line, to within a tenth. A place that falls on a
   half is rounded two ways, as each page multiplies in its own order: a median of 2.875 out of 10 is 0.2875 of the way,
   and 0.2875 * 1000 is 287.5 (28.8%) where 0.2875 * 100 is 28.749999999999996 (28.7%). The trend line's
   heights are subtracted in two orders too. Only for places: a percent that a teacher reads is compared exactly. */
function samePlaces(made, drawn) {
  expect(made).toHaveLength(drawn.length);
  // In tenths, which are whole numbers.
  const tenths = place => Math.round(parseFloat(place) * 10);
  made.forEach((place, i) => {
    expect(Math.abs(tenths(place) - tenths(drawn[i])), `${place} here, ${drawn[i]} there`).toBeLessThanOrEqual(1);
  });
}

function sameHeading(cid, assessment, figure) {
  const { id: aid, scoring } = assessment;
  const category = readCategories(cid).find(c => c.id === assessment.categoryId)?.name ?? '';
  expect(subtitle({ assessment, category, share: readCourseShare(cid, aid), window: null })).toBe(
    text(all('.cr-sub')[0]),
  );
  const trend = readTrend(cid, aid);
  const drawn = all('.cr-trend-dots > span');
  expect(trend.map(p => (p.isThis ? 'This One' : p.day) + p.text)).toEqual(drawn.map(text));
  if (trend.length) {
    const line = all('.cr-trend')[0];
    expect(trendWords(category ? `Earlier in ${category}` : 'Earlier Work', trend)).toBe(
      line.getAttribute('aria-label'),
    );
    samePlaces(
      trendPlaces(trend).flatMap(({ x, y }) => [x, y]),
      line.querySelector('polyline').getAttribute('points').split(/[ ,]/),
    );
  }
  const stats = Object.fromEntries(
    all('.cr-stat').map(s => [text(s.querySelector('span')), text(s.querySelector('b'))]),
  );
  const { median = '—', lowest = '—', highest = '—', range = '—' } = readSpan(cid, aid) ?? {};
  const { scored, total } = readStanding(cid, aid);
  const says = { 'Class Average': figure.text || '—', Median: median };
  if (scoring === 'points') expect({ ...says, Lowest: lowest, Highest: highest }).toEqual(stats);
  if (scoring === 'levels') expect({ ...says, Range: range, Scored: `${scored} of ${total}` }).toEqual(stats);
  if (scoring !== 'complete') expect(figure.level).toBe(levelIn(all('.cr-stat b')[0]));
}

function sameLists(cid, aid) {
  const levels = readLevelCounts(cid, aid);
  const counts = all('.cr-dist .cr-cnt > div');
  if (counts.length) expect(levels.map(l => l.students.length + l.name)).toEqual(counts.map(text));
  const { missing, excused, late } = readStanding(cid, aid);
  const chips = [
    ['M', missing, 'Missing'],
    ['EXC', excused, 'Excused'],
    ['L', late, 'Late'],
  ];
  expect(chips.filter(([, ids]) => ids.length).map(([sign, ids, word]) => `${sign}${ids.length} ${word}`)).toEqual(
    all('.cr-chips .cr-chip:not(.cr-chip-lead)').map(text),
  );
  expect(called(missing)).toEqual(listed('Missing'));
  const below = readBelow(cid, aid);
  expect(below.map(b => called([b.studentId]) + (b.isMissing ? 'M' : b.text) + b.name)).toEqual(
    all('.cr-li-3').map(row => [...row.children].map(text).join('')),
  );
  expect(below.map(b => b.level)).toEqual(all('.cr-li-3 > b').map(levelIn));
}

function sameGrid(cid, aid) {
  const [byRubric, byCompetency] = ['rubric', 'competency'].map(by => readResultRows(cid, aid, by));
  const same = (by, rows) => {
    const most = Math.max(1, ...rows.flatMap(r => r.levels.map(l => l.students.length)));
    const cells = rows.flatMap(r => r.levels.map(l => l.students.length));
    expect(rows.map(r => r.name)).toEqual(all('.cr-gl').map(text));
    expect(cells.map(n => String(n || ''))).toEqual(all('.cr-cell').map(text));
    expect(cells.filter(Boolean).map(n => strength(n, most))).toEqual(
      all('button.cr-cell').map(b => Number(/ (\d+)%/.exec(b.getAttribute('style'))[1])),
    );
    expect(rows.map(r => [r.average.text || '—', r.average.level])).toEqual(
      all('.cr-gavg').map(b => [text(b), levelIn(b)]),
    );
    const picks = rowPicks(by, rows).filter(({ students }) => students.length);
    expect(picks.map(({ students, title }) => `${students.length} ${title}`)).toEqual(
      all('button.cr-cell').map(b => b.getAttribute('aria-label')),
    );
  };
  if (byRubric.length) {
    same('rubric', byRubric);
    if (!byCompetency.length) return;
    press('[data-cr="viewMenu"]');
    press('[data-v="competency"]');
  }
  same('competency', byCompetency);
}

function sameSpread(cid, aid) {
  const spread = readScoreSpread(cid, aid);
  expect(spread === null).toBe(!all('[data-cr="chartMenu"]').length);
  if (!spread) return;
  const choose = kind => {
    press('[data-cr="chartMenu"]');
    press(`[data-v="${kind}"]`);
  };
  choose('bars');
  const drawn = bars(spread);
  expect(drawn.map(b => b.points)).toEqual(all('.cr-bin-labels span').map(text));
  expect(drawn.map(b => (b.count ? scoredWords(b.count, b.points) : null))).toEqual(
    all('.cr-bin').map(b => b.getAttribute('aria-label')),
  );
  expect(drawn.flatMap(b => b.stack.map(s => [s.level, s.height + 'px']))).toEqual(
    all('.cr-stack i').map(i => [levelIn(i), inStyle(i, 'height')]),
  );
  const median = all('.cr-median-label')[0];
  expect(`Median ${spread.median.words}`).toBe(text(median));
  samePlaces([across(spread, spread.median.at)], [inStyle(median, 'left')]);
  choose('donut');
  const counts = spread.levels.map(l => l.students.length);
  const total = counts.reduce((sum, n) => sum + n, 0);
  expect(
    spread.levels.map(
      l => `${l.name}${l.points && ` · ${l.points}`}${l.students.length}${shareOf(l.students.length, total)}`,
    ),
  ).toEqual(all('.cr-lg').map(row => [...row.children].map(text).join('')));
  expect(madeArcs(counts, 64, 3)).toEqual(drawnArcs());
  choose('dots');
  // Not how high each dot is drawn: a bonus score stands on a full one here, and over it in today's panel.
  expect(spread.dots.map(d => [`${called([d.studentId])}, ${d.words}`, d.level])).toEqual(
    all('.cr-dotp').map(d => [d.getAttribute('title'), levelIn(d)]),
  );
  samePlaces(
    spread.dots.map(d => across(spread, d.at)),
    all('.cr-dotp').map(d => inStyle(d, 'left')),
  );
  // Today's panel writes a small total's middle point twice, one over the other.
  const ticks = new Map(all('.cr-ticks span').map(t => [text(t), inStyle(t, 'left')]));
  expect(spread.ticks.map(t => t.words)).toEqual([...ticks.keys()]);
  samePlaces(
    spread.ticks.map(t => across(spread, t.at)),
    [...ticks.values()],
  );
}

function sameCompletion(cid, aid, figure) {
  const done = readCompletion(cid, aid);
  const { complete, missing, incomplete, excused, unmarked } = done;
  expect(figure.text || '—').toBe(text(all('.cr-ring-mid b')[0]));
  expect(completionWords(done)).toBe(all('.cr-ring svg')[0].getAttribute('aria-label'));
  expect(
    madeArcs(
      [complete, incomplete, unmarked, missing, excused].map(ids => ids.length),
      52,
      2,
    ),
  ).toEqual(drawnArcs());
  expect(called(incomplete)).toEqual(listed('Incomplete'));
  expect(called(unmarked)).toEqual(listed('Unmarked'));
  expect(called([...missing, ...excused])).toEqual(listed('Missing or Excused'));
  expect(called(complete)).toEqual(listed('Complete'));
}

let classes = 0;
function sameClass(made) {
  const cid = 'results' + classes++; // a new class each time: nothing kept from the last one
  mount(() => seed(cid, made), { course: cid });
  try {
    for (const { id: aid } of _cache.assessments[cid]) {
      ClassResults.close();
      ClassResults.open(cid, aid, {});
      const feedback = readFeedback(cid, aid);
      const without = panel().querySelector('[data-cr="toggleWithout"]');
      if (without) expect(text(without)).toBe(withoutName(feedback.without.length, false));
      for (const more of ['showAll', 'toggleWithout', 'toggleDone'])
        if (panel().querySelector(`[data-cr="${more}"]`)) press(`[data-cr="${more}"]`);
      const assessment = readAssessment(cid, aid);
      const figure = readClassFigure(cid, aid);
      sameHeading(cid, assessment, figure);
      if (assessment.scoring === 'complete') sameCompletion(cid, aid, figure);
      else {
        sameLists(cid, aid);
        expect(called(feedback.without)).toEqual(listed('Feedback Written'));
      }
      if (assessment.scoring === 'levels') sameGrid(cid, aid);
      if (assessment.scoring === 'points') sameSpread(cid, aid);
    }
  } finally {
    ClassResults.close();
    unmount();
    _clearCourseLocalState(cid); // or thousands of classes fill the memory
  }
}

it(`says the same as today's panel on ${RUNS} made-up classes`, { timeout: 20000 + RUNS * 200 }, async () => {
  await fc.assert(fc.property(madeUpClass, sameClass), { numRuns: RUNS });
});

it('takes a median on a half as in the same place, whichever way it was rounded', () => {
  // 0, 0.75, 5 and 20 out of 10, one student with no mark. Their median is 2.875: 28.75% of the way along.
  const marks = [0, null, 2, 0.0625, 0.5].map(part => ({
    levels: [{}, {}],
    part,
    outOf: null,
    status: null,
    comment: '',
  }));
  const points = { kind: 'points', maxPoints: 10, tagIds: [], date: '', dueDate: '', category: 0, marks };
  sameClass({ gradingSystem: 'proficiency', levelOrder: 'asc', students: 5, categories: [], pieces: [points] });
});
