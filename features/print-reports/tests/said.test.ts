import { expect, it } from 'vitest';
import { attendance, habitTable, nextSteps, ownWords, responseIntro } from '../model/said.ts';
import { choose } from '../model/setup.ts';
import { firstWords } from '../model/wording.ts';
import { madeCard, madeSaid, madeSetup } from './made.ts';

const setup = madeSetup('conference-pack');

it('attendance says this term only when it is known, else the year so far (S25 S26)', () => {
  const read = { absent: 9, late: null, absentThisTerm: 4, lateThisTerm: null, isTermKnown: true };
  const said = madeSaid({ attendance: read });
  expect(attendance(said, setup)).toEqual({
    counts: [
      { name: 'Classes Absent', count: '4' },
      { name: 'Times Late', count: '—' },
    ],
    when: 'This Term',
  });
  const unknown = attendance(madeSaid({ attendance: { ...read, isTermKnown: false } }), setup);
  expect([unknown?.when, unknown?.counts[0]?.count]).toEqual(['Year to Date', '9']);
  expect(attendance(madeSaid(), setup)).toBeNull();
});

it('a habit Not Seen never prints, and with none rated nothing does (U7)', () => {
  const habits = [
    { key: 'ready', name: 'Comes Ready', rating: 3 },
    { key: 'part', name: 'Takes Part', rating: 5 },
    { key: 'others', name: 'Works With Others', rating: null },
  ];
  const ratings = (all: typeof setup) => habitTable(madeSaid({ habits }), all)?.rows.map(({ rating }) => rating);
  expect(ratings(setup)).toEqual(['Usually']);
  expect(ratings(choose(setup, 'learner-dimensions', 'rated', false))).toEqual(['Usually', '—']);
  expect(habitTable(madeSaid({ habits: habits.slice(1) }), setup)).toBeNull();
});

it('a student who wrote nothing gets nothing, and their words are said by the name on the report (U10 U23)', () => {
  expect(ownWords(madeSaid(), 'Ana', setup)).toBeNull();
  const student = { ...madeSaid().student, goal: 'Ask more questions' };
  expect(ownWords(madeSaid({ student }), 'Anastasia', setup)).toMatchObject({
    from: "In Anastasia's own words, Goal Check-In",
    goal: [{ name: 'My goal', words: '“Ask more questions”' }],
  });
});

it('next steps is the focus area picked, else the lowest now (U6)', () => {
  const card = madeCard();
  const [questioning] = card.folders[0]?.competencies ?? [];
  expect(nextSteps(card, madeSaid({ focus: questioning?.id ?? null }), setup)?.[0]?.name).toBe('Questioning');
  expect(nextSteps(card, madeSaid(), setup)?.[0]?.name).toBe('Planning');
});

it('a day to return the response by is filled in, and none leaves no hole (U18)', () => {
  const words = firstWords('parent-response');
  expect(responseIntro(words, 'Friday, December 4', '')).toContain('to the school by {date}.');
  expect(responseIntro({ ...words, intro: 'Please return by {date}.' }, '', '')).toBe('Please return.');
});
