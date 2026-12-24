import { describe, expect, it } from 'vitest';
import { toAssessmentId } from '../../../data-api/ids.ts';
import { toggled } from '../model/filters.ts';
import {
  aboutWords,
  blankNote,
  flaggedWords,
  forWhom,
  newestWork,
  refusedWords,
  withPicks,
  withStarter,
} from '../model/note.ts';
import { collaboration, madeStarter, madeStudent, resilience, respect, student } from './made.ts';

const blank = blankNote(null);

describe('a note', () => {
  it('keeps the type and context already chosen when a starter is put in it', () => {
    const starter = madeStarter('Good', { type: 'strength', context: 'discussion', tags: [respect] });
    expect(withStarter(blank, starter)).toMatchObject({ type: 'strength', context: 'discussion', sentence: 'Good' });
    const chosen = { ...blank, type: 'concern', context: 'small-group', tagIds: [collaboration.id] } as const;
    expect(withStarter(chosen, starter)).toMatchObject({
      type: 'concern',
      context: 'small-group',
      tagIds: [collaboration.id, respect.id],
    });
  });

  it('takes the type the shorthand names, and each tag once', () => {
    const note = { ...blank, type: 'growth', tagIds: [respect.id] } as const;
    expect(withPicks(note, { type: 'note', tags: [respect, resilience] })).toMatchObject({
      type: 'note',
      tagIds: [respect.id, resilience.id],
    });
    expect(withPicks(note, { type: null, tags: [] }).type).toBe('growth');
  });

  it('puts a tag on, and takes it off', () => {
    expect(toggled([], respect.id)).toEqual([respect.id]);
    expect(toggled([respect.id], respect.id)).toEqual([]);
  });
});

it('lists the latest work first', () => {
  const work = (id: string, due: string, assigned: string) => ({ id: toAssessmentId(id), due, assigned });
  const list = newestWork([work('old', '2026-09-01', ''), work('new', '', '2026-11-01'), work('none', '', '')]);
  expect(list.map(({ id }) => id)).toEqual(['new', 'old', 'none']);
});

it('says who it is about, one student or several', () => {
  const both = [student, madeStudent('Ana', 'Lee')];
  expect(aboutWords([student], 'Lab', false)).toBe('Zoë St. Pierre · Lab');
  expect(aboutWords([student], null, false)).toBe('Zoë St. Pierre');
  expect(aboutWords([student], 'Lab', true)).toBe('Lab · 1 student');
  expect(aboutWords(both, 'Lab', true)).toBe('Lab · 2 students');
  expect([forWhom([]), forWhom([student]), forWhom(both)]).toEqual(['', ' for Zoë', ' for these students']);
  expect([flaggedWords([student]), flaggedWords(both)]).toEqual(['Zoë flagged', '2 students flagged']);
});

it('says why it was not added, and nothing when it was', () => {
  expect(refusedWords('added')).toBe('');
  expect(refusedWords('no words')).toBe('');
  expect(refusedWords('no room')).toMatch(/storage is full/);
  expect(refusedWords('not allowed')).toMatch(/^Not added/);
  expect(refusedWords('not found')).toMatch(/no longer/);
});
