/**
 * Four figures on a report that today's page works out for itself, now also in shared/calc.ts for the new page: a Letter
 * class's Proficiency Word, its Overall Change, the competency a report follows when none is picked, and a competency's mark
 * on a piece its standards disagree on. On made-up classes the calc.ts function gives what today's page's own code gives,
 * and the new report says it. Today's page is not changed. It goes when the old page does.
 */
import './setup.js';
import { parseHTML } from 'linkedom';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readReportCard } from '../data-api/reportCard.ts';
import { readReportParts } from '../features/print-reports/model/parts.ts';
import { anyLevelWord, biggestLevelChange, competencyMarksByAssessment, coursePercentChange } from '../shared/calc.ts';
import { makeChoices, makeClass, STYLES } from './helpers/report-card-classes.js';
import { drawToday, shown } from './helpers/report-card-drawn.js';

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

const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);
/** Every class has a last report to compare with, and no work that counts for nothing (which today's Start of Term counts). */
const MADE = { terms: 'own', hasCategories: false, size: 3 };
const REPORT = 2;

/** A class whose first and second competencies hold two standards each, as a class of the teacher's own making can. */
function classOf(seed, made) {
  const CID = makeClass(seed, { ...MADE, ...made });
  const { sections } = _cache.learningMaps[CID];
  const [fourth, fifth] = sections.splice(3, 2);
  sections[0].tags.push(...fourth.tags);
  sections[1].tags.push(...fifth.tags);
  clearProfCache();
  setActiveTerm(CID, REPORT);
  return CID;
}
const inReport = read => ReportScores.withReportScores('progress', read);

it('the Proficiency Word is today’s, at every level', () => {
  for (let level = 0; level <= 4.5; level += 0.005)
    expect(anyLevelWord(level), level).toBe(ReportBlocks.profWord(level));
});

/** Held to today's drawn table, in the classes where neither report's grade is held back, which are the ones it is said in. */
it('the Overall Change of a Letter class is the one today’s table draws', () => {
  const said = new Set();
  for (const seed of SEEDS) {
    const CID = classOf(seed, { style: 'letter' });
    saveCourseConfig(CID, { ...getCourseConfig(CID), roundPercent: seed % 2 === 0 }); // half print "78.8%"
    clearProfCache();
    for (const { id } of getStudents(CID)) _cache.termRatings[CID][id] = {};
    const { model } = makeChoices(seed, CID);
    model.options.proficiency = { ...model.options.proficiency, overall: true, change: true };
    model.removed = {};
    const percentIn = (sid, term) =>
      inReport(() => readAsOfTerm(CID, term, () => getCourseLetterData(CID, sid).R ?? null));
    drawToday(CID, model, REPORT, 'Term 2').forEach(({ said: { standing } }, i) => {
      if (!standing || standing.titles[1] === 'Start of Term') return;
      const change = standing.overall.split(' | ')[3];
      const { id } = getStudents(CID)[i];
      expect(coursePercentChange(percentIn(id, 1), percentIn(id, REPORT)), `class ${seed}`).toBe(change);
      expect(readReportCard(CID, id, REPORT).card.overallBefore.change).toBe(change);
      said.add(change[0]);
      if (change.includes('.')) said.add('a tenth');
    });
  }
  expect([...said]).toEqual(expect.arrayContaining(['+', '−', 'a tenth']));
});

it('the competency followed when none is picked is the one today’s Focus Area takes, for the same reason', () => {
  const reasons = new Set();
  for (const seed of SEEDS)
    for (const report of [1, REPORT]) {
      const CID = classOf(seed);
      for (const student of getStudents(CID)) {
        _cache.termRatings[CID][student.id] = {};
        const today = inReport(() => {
          setActiveTerm(CID, report);
          return ReportBlocks.focusArea(CID, student, { termId: `term-${report}` }, 'focus');
        });
        const { focus } = readReportCard(CID, student.id, report).card;
        expect(focus, `class ${seed}`).toEqual(today && { id: today.sec.id, isBiggestChange: today.by === 'change' });
        if (today) reasons.add(today.by);
      }
    }
  expect([...reasons].sort()).toEqual(['change', 'lowest']);
});

it('of competencies that moved alike the lowest now is followed, then the first; one with nothing earlier comes last', () => {
  const at = (name, before, now) => ({ name, before, now });
  const first = rows => biggestLevelChange(rows)?.row.name ?? null;
  expect(first([at('up', 2, 3), at('down', 3, 2), at('new', 0, 1)])).toBe('down');
  expect(first([at('one', 2, 3), at('two', 2, 3)])).toBe('one');
  expect(biggestLevelChange([at('new', 0, 1), at('still', 2, 2.04)])).toMatchObject({
    row: { name: 'still' },
    moved: false,
  });
  expect(biggestLevelChange([])).toBeNull();
});

it('by competency, a piece its standards disagree on has the mark, percent and word today’s list prints', () => {
  let disagreeing = 0;
  for (const seed of SEEDS)
    for (const style of STYLES) {
      const CID = classOf(seed, { style });
      const { choices, model } = makeChoices(seed, CID);
      // Newest First: with Oldest First today's list takes the year's first pieces, a fault that isn't copied.
      const same = { organize: 'competency', order: 'newest', onlyMissing: false, twoColumns: false, percent: true };
      Object.assign(choices.assessments, same, { range: 'year', score: true, word: style === 'letter' });
      Object.assign(model.options.assessments, same, {
        ...{ missingOnly: false, columns: 'one', range: 'all', per: 5, score: true, word: style === 'letter' },
      });
      const today = drawToday(CID, model, REPORT, 'Term 2');
      getStudents(CID).forEach(({ id }, i) => {
        const mine = shown(readReportParts(CID, id, REPORT, 'Term 2', choices));
        expect(mine.list, `class ${seed}, ${style}`).toEqual(today[i].said.list);
        const marksOf = tag => inReport(() => tagMarksByAssessment(CID, id, tag));
        for (const { tags } of getSections(CID)) {
          const best = inReport(() =>
            competencyMarksByAssessment(
              CID,
              id,
              tags.map(tag => tag.id),
            ),
          );
          for (const [piece, mark] of Object.entries(best)) {
            const all = tags.flatMap(tag => marksOf(tag.id)).filter(each => each.assessmentId === piece);
            if (new Set(all.map(({ score }) => score)).size > 1) disagreeing += 1;
            expect(mark).toBe(Math.max(...all.map(({ score }) => score)));
          }
        }
      });
    }
  expect(disagreeing).toBeGreaterThan(50);
});
