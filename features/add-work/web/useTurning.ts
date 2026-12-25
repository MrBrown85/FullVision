import { useEffect, useState } from 'react';
import type { WorkPage } from '../../../data-api/workPages.ts';
import { turnPage } from '../../../data-api/workPages.ts';
import type { EveryPage } from '../model/turning.ts';
import { NOT_TURNED, NOT_TURNED_WORDS, turnAll, turnWords, withPage } from '../model/turning.ts';
import type { Pages } from './useSplit.ts';

/** Turning one page a quarter turn, or every page a half. */
export function useTurning(
  pages: Pages,
  setPages: (next: (was: Pages) => Pages) => void,
  say: (words: string) => void,
) {
  const [one, setOne] = useState<ReadonlySet<number>>(new Set());
  const [every, setEvery] = useState<EveryPage<WorkPage>>(NOT_TURNED);
  const [life, setLife] = useState<AbortController | null>(null);
  useEffect(() => () => life?.abort(), [life]);

  const turnOne = async (no: number) => {
    const was = pages.get(no);
    if (!was || one.has(no) || every.step) return;
    setOne(now => new Set(now).add(no));
    const made = await turnPage(was, 'quarter');
    setOne(now => new Set([...now].filter(each => each !== no)));
    if (made) setPages(withPage(no, was, made));
    else say(NOT_TURNED_WORDS);
  };
  const turnEvery = async () => {
    if (every.step || one.size) return;
    const signal = new AbortController();
    setLife(signal);
    const turn = async (page: WorkPage) => turnPage(page, 'half');
    const next = await turnAll(pages, every, { turn, isLeft: () => signal.signal.aborted }, (done, turn) => {
      if (turn) setPages(turn);
      else setEvery(was => ({ ...was, step: { done, all: pages.size } }));
    });
    if (next) setEvery(next);
  };
  return {
    isBusy: every.step !== null || one.size > 0,
    isTurningEvery: every.step !== null,
    isTurning: (no: number) => one.has(no),
    isAllTurned: every.isTurned,
    words: turnWords(every),
    turnOne: (no: number) => void turnOne(no).catch(reportError),
    turnEvery: () => void turnEvery().catch(reportError),
  };
}
