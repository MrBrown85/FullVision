/**
 * The new Class Results' reads (data-api/) against today's panel (teacher/class-results.ts) on the same class: every
 * figure, count, list and chart must say the same thing, in all three grading styles and in either level order. It goes
 * when the old panel does.
 */
import { runInThisContext } from 'node:vm';
import './setup.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appSource } from './helpers/app-source.js';
import { mount, unmount, click } from './helpers/gradebook-dom.js';
import { readBenchmark } from '../data-api/benchmark.ts';
import { findCopies } from '../data-api/copies.ts';
import { readObservationsOn } from '../data-api/observations.ts';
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

// Loaded before the page starts, as teacher/app.html does.
for (const file of ['teacher/assessment-copy.ts', 'teacher/class-results.ts'])
  runInThisContext(appSource(file), { filename: file });

const day = n => '2026-10-' + String(n).padStart(2, '0');
const work = (id, scoreMode, date, more) => ({
  id,
  title: 'Work ' + id,
  scoreMode,
  tagIds: ['T1'],
  date: day(date),
  categoryId: 'labs',
  ...more,
});
const RUBRIC = {
  id: 'R1',
  name: 'Lab',
  criteria: [
    { id: 'C1', name: 'Ideas', competencyId: 'T1', tagIds: ['T1'], displayOrder: 1 },
    { id: 'C2', name: 'Data', competencyId: 'T2', tagIds: ['T2'], displayOrder: 2 },
  ],
};
const ASSESSMENTS = [
  work('first', 'proficiency', 10),
  work('two', 'proficiency', 11, { tagIds: ['T1', 'T2'] }),
  work('rubric', 'proficiency', 12, { tagIds: ['T1', 'T2'], rubricId: 'R1' }),
  work('ten', 'points', 13, { maxPoints: 10 }),
  work('long', 'points', 14, { maxPoints: 45 }),
  work('done', 'complete', 15, { maxPoints: 1 }),
  work('nobody', 'proficiency', 16),
  work('nopoints', 'points', 17, { maxPoints: 20 }),
];
/* [assessment, competency or criterion, score, + or −, comment on it]. s5 has none. */
const MARKS = {
  s0: [
    ['first', 'T1', 4],
    ['two', 'T1', 2],
    ['two', 'T2', 3, 1],
    ['rubric', 'C1', 3],
    ['rubric', 'C2', 4],
    ['ten', 'T1', 8.5],
    ['long', 'T1', 31.5],
  ],
  s1: [
    ['first', 'T1', 3, -1],
    ['two', 'T1', 4],
    ['rubric', 'C1', 2, 0, 'Say more.'],
    ['rubric', 'C2', 1],
    ['ten', 'T1', 0],
    ['long', 'T1', 45],
  ],
  s2: [
    ['first', 'T1', 1],
    ['ten', 'T1', 25],
    ['long', 'T1', 12],
  ],
  s3: [
    ['first', 'T1', 2, 1],
    ['two', 'T2', 1],
    ['rubric', 'C1', 2],
    ['ten', 'T1', 4],
  ],
  s4: [
    ['first', 'T1', 2],
    ['ten', 'T1', 4],
    ['long', 'T1', 30],
  ],
  s5: [],
};
const STATUSES = {
  s1: { two: 'LATE', ten: 'LATE' },
  s2: { two: 'NS', first: 'EXC' },
  s3: { long: 'NS', done: 'EXC' },
  s4: { rubric: 'NS', done: 'NS' },
};
const DONE = { s0: 'complete', s1: 'incomplete', s2: 'complete' };

