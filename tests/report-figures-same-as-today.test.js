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
import { anyLevelWord, biggestLevelChange } from '../shared/calc.ts';
import { makeClass } from './helpers/report-card-classes.js';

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
