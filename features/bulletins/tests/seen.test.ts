// The list of who has seen a bulletin (W2 W4 W5 W9).
import { expect, it } from 'vitest';
import { toStudentId } from '../../../data-api/ids.ts';
import { pausedWords, remindWords, seenHead, stillPicked } from '../model/seen.ts';

const [ana, ben, cy] = ['ana', 'ben', 'cy'].map(id => ({ id: toStudentId(id), name: id, initials: '', colour: '' }));
const who = (notSeen: (typeof ana)[], seen: (typeof ana)[]) => ({
  notSeen: notSeen.filter(each => !!each),
  seen: seen.filter(each => !!each),
  reactions: [],
  paused: 0,
  withoutCard: 0,
  pausedStudents: [],
  studentsWithoutCard: [],
});

it('says how many have, and when everyone has', () => {
  expect(seenHead(who([ana], [ben, cy]))).toEqual({ seen: 2, all: 3, words: 'have seen it', percent: 67 });
  expect(seenHead(who([], [ana])).words).toBe('Everyone who can see it has seen it');
});

it('names whom Remind reaches, and drops one picked who has seen it since', () => {
  expect([remindWords(8, 0), remindWords(1, 0), remindWords(8, 1), remindWords(8, 3)]).toEqual([
    'Remind All 8',
    'Remind Them',
    'Remind 1 Student',
    'Remind 3 Students',
  ]);
  const picked = [toStudentId('ana'), toStudentId('ben')];
  expect(stillPicked(who([ana, cy], [ben]), picked)).toEqual(['ana']);
});

it('counts the paused', () => {
  expect([0, 1, 2].map(pausedWords)).toEqual([
    '',
    '1 student is not counted (page paused).',
    '2 students are not counted (page paused).',
  ]);
});
