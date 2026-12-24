import { useEffect, useState } from 'react';
import type { WorkPage } from '../../../data-api/workPages.ts';
import { turnPage } from '../../../data-api/workPages.ts';
import type { Pages } from './useSplit.ts';

/** A page's own picture, before Turn Every Page made it another. */
interface Turned {
  readonly was: WorkPage;
  readonly made: WorkPage;
}

interface Every {
  /** Null when it isn't running. */
  readonly step: { readonly done: number; readonly all: number } | null;
  readonly isTurned: boolean;
  readonly turned: ReadonlyMap<number, Turned>;
  readonly failed: number;
}

const NOT_TURNED: Every = { step: null, isTurned: false, turned: new Map(), failed: 0 };

const withPage =
  (no: number, was: WorkPage, now: WorkPage) =>
  (pages: Pages): Pages =>
    // Turned meanwhile: it stays as it is.
    pages.get(no) === was ? new Map(pages).set(no, now) : pages;

/** Turns every page upside up, one after another. Turned back, one nobody has touched since gets its own first picture.
 * Null when the scan was left. */
async function turnAll(
  pages: Pages,
  { isTurned, turned }: Every,
  signal: AbortSignal,
  tell: (done: number, turn: ((pages: Pages) => Pages) | null) => void,
): Promise<Every | null> {
  let [done, failed] = [0, 0];
  const now = new Map<number, Turned>();
  for (const [no, was] of pages) {
    tell((done += 1), null);
    const before = isTurned ? turned.get(no) : undefined;
    const made = before?.made === was ? before.was : await turnPage(was, 'half');
    if (signal.aborted) return null;
    if (!made) failed += 1;
    else if (!isTurned) now.set(no, { was, made });
    if (made) tell(done, withPage(no, was, made));
  }
  return { step: null, isTurned: !isTurned, turned: now, failed };
}

/** Turning one page a quarter turn, or every page a half. */
export function useTurning(
  pages: Pages,
  setPages: (next: (was: Pages) => Pages) => void,
  say: (words: string) => void,
) {
  const [one, setOne] = useState<ReadonlySet<number>>(new Set());
  const [every, setEvery] = useState(NOT_TURNED);
  const [life, setLife] = useState<AbortController | null>(null);
  useEffect(() => () => life?.abort(), [life]);

  const turnOne = async (no: number) => {
    const was = pages.get(no);
    if (!was || one.has(no) || every.step) return;
    setOne(now => new Set(now).add(no));
    const made = await turnPage(was, 'quarter');
    setOne(now => new Set([...now].filter(each => each !== no)));
    if (made) setPages(withPage(no, was, made));
    else say('That page couldn’t be turned. Try again.');
  };
  const turnEvery = async () => {
    if (every.step || one.size) return;
    const signal = new AbortController();
    setLife(signal);
    const next = await turnAll(pages, every, signal.signal, (done, turn) => {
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
    words: wordsOf(every),
    turnOne: (no: number) => void turnOne(no).catch(reportError),
    turnEvery: () => void turnEvery().catch(reportError),
  };
}

function wordsOf({ step, isTurned, failed }: Every): string {
  if (step) return `Turning page ${step.done} of ${step.all}…`;
  const how = isTurned
    ? 'Every page is turned. Press it again to turn them back.'
    : 'For a pile fed in upside down. The Turn button on a page turns that page only.';
  return failed ? `${how} ${failed} ${failed === 1 ? 'page' : 'pages'} couldn’t be turned. Try again.` : how;
}
