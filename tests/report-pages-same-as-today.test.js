/**
 * The cards after a printed report, Progress in One Area and Next Steps, as the new page says them, against today's really
 * drawn: made-up classes in every grading style, each student in two reports, from what has been returned. It goes when the
 * old page does.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { noteChoice } from '../data-api/changes.ts';
import { readReportCard } from '../data-api/reportCard.ts';
import { readReportFeedback } from '../data-api/reportFeedback.ts';
import { readReportSaid } from '../data-api/reportSaid.ts';
import { nextSteps, progress } from '../features/print-reports/model/said.ts';
import { choose } from '../features/print-reports/model/setup.ts';
import { madeSetup } from '../features/print-reports/tests/made.ts';
import { Card } from '../features/print-reports/web/Cards.tsx';
import { chance, makeClass, STYLES } from './helpers/report-card-classes.js';
import { text } from './helpers/report-card-drawn.js';

const old = { document: globalThis.document, isDemoMode: globalThis.isDemoMode };
beforeAll(() => {
  globalThis.document = parseHTML('<html><body></body></html>').document;
  globalThis.isDemoMode = () => true;
  vi.useFakeTimers({ now: new Date('2027-01-10T19:00:00Z'), toFake: ['Date'] });
});
afterAll(() => {
  vi.useRealTimers();
  Object.assign(globalThis, old);
  localStorage.clear();
});

const SIX = RubricScale.BC_SIX;
const criteria = more =>
  ['t1', 't4'].map((tag, i) => ({
    ...{ id: `C${i}`, name: `Criterion ${i}`, competencyId: tag, tagIds: [tag], displayOrder: i },
    levels: Object.fromEntries([1, 2, 3, 4, 5, 6].map(level => [level, `Row ${i} at ${level}`])),
    ...more(i),
  }));
const box = i => [1, 3, 3].map((level, n) => ({ id: `box${i}${n}`, level, label: `Box ${i}${n}`, displayOrder: n }));
const RUBRICS = [
  { id: 'R1', name: 'Standard', criteria: criteria(() => ({})) },
  { id: 'R2', name: 'Advanced', style: 'advanced', criteria: criteria(i => ({ checks: box(i) })) },
  { id: 'R3', name: 'Single Point', style: 'single_point', criteria: criteria(() => ({})) },
  { id: 'R4', name: 'Six Point', scale: SIX, criteria: criteria(() => ({})) },
];

/** The class with the four kinds of rubric, and words written on some of its work. */
function writeOn(CID, seed) {
  const { pick, next } = chance(seed);
  _cache.rubrics[CID] = RUBRICS;
  _cache.rubricChecks[CID] = {};
  for (const piece of getAssessments(CID))
    if (piece.scoreMode === 'proficiency' && next() < 0.6) {
      const was = piece.rubricId;
      piece.rubricId = pick(RUBRICS).id;
      for (const all of Object.values(_cache.scores[CID]))
        for (const entry of was ? [] : all.filter(({ assessmentId }) => assessmentId === piece.id))
          entry.tagId = `C${piece.tagIds.indexOf(entry.tagId)}`;
    }
  const isSinglePoint = new Set(getAssessments(CID).flatMap(({ id, rubricId }) => (rubricId === 'R3' ? id : [])));
  for (const [sid, all] of Object.entries(_cache.scores[CID]))
    for (const entry of all) {
      if (next() < 0.25) entry.note = `Well done ${entry.assessmentId}.\n\nCheck it again.`;
      if (/^C/.test(entry.tagId) && next() < 0.3) entry.critNote = `Say more of ${entry.tagId}`;
      if (isSinglePoint.has(entry.assessmentId) && next() < 0.3) entry.critBeyond = `Went beyond ${entry.tagId}`;
      if (next() < 0.5) _cache.rubricChecks[CID][`${sid}:${entry.assessmentId}`] = [pick(['box00', 'box01', 'box12'])];
    }
  clearProfCache();
  noteChoice();
}

/** Without spaces: the two pages part their words with different elements. */
const close = html => {
  const at = document.createElement('div');
  at.innerHTML = html;
  return text(at).replace(/\s/g, '');
};

const seen = [];
const saw = name => seen.push(name);