function seed(cid, gradingSystem, more = {}) {
  COURSES[cid] = { id: cid, name: 'Science 10', gradingSystem, ...more.course };
  const tag = id => ({ id, code: id, label: 'Wording of ' + id, shortName: 'Short ' + id });
  _cache.learningMaps[cid] = {
    subjects: [{ id: 'SUB', name: 'Science' }],
    sections: ['T1', 'T2'].map(id => ({ id: 'sec' + id, subject: 'SUB', name: 'Group ' + id, tags: [tag(id)] })),
  };
  _cache.categories[cid] = [{ id: 'labs', name: 'Labs', weight: 100, displayOrder: 1 }];
  _cache.rubrics[cid] = [RUBRIC];
  const names = ['Ava Adams', 'Ben Brown', 'Cy Chan', 'Dee Dhaliwal', 'Eli Evans', 'Fay Fung'].map(n => n.split(' '));
  _cache.students[cid] = names.map(([firstName, lastName], i) => ({ id: 's' + i, firstName, lastName }));
  _cache.assessments[cid] = more.assessments || ASSESSMENTS;
  _cache.scores[cid] = Object.fromEntries(
    Object.entries(MARKS).map(([sid, marks]) => [
      sid,
      marks.map(([assessmentId, tagId, score, mod = 0, critNote = '']) => ({
        assessmentId,
        tagId,
        score,
        mod,
        critNote,
        date: day(10),
        note: '',
      })),
    ]),
  );
  _cache.statuses[cid] = {};
  for (const [sid, byWork] of Object.entries(STATUSES))
    for (const [aid, status] of Object.entries(byWork)) _cache.statuses[cid][sid + ':' + aid] = status;
  _cache.courseConfigs[cid] = more.config || {};
}

const text = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const panel = () => document.getElementById('class-results');
const all = selector => [...panel().querySelectorAll(selector)];
const names = cid => new Map(getStudents(cid).map(s => [s.id, displayName(s)]));
const levelIn = el => Number(/--score-(\d)/.exec(el?.getAttribute('style') || '')?.[1] || 0);
/** A section's names, in its order. */
function listed(title) {
  const section = all('.cr-sec').find(s => text(s.querySelector('h3')).startsWith(title));
  return section ? [...section.querySelectorAll('.cr-stu')].map(text) : [];
}
const show = (cid, aid) => {
  ClassResults.close();
  ClassResults.open(cid, aid, {});
  for (const more of ['showAll', 'toggleWithout', 'toggleDone']) {
    const button = panel().querySelector(`[data-cr="${more}"]`);
    if (button) click(button);
  }
};
const open = (cid, style, more) => {
  mount(() => seed(cid, style, more), { course: cid });
  for (const [sid, mark] of Object.entries(DONE)) Grader.setMark(cid, sid, 'done', mark);
  PageGradebook.render();
};
const stats = () =>
  Object.fromEntries(all('.cr-stat').map(s => [text(s.querySelector('span')), text(s.querySelector('b'))]));

afterEach(() => {
  ClassResults.close();
  unmount();
});

