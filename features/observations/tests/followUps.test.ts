// What is said of the follow-ups under a note, and before one with some is deleted (H1 H2 H3 H7 J4).
import { expect, it } from 'vitest';
import { toFollowUpId } from '../../../data-api/ids.ts';
import { deleteQuestion, followUpsShown, longDay, saysSomething } from '../model/followUps.ts';
import { madeNote } from './made.ts';

const TODAY = '2026-11-17';
const called = { id: toFollowUpId('one'), kind: 'called_home', text: 'Left a message', day: '2025-12-09' } as const;
const resolved = { id: toFollowUpId('two'), kind: 'resolved', text: 'All settled', day: '2026-11-15' } as const;

it('counts them, with the day of the last, and says when they closed a Concern', () => {
  const shown = (type: 'concern' | 'growth', followUps = [called, resolved]) =>
    followUpsShown(madeNote({ type, followUps }), false, TODAY);
  expect(shown('concern')).toMatchObject({ summary: '2 Follow-Ups · Last Nov 15', isResolved: true });
  expect(shown('concern').list.map(({ name, day }) => [name, day])).toEqual([
    ['Called Home', 'Dec 9, 2025'],
    ['Resolved', 'Nov 15'],
  ]);
  expect(shown('growth').isResolved).toBe(false);
  expect(shown('concern', [])).toEqual({ summary: '', list: [], isResolved: false });
});

it('gives no screen their words while the note’s own wait for Show', () => {
  const covered = followUpsShown(madeNote({ type: 'concern', followUps: [called] }), true, TODAY);
  expect(JSON.stringify(covered)).not.toContain(called.text);
});

it('needs a choice or words, and asks before it deletes a note that has some', () => {
  expect([{ kind: null, text: ' ' }, { kind: null, text: 'Rang' }, called].map(saysSomething)).toEqual([
    false,
    true,
    true,
  ]);
  expect(deleteQuestion(0)).toBeNull();
  expect(deleteQuestion(1)).toEqual({
    title: 'Delete this observation and its follow-up?',
    message: 'Its follow-up is deleted with it.',
  });
  expect(deleteQuestion(3)?.title).toBe('Delete this observation and its 3 follow-ups?');
});

it('writes the day with the year only when it is not this one', () => {
  expect([longDay('2026-10-16', TODAY), longDay('2025-10-16', TODAY)]).toEqual(['Fri, Oct 16', 'Thu, Oct 16, 2025']);
});
