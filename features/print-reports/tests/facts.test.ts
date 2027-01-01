import { expect, it } from 'vitest';
import { firstReportChoices } from '../model/choices.ts';
import { facts } from '../model/facts.ts';
import { madeCard, madeCompetency, madeWork } from './made.ts';

const { competencies } = firstReportChoices();
const marked = (id: string, level: number, piece: string) => ({
  ...madeCompetency(id, level),
  marks: [{ id: madeWork(piece).id, score: 'x', outOf: '', percent: '', word: '' }],
});
const [lab, quiz] = [madeWork('Lab'), madeWork('Quiz', { score: 'Emerging', percent: '25%' })];
const card = madeCard({
  folders: [],
  loose: [marked('Planning', 3, 'Lab'), marked('Planning Well', 1, 'Quiz'), madeCompetency('None', null)],
  work: [lab, quiz],
  bestFirst: [lab.id, quiz.id],
  lowestFirst: [quiz.id, lab.id],
});

it('names the highest and the lowest with their work, and only while they differ (S15 S16)', () => {
  expect(facts(card, competencies).map(({ title, words }) => `${title} ${words}`)).toEqual([
    'Strongest now: Planning Word 3 · 75%. Best work: Lab (Oct 15), Proficient · 75%.',
    'Next focus: Planning Well Word 1 · 25%. Lowest work: Quiz (Oct 15), Emerging · 25%.',
  ]);
  const same = { ...card, loose: card.loose.filter(({ sortsBy }) => sortsBy !== 1) };
  expect(facts(same, competencies)).toEqual([]);
});

it('a line goes when a competency it names is left off, though another’s name is part of it (V7)', () => {
  const left = card.loose.flatMap(({ id, name }) => (name === 'Planning Well' ? [id] : []));
  expect(facts(card, { ...competencies, leftOff: left }).map(({ title }) => title)).toEqual(['Strongest now:']);
});

it('names no lowest work that scored the same as the best work or higher', () => {
  const [best, other] = [
    madeWork('Lab', { percent: '82%' }),
    madeWork('Quiz', { score: '17', outOf: '20', percent: '85%' }),
  ];
  // The lab is under both competencies and is the best of the first, so the quiz is all that is left under the second.
  const both = { ...marked('Planning Well', 1, 'Lab') };
  const under = { ...both, marks: [...both.marks, ...marked('Planning Well', 1, 'Quiz').marks] };
  const made = (quizPercent: string, isLower: boolean) =>
    madeCard({
      folders: [],
      loose: [marked('Planning', 3, 'Lab'), under],
      work: [best, { ...other, percent: quizPercent }],
      bestFirst: isLower ? [best.id, other.id] : [other.id, best.id],
      lowestFirst: isLower ? [other.id, best.id] : [best.id, other.id],
    });
  const focus = (of: ReturnType<typeof made>) => facts(of, competencies).at(-1)?.words;
  expect(focus(made('85%', false))).toBe('Planning Well Word 1 · 25%.');
  expect(focus(made('82%', true))).toBe('Planning Well Word 1 · 25%.');
  expect(focus(made('60%', true))).toBe('Planning Well Word 1 · 25%. Lowest work: Quiz (Oct 15), 17 / 20 · 60%.');
});