describe.each([
  ['proficiency', {}],
  ['letter', {}],
  ['both', {}],
  ['proficiency', { levelOrder: 'asc' }],
])('a %s class %o', (style, config) => {
  const cid = 'r-' + style + (config.levelOrder || '');

  it('says the same of every piece of work (F1 F5)', () => {
    open(cid, style, { config });
    const who = names(cid);
    const called = ids => ids.map(id => who.get(id));
    const seen = { trend: 0, below: 0, grid: 0, without: 0 };
    for (const { id: aid, scoreMode } of ASSESSMENTS) {
      show(cid, aid);
      const [figure, span, standing] = [readClassFigure, readSpan, readStanding].map(read => read(cid, aid));
      const share = readCourseShare(cid, aid);
      expect(text(panel().querySelector('.cr-sub')).includes('of the course grade'), aid).toBe(share !== null);
      if (share !== null) expect(text(panel().querySelector('.cr-sub'))).toContain(`${share}% of the course grade`);
      const { 'Class Average': average, ...rest } = stats();
      if (scoreMode !== 'complete') expect(figure.text || '—', aid).toBe(average);
      if (scoreMode === 'points')
        expect(rest, aid).toEqual({
          Median: span?.median ?? '—',
          Lowest: span?.lowest ?? '—',
          Highest: span?.highest ?? '—',
        });
      if (scoreMode === 'proficiency')
        expect(rest, aid).toEqual({
          Median: span?.median ?? '—',
          Range: span?.range ?? '—',
          Scored: `${standing.scored} of ${standing.total}`,
        });
      const trend = readTrend(cid, aid);
      seen.trend += trend.length;
      const drawn = all('.cr-trend-dots > span');
      expect(trend.map(p => (p.isThis ? 'This One' : p.day) + p.text)).toEqual(drawn.map(text));
      expect(trend.map(p => p.title)).toEqual(drawn.map(d => d.getAttribute('title')));
      if (scoreMode === 'complete') continue;
      const levels = readLevelCounts(cid, aid);
      const counts = all('.cr-dist .cr-cnt > div');
      if (counts.length) expect(levels.map(l => l.students.length + l.name)).toEqual(counts.map(text));
      const chips = all('.cr-chips .cr-chip:not(.cr-chip-lead)').map(text);
      const kinds = [
        ['M', standing.missing, 'Missing'],
        ['EXC', standing.excused, 'Excused'],
        ['L', standing.late, 'Late'],
      ];
      expect(chips).toEqual(kinds.filter(k => k[1].length).map(([mark, ids, word]) => `${mark}${ids.length} ${word}`));
      expect(called(standing.missing)).toEqual(listed('Missing'));
      const below = readBelow(cid, aid);
      seen.below += below.length;
      expect(below.map(b => who.get(b.studentId) + (b.isMissing ? 'M' : b.text) + b.name)).toEqual(
        all('.cr-li-3').map(row => [...row.children].map(text).join('')),
      );
      expect(below.map(b => b.level)).toEqual(all('.cr-li-3 > b').map(levelIn));
      const feedback = readFeedback(cid, aid);
      seen.without += feedback.without.length;
      expect(called(feedback.without)).toEqual(listed('Feedback Written'));
    }
    expect(Object.entries(seen).filter(([key, n]) => key !== 'grid' && !n)).toEqual([]);
  });

  it('says the same in the results by rubric and by competency', () => {
    open(cid, style, { config });
    const same = by => {
      const rows = readResultRows(cid, 'rubric', by);
      expect(rows).toHaveLength(2);
      expect(rows.map(r => r.name)).toEqual(all('.cr-gl').map(text));
      expect(rows.flatMap(r => r.levels.map(l => String(l.students.length || '')))).toEqual(all('.cr-cell').map(text));
      expect(rows.map(r => r.average.text || '—')).toEqual(all('.cr-gavg').map(text));
      expect(rows.map(r => r.average.level)).toEqual(all('.cr-gavg').map(levelIn));
    };
    show(cid, 'rubric');
    same('rubric');
    click(panel().querySelector('[data-cr="viewMenu"]'));
    click(panel().querySelector('[data-v="competency"]'));
    same('competency');
    expect(readResultRows(cid, 'first', 'rubric')).toEqual([]);
    expect(readResultRows(cid, 'first', 'competency')).toHaveLength(1);
  });

  it.each(['ten', 'long'])('spreads the scores the same way: %s (E1 E4)', aid => {
    open(cid, style, { config });
    const who = names(cid);
    show(cid, aid);
    const spread = readScoreSpread(cid, aid);
    const isDown = spread.levels[0].level === 4;
    const bands = isDown ? [...spread.bands].reverse() : spread.bands;
    expect(bands.map(b => b.points)).toEqual(all('.cr-bin-labels span').map(text));
    expect(bands.map(b => String(b.students.length || ''))).toEqual(
      all('.cr-bin').map(b => text(b.querySelector('b'))),
    );
    expect(bands.flatMap(b => (isDown ? [...b.parts].reverse() : b.parts).map(p => p.level))).toEqual(
      all('.cr-stack i').map(levelIn),
    );
    expect(`Median ${spread.median.words}`).toBe(text(panel().querySelector('.cr-median-label')));
    const choose = kind => {
      click(panel().querySelector('[data-cr="chartMenu"]'));
      click(panel().querySelector(`[data-v="${kind}"]`));
    };
    choose('donut');
    expect(spread.levels.map(l => `${l.name}${l.points ? ` · ${l.points}` : ''}${l.students.length}`)).toEqual(
      all('.cr-lg').map(row => text(row.children[1]) + text(row.querySelector('b'))),
    );
    choose('dots');
    const x = at => String(Math.round((isDown ? 1 - at : at) * 1000) / 10);
    const at = el => String(Math.round(parseFloat(/left:([\d.]+)%/.exec(el.getAttribute('style'))[1]) * 10) / 10);
    const dots = all('.cr-dotp');
    expect(spread.dots.map(d => `${who.get(d.studentId)}, ${d.words}`)).toEqual(dots.map(d => d.getAttribute('title')));
    expect(spread.dots.map(d => d.level)).toEqual(dots.map(levelIn));
    expect(spread.dots.map(d => x(d.at))).toEqual(dots.map(at));
    expect(spread.ticks.map(t => t.words + '@' + x(t.at))).toEqual(
      all('.cr-ticks span').map(t => text(t) + '@' + at(t)),
    );
  });

  it('says the same of Complete/Incomplete work', () => {
    open(cid, style, { config });
    const who = names(cid);
    show(cid, 'done');
    const done = readCompletion(cid, 'done');
    expect(readClassFigure(cid, 'done').text).toBe(text(panel().querySelector('.cr-ring-mid b')));
    expect(all('.cr-crow').map(r => Number(text(r.querySelector('b:last-child'))))).toEqual(
      [done.complete, done.missing, done.incomplete, done.excused, done.unmarked].map(ids => ids.length),
    );
    const called = ids => ids.map(id => who.get(id));
    expect(called(done.incomplete)).toEqual(listed('Incomplete'));
    expect(called(done.unmarked)).toEqual(listed('Unmarked'));
    expect(called([...done.missing, ...done.excused])).toEqual(listed('Missing or Excused'));
    expect(called(done.complete)).toEqual(listed('Complete'));
  });

  it('says the same on the average’s card', () => {
    open(cid, style, { config });
    for (const { id: aid, scoreMode } of ASSESSMENTS) {
      const card = document.createElement('div');
      card.innerHTML = ClassResults.cardHtml(
        cid,
        getStudents(cid),
        getAssessments(cid).find(a => a.id === aid),
      );
      const figure = readClassFigure(cid, aid);
      expect([figure.text || '—', figure.word].filter(Boolean).join(' '), aid).toBe(
        text(card.querySelector('.gb-tip-grade')),
      );
      const { scored, total } = readStanding(cid, aid);
      expect(`${scored} of ${total} scored`).toBe(text(card.querySelector('.gb-tip-note')));
      if (scoreMode === 'complete' || !figure.text) continue;
      const span = readSpan(cid, aid);
      expect([...card.querySelectorAll('.gb-tip-stats b')].map(text)).toEqual(
        scoreMode === 'points' ? [span.median, span.lowest, span.highest] : [span.median, span.range],
      );
    }
  });
});

