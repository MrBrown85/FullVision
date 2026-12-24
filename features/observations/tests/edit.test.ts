// What a change to a note is made from, and when there is one to save (G9 H14).
import { expect, it } from 'vitest';
import { changeable, firstLine, isChanged } from '../model/edit.ts';
import { madeNote, respect } from './made.ts';

it('is changed by its words, type, context or tags', () => {
  const was = changeable(madeNote({ type: 'growth', tags: [respect] }));
  expect(was.tagIds).toEqual([respect.id]);
  expect(isChanged(was, { ...was, tagIds: [...was.tagIds] })).toBe(false);
  const changes = [{ text: '' }, { type: null }, { context: 'discussion' as const }, { tagIds: [] }];
  for (const change of changes) expect(isChanged(was, { ...was, ...change })).toBe(true);
});

it('cuts its first line at 140 characters', () => {
  expect(firstLine('One\nTwo')).toBe('One');
  expect(firstLine('a'.repeat(200))).toHaveLength(140);
});
