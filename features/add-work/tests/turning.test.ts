import { expect, it } from 'vitest';
import type { EveryPage } from '../model/turning.ts';
import { NOT_TURNED, turnAll, turnWords } from '../model/turning.ts';

it('turns every page, and back to its own first picture, but for one turned since (K6)', async () => {
  let pages: ReadonlyMap<number, string> = new Map([
    [1, 'one'],
    [2, 'two'],
  ]);
  const turned: string[] = [];
  const by = {
    turn: async (page: string) => {
      turned.push(page);
      return Promise.resolve(`${page}, turned`);
    },
    isLeft: () => false,
  };
  const run = async (every: EveryPage<string>) =>
    turnAll(pages, every, by, (_, turn) => {
      if (turn) pages = turn(pages);
    });
  const there = await run(NOT_TURNED);
  expect([...pages.values()]).toEqual(['one, turned', 'two, turned']);
  pages = new Map(pages).set(2, 'two, by hand');
  const back = there && (await run(there));
  expect([...pages.values()]).toEqual(['one', 'two, by hand, turned']);
  expect(turned).toEqual(['one', 'two', 'two, by hand']);
  expect(back && turnWords(back)).toContain('upside down');
});