it('says the same of a reading benchmark', () => {
  const cid = 'r-dibels';
  open(cid, 'proficiency', { assessments: [work('orf', 'dibels', 20)] });
  const scores = {
    s0: { boy: [100, 5], moy: [135, 2] },
    s1: { boy: [130, 3], moy: [90, 9] },
    s2: { boy: [150, null], moy: [160, null] },
    s3: { moy: [60, 12] },
  };
  for (const [sid, windows] of Object.entries(scores))
    for (const [period, [orfWrc, orfErrors]] of Object.entries(windows))
      saveDibelsScore(cid, sid, 'orf', period, { orfWrc, orfErrors });
  show(cid, 'orf');
  const who = names(cid);
  const { total, windows, latest, moves } = readBenchmark(cid, 'orf');
  expect(stats()).toEqual({
    'Median Words Correct': latest.words,
    'Median Accuracy': latest.accuracy,
    Tested: `${latest.tested} of ${total}`,
  });
  expect(latest.levels.map(l => l.readers.length + l.name)).toEqual(all('.cr-dist .cr-cnt > div').map(text));
  expect(windows.map(w => w.name)).toEqual(all('.cr-win > span').map(text));
  expect(
    windows.flatMap(w => w.levels.filter(l => l.readers.length).map(l => `${l.readers.length} ${l.name} at ${w.name}`)),
  ).toEqual(all('.cr-seg').map(s => s.getAttribute('aria-label')));
  expect(all('.cr-moved b').map(text)).toEqual([`↑ ${moves.up}`, String(moves.same), `↓ ${moves.down.length}`]);
  const intensive = latest.levels.find(l => l.level === 1).readers;
  const lines = [...intensive].sort((a, b) => a.correct - b.correct).map(r => who.get(r.studentId) + r.words);
  const rows = all('.cr-li').map(text);
  expect(rows).toEqual([...lines, ...moves.down.map(m => `${who.get(m.studentId)}${m.from.name}→${m.to.name}`)]);
});