it('a card for each piece today’s page prints one for, saying the same, in its order (Y3 Y4 Y5 Y6 Y7 Y9 Y24 S34)', () => {
  for (let seed = 1; seed <= 90; seed++) {
    const CID = makeClass(seed, { style: STYLES[seed % 3], drafts: seed % 4 ? null : 'both' });
    writeOn(CID, seed);
    for (const report of [1, 2]) {
      const mine = getStudents(CID).map(({ id }) => {
        const feedback = readReportFeedback(CID, id, report);
        return feedback.pieces.map((piece, at) => {
          const cut = { from: 0, to: piece.rubric?.rows.length ?? 0 };
          return [piece.id, close(renderToStaticMarkup(createElement(Card, { feedback, at, cut, type: 9 })))];
        });
      });
      setActiveTerm(CID, report);
      const today = getStudents(CID).map(student =>
        ReportFeedback.forStudent(CID, student, {}).map(item => [item.id, close(ReportFeedback.cardHtml(item, {}))]),
      );
      setActiveTerm(CID, null);
      expect(mine, `class ${seed}, report ${report}`).toEqual(today);
      saw(JSON.stringify(mine));
    }
  }
  const all = seen.join('');
  const wanted = ['Missing', 'Excused', 'Late', '✓+', '✓−', '✓Box', 'WorkOnProficientStandardWentBeyond', '6Superior'];
  const marks = [
    'outof',
    '%·Points',
    '✓Complete',
    'Incomplete',
    'CommentSaymore',
    'IE4',
    'Proficient·B',
    'Extending·A',
  ];
  expect([...wanted, ...marks].filter(words => !all.includes(words))).toEqual([]);
});

/** The words of each line of one of today's parts, as the new page has them. */
const linesOf = (html, ...kinds) => {
  const at = document.createElement('div');
  at.innerHTML = html;
  return kinds.map(kind => [...at.querySelectorAll(kind)].map(each => text(each).replace(/\s/g, '')));
};
const said = ({ name, words, note }) => [name, `${words}${note}`].map(each => each.replace(/\s/g, ''));

it('Progress in One Area and Next Steps say what today’s do, of the same competency (S27 S28 S29 S30 U6)', () => {
  const whys = new Set();
  let benchmarks = 0;
  /** In a quarter of them the teacher has picked the area in Write Comments. */
  const pickArea = (CID, seed) => {
    if (seed % 4 !== 1) return;
    for (const { id } of getStudents(CID))
      for (const n of [1, 2])
        (_cache.termRatings[CID][id] ??= {})[`term-${n}`] = {
          reportingBasis: 'grade',
          focusSectionId: `s${(seed % 5) + 1}`,
        };
  };
  for (let seed = 1; seed <= 90; seed++) {
    // No categories: today’s Start of Term counts work in a 0% one, a fault that isn’t copied.
    const CID = makeClass(seed, { terms: 'own', style: STYLES[seed % 3], hasCategories: false, drafts: null });
    pickArea(CID, seed);
    writeOn(CID, seed);
    for (const report of [1, 2])
      for (const student of getStudents(CID)) {
        const about = `class ${seed}, report ${report}, ${student.id}`;
        const [{ card }, theirs] = [readReportCard(CID, student.id, report), readReportSaid(CID, student.id, report)];
        const setup = choose(madeSetup('conference-pack'), 'next-steps', 'areas', 'two');
        const [one, steps] = [progress(card, theirs, setup), nextSteps(card, theirs, setup) ?? []];
        // In a Proficiency class today’s picks the second by a figure it doesn’t print: the new page goes by the word.
        const compared = card.gradingStyle === 'proficiency' ? 1 : 2;
        const ctx = { termId: `term-${report}`, termLabel: `Term ${report}` };
        setActiveTerm(CID, report);
        const [drawn, next] = [
          ReportBlocks.renderReportBlock('progress', CID, student, ctx, {}),
          ReportBlocks.renderReportBlock('next-steps', CID, student, ctx, { areas: 'two' }),
        ];
        setActiveTerm(CID, null);
        const [[why], keys, facts, scores] = linesOf(
          drawn,
          '.report-prof-meta',
          '.report-progress-k',
          '.report-progress-k + span',
          '.report-progress-li',
        );
        expect(one?.why.replace(/\s/g, ''), about).toBe(why);
        whys.add(one?.why);
        expect((one?.facts ?? []).map(said), about).toEqual(keys.map((key, i) => [key, facts[i]]));
        const mine = (one?.scores ?? []).map(({ day, title, mark }) => `${day}${title}${mark}`.replace(/\s/g, ''));
        expect(mine, about).toEqual(scores);
        const isBenchmark = ({ title }) => getAssessments(CID).some(a => a.title === title && a.scoreMode === 'dibels');
        benchmarks += (one?.scores ?? []).filter(isBenchmark).length;
        const [lines] = linesOf(next, '.report-steps-k, .report-steps-v, .report-steps-latest');
        const told = steps
          .slice(0, compared)
          .flatMap(({ name, words, note }) => [name, words, ...(note ? [note] : [])]);
        const theirLines = compared === 1 && lines.length > told.length ? lines.slice(0, told.length) : lines;
        expect(
          told.map(line => line.replace(/\s/g, '')),
          about,
        ).toEqual(theirLines);
        expect(lines[told.length] ?? '', about).not.toMatch(/^Latest:/);
      }
  }
  expect(benchmarks).toBeGreaterThan(20);
  expect([...whys].filter(Boolean).sort()).toEqual([
    'Focus area',
    'Focus area (biggest change)',
    'Focus area (lowest now)',
  ]);
});
