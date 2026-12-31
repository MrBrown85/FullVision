/**
 * A grade: what a printed report says beside the course grade, worked out by hand on small classes, for the cases the
 * answers recorded in tests/report-cards-kept-answers.test.js can't settle. A report is the year to date as of its last day.
 */
import './setup.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { firstReportChoices } from '../features/print-reports/model/choices.ts';
import { readReportSaid } from '../data-api/reportSaid.ts';
import { partsOf } from '../features/print-reports/model/parts.ts';
import { nextSteps, progress } from '../features/print-reports/model/said.ts';
import { choose } from '../features/print-reports/model/setup.ts';
import { madeSetup } from '../features/print-reports/tests/made.ts';
import { handMade, reportOf } from './helpers/hand-made-class.js';
import { printed } from './helpers/report-printed.js';
import { studentOn } from './helpers/reported-on-new-layer.js';

beforeEach(() => vi.useFakeTimers({ now: new Date('2027-02-10T19:00:00Z'), toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

/** The report with every part at its first choices but these of its Assessments list. */
const said = ({ card }, list) => {
  const first = firstReportChoices();
  return printed(partsOf(card, 'Term', { ...first, assessments: { ...first.assessments, ...list } }));
};

const OCT = { id: 'oct', date: '2026-10-15' };
const DEC = { id: 'dec', date: '2026-12-10' };
const FEB = { id: 'feb', date: '2027-02-05' }; // after Report 2's last day, Jan 29

describe('up to its last day', () => {
  // October 2, December 4. Report 1 has October alone: 2, or 50%. Report 2 has both: (2 + 4) / 2 = 3, or 75%.
  // February's 1 would make it 7/3, or 58%, so it is in neither.
  it.each([
    ['proficiency', 'Developing', 'Proficient', '↑ Up', 'Labs'],
    ['letter', 'C- 50%', 'B 75%', '+25%', 'Labs | 100%'],
    ['both', 'Developing · C- 50%', 'Proficient · B 75%', '↑ Up', 'Labs | 100%'],
  ])('a %s report is the year to date as of its last day', async (style, one, two, change, labs) => {
    const kept = handMade({
      style,
      work: [OCT, DEC, FEB],
      marks: [
        ['oct', 't1', 2, 0],
        ['dec', 't1', 4, 0],
        ['feb', 't1', 1, 0],
      ],
    });
    const [first, second] = [said(await reportOf(kept, 1)), said(await reportOf(kept, 2))];
    expect(first).toMatchObject({ courseGrade: one, categories: [`${labs} | 1 | ${one}`] });
    expect(second).toMatchObject({
      ...{ courseGrade: two, categories: [`${labs} | 2 | ${two}`] },
      ...{ before: 'Report 1', overall: `Overall | ${one} | ${two} | ${change} | 2` },
    });
    const pieces = ({ card }) => card.work.map(({ id }) => id);
    expect(pieces(await reportOf(kept, 1))).toEqual(['oct']);
    expect(pieces(await reportOf(kept, 2))).toEqual(['oct', 'dec']);
  });

  it('Only Missing Work lists what is still Missing up to the report’s last day, and work with no date', async () => {
    const kept = handMade({
      style: 'letter',
      work: [{ id: 'sep', date: '2026-09-20' }, OCT, { id: 'jan', date: '2027-01-12' }, FEB, { id: 'none', date: '' }],
      marks: [['oct', 't1', 3, 0]],
      statuses: { 'x:sep': 'NS', 'x:jan': 'NS', 'x:feb': 'NS', 'x:none': 'NS' },
    });
    const missingOn = async report =>
      (await reportOf(kept, report)).card.work.filter(({ status }) => status === 'missing').map(({ id }) => id);
    expect((await missingOn(1)).sort()).toEqual(['none', 'sep']);
    expect((await missingOn(2)).sort()).toEqual(['jan', 'none', 'sep']);
    expect(said(await reportOf(kept, 2), { onlyMissing: true, organize: 'list' }).work).toHaveLength(3);
  });
});

describe('where a competency stands', () => {
  // Practice is worth 0%, so its 1 in September is in neither end: October's 3 before, and 3 now. Not as the old page, which
  // counted it in Start of Term alone and printed a rise (docs/plans/reporting-print-parity.md, "Bugs today, not to copy").
  it('Start of Term leaves out work in a 0% category, as Now does, and still counts the piece', async () => {
    const kept = handMade({
      categories: [
        { id: 'labs', name: 'Labs', weight: 100, calcMode: 'percent' },
        { id: 'practice', name: 'Practice', weight: 0, calcMode: 'percent' },
      ],
      work: [{ id: 'sep', date: '2026-09-10', categoryId: 'practice' }, OCT],
      marks: [
        ['sep', 't1', 1, 0],
        ['oct', 't1', 3, 0],
      ],
    });
    expect(said(await reportOf(kept, 1))).toMatchObject({
      before: 'Start of Term',
      competencies: ['Competency 1 | Proficient | Proficient | Same | 2'],
    });
  });

  // The first competency is 4, or 100%. The second is (4 + 3) / 2 = 3.5, or 87.5%: also Extending, but not the same percent.
  // The third is 2, or 50%. Not as the old page, which named the first two together and one's percent for both.
  it('Strongest now names only the competencies that print the percent it says', async () => {
    const kept = handMade({
      ...{ style: 'both', competencies: 3 },
      work: [
        { ...OCT, tagIds: ['t1', 't2', 't3'] },
        { ...DEC, tagIds: ['t2'] },
      ],
      marks: [
        ['oct', 't1', 4, 0],
        ['oct', 't2', 4, 0],
        ['oct', 't3', 2, 0],
        ['dec', 't2', 3, 0],
      ],
    });
    const { lines } = said(await reportOf(kept, 2));
    expect(lines[0]).toMatch(/^Strongest now: Competency 1 Extending · 100%\./);
    expect(lines[1]).toMatch(/^Next focus: Competency 3 Developing · 50%\./);
  });
});

describe('the Overall Change of a Letter class', () => {
  /** Ana's change when October has one level and December's pieces these. */
  async function changeOf(october, december, more) {
    const kept = handMade({
      ...{ style: 'letter', ...more },
      work: [OCT, ...december.map((_, at) => ({ ...DEC, id: `dec${at}` }))],
      marks: [['oct', 't1', october, 0], ...december.map((level, at) => [`dec${at}`, 't1', level, 0])],
    });
    return (await reportOf(kept, 2)).card.overallBefore.change;
  }

  it('is in percent, up or down, with a tenth where there is one', async () => {
    expect(await changeOf(2, [4])).toBe('+25%'); // 50, then (50 + 100) / 2 = 75
    expect(await changeOf(4, [2])).toBe('−25%'); // 100, then 75
    expect(await changeOf(3, [3])).toBe('0%');
    // 50, then (50 + 75 + 75) / 3 = 66.7, which a class prints as 67 unless it keeps the tenth.
    expect(await changeOf(2, [3, 3])).toBe('+17%');
    expect(await changeOf(2, [3, 3], { config: { roundPercent: false } })).toBe('+16.7%');
  });

  // A report set to IE or No Letter Grade prints no percent, and a change beside the other report's would give it away.
  it('is not said where either report holds its grade back', async () => {
    const held = (report, reportingBasis) => ({ basis: { x: { [`term-${report}`]: { reportingBasis } } } });
    expect(await changeOf(2, [4], held(1, 'ie'))).toBe('—');
    expect(await changeOf(2, [4], held(2, 'iep_goals'))).toBe('—');
  });
});

describe('the competency a report follows when none is picked', () => {
  /** Its number, and whether it is the one that changed most. Two competencies, each with an October and a December level. */
  async function followed(october, december) {
    const both = { tagIds: ['t1', 't2'] };
    const kept = handMade({
      ...{ competencies: 2, config: { calcMethod: 'mostRecent' } },
      work: [
        { ...OCT, ...both },
        { ...DEC, ...both },
      ],
      marks: [
        ...october.map((level, at) => ['oct', `t${at + 1}`, level, 0]),
        ...december.map((level, at) => ['dec', `t${at + 1}`, level, 0]),
      ],
    });
    const { focus } = (await reportOf(kept, 2)).card;
    return [focus.id.slice(1), focus.isBiggestChange];
  }

  it('is the one that changed most, up or down, else the lowest now', async () => {
    expect(await followed([2, 4], [3, 2])).toEqual(['2', true]); // one step up beside two down
    expect(await followed([1, 3], [3, 4])).toEqual(['1', true]); // two up beside one up
    expect(await followed([3, 2], [3, 2])).toEqual(['2', false]); // neither moved
  });
});

// The first competency goes from October's 2 to (2 + 4) / 2 = 3. The second stays at 1. The first changed most, so Progress
// in One Area follows it and Next Steps names it first. The second is the lowest of the rest, so Next Steps names it next.
it('Progress in One Area and Next Steps say where each stands', async () => {
  const both = { tagIds: ['t1', 't2'] };
  const kept = handMade({
    competencies: 2,
    work: [
      { ...OCT, ...both },
      { ...DEC, ...both },
    ],
    marks: [
      ['oct', 't1', 2, 0],
      ['oct', 't2', 1, 0],
      ['dec', 't1', 4, 0],
      ['dec', 't2', 1, 0],
    ],
  });
  const { card } = await reportOf(kept, 2);
  const isSaid = readReportSaid('hand', studentOn('x'), 2);
  const setup = choose(madeSetup('conference-pack'), 'next-steps', 'areas', 'two');
  const { name, why, facts } = progress(card, isSaid, setup);
  expect([name, why]).toEqual(['Competency 1', 'Focus area (biggest change)']);
  // Best and Latest are of this term, so not October's.
  expect(facts.slice(0, 4).map(({ name: title, words, note }) => [title, words, note])).toEqual([
    ['Report 1', 'Developing', ''],
    ['Now', 'Proficient', '(↑ Up since Report 1)'],
    ['Best', 'Lab dec, Dec 10 · Extending', ''],
    ['Latest', 'Lab dec, Dec 10 · Extending', ''],
  ]);
  expect(nextSteps(card, isSaid, setup).map(({ name: step, note }) => [step, note])).toEqual([
    ['Competency 1', 'Latest: Lab dec, Dec 10 · Extending'],
    ['Competency 2', 'Latest: Lab dec, Dec 10 · Emerging'],
  ]);
});

describe('who can see what', () => {
  it('a level set by hand prints as it was set, and never why', async () => {
    const kept = handMade({
      work: [OCT],
      marks: [['oct', 't1', 2, 0]],
      byHand: { x: { s1: { level: 4, reason: 'Portfolio talk', date: '2026-11-02' } } },
    });
    const answer = await reportOf(kept, 1);
    expect(said(answer).competencies[0]).toContain('| Extending |');
    expect(JSON.stringify(answer)).not.toContain('Portfolio talk');
  });
});