it('lists the observations about a piece of work, newest first', () => {
  const cid = 'r-seen';
  open(cid, 'proficiency');
  const add = (sid, note, sentiment, aid) =>
    addQuickOb(cid, sid, note, [], sentiment, null, aid && { assessmentId: aid, assessmentTitle: aid });
  add('s0', 'Kept at it', 'strength', 'first');
  add('s1', 'Left early', 'concern', 'first');
  add('s2', 'About other work', null, 'two');
  add('s3', 'About nothing', null, null);
  show(cid, 'first');
  const who = names(cid);
  const seen = readObservationsOn(cid, 'first');
  expect(seen).toHaveLength(2);
  expect(seen.map(o => `${who.get(o.studentId)} ${o.text}`)).toEqual(all('.cr-obs > span:last-child').map(text));
});

it('finds the same work in the other classes, in their order', async () => {
  const linked = ASSESSMENTS.map(a => ({ ...a, copyGroup: a.id === 'first' ? 'G' : null }));
  open('x1', 'proficiency', { assessments: linked, course: { displayOrder: 1 } });
  localStorage.setItem('gb-demo-mode', '1');
  localStorage.setItem('gb-demo-mode-token', 'a-token-for-this-test');
  // Demo Mode has every class on this device, and reads each from there.
  seed('x3', 'letter', { assessments: linked, course: { displayOrder: 3, name: 'Third' } });
  seed('x2', 'both', { assessments: linked, course: { displayOrder: 2, name: 'Second' } });
  seed('x4', 'both', { assessments: linked, course: { displayOrder: 0, name: 'Gone', archived: true } });
  seed('x5', 'both', { course: { displayOrder: 0, name: 'Never Copied' } });
  for (const id of ['x2', 'x3', 'x4', 'x5'])
    for (const part of ['students', 'assessments', 'scores', 'statuses'])
      ClassCopies.set(part, id, JSON.stringify(_cache[part][id]));
  ClassResults.open('x1', 'first', {});
  await vi.waitFor(() => expect(all('#cr-others .cr-cmpr')).toHaveLength(3));
  const copies = await findCopies('x1', 'first');
  expect(copies.map(c => c.className + readClassFigure(c.classId, c.assessmentId).text)).toEqual(
    all('#cr-others .cr-cmpr').slice(1).map(text),
  );
  expect(await findCopies('x1', 'two')).toEqual([]);
});
