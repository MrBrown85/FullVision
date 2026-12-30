import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { PageCard, CardAsk } from '../../../data-api/cards.ts';
import {
  makeCards,
  markPrinted,
  readCards,
  readUntil,
  setUntil,
  unlockCard,
  unlockCards,
} from '../../../data-api/cards.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { loadQr } from '../../../data-api/qr.ts';
import type { CardFor } from '../model/cards.ts';
import { cardsToHandOut, notMadeSaid, withMade } from '../model/cards.ts';

/** The list is read again after this long, and Print Again works no longer than this. */
const [STALE, HELD] = [60_000, 600_000];

/** The cards just made. Their codes are only here, and go when the screen does. */
interface Held {
  readonly cards: readonly CardFor[];
  readonly isShown: boolean;
  /** When they were made, by this device's clock. */
  readonly at: number;
}

interface State {
  /** Null until they have been read. */
  readonly cards: readonly PageCard[] | null;
  readonly doing: 'nothing' | 'reading' | 'making';
  readonly hasFailed: boolean;
  /** Why the last press made none. */
  readonly problem: string;
  /** The cards the last press named, for saying what became of each. */
  readonly named: readonly PageCard[];
}

const START: State = { cards: null, doing: 'reading', hasFailed: false, problem: '', named: [] };

/** Whether the screen is still there: an answer that comes later is not drawn, printed or kept. */
function useHere(): () => boolean {
  const isHere = useRef(true);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  return useCallback(() => isHere.current, []);
}

/** Lets the codes go ten minutes after they were made, by the clock: a closed lid holds a timer back. */
function useHeld() {
  const [held, setHeld] = useState<Held | null>(null);
  useEffect(() => {
    if (!held) return undefined;
    const ends = held.at + HELD;
    const timer = setInterval(() => Date.now() >= ends && setHeld(null), 1000);
    const drop = () => setHeld(null);
    window.addEventListener('pagehide', drop);
    return () => {
      clearInterval(timer);
      window.removeEventListener('pagehide', drop);
    };
  }, [held]);
  return [held, setHeld] as const;
}

/** The list, read as it opens and again each minute. `moved` marks a press: an answer asked for before it is older than what
    the press did, and is dropped. */
function useCardList(classId: ClassId) {
  const [state, setState] = useState(START);
  const isHere = useHere();
  const turn = useRef(0);
  const moved = () => {
    turn.current += 1;
  };
  const read = async () => {
    moved();
    const mine = turn.current;
    const cards = await readCards(classId);
    if (!isHere() || mine !== turn.current) return;
    setState(was => ({ ...was, cards: cards ?? was.cards, doing: 'nothing', hasFailed: !cards }));
  };
  const readAgain = () => {
    setState(was => ({ ...was, doing: 'reading' }));
    return read();
  };
  const start = useEffectEvent(() => void read().catch(reportError));
  const again = useEffectEvent(() => {
    if (state.doing === 'nothing' && document.visibilityState === 'visible') readAgain().catch(reportError);
  });
  useEffect(() => {
    start();
    const timer = setInterval(() => again(), STALE);
    return () => clearInterval(timer);
  }, []);
  const patch = (change: (card: PageCard) => PageCard) => {
    moved();
    setState(was => ({ ...was, doing: 'nothing', cards: was.cards?.map(change) ?? null }));
  };
  return { state, setState, isHere, moved, readAgain, patch };
}

/** Makes cards, one press at a time, and answers with those to print or show. */
function useMaking(classId: ClassId, list: ReturnType<typeof useCardList>, setHeld: (held: Held | null) => void) {
  const { state, setState, isHere, moved, readAgain } = list;
  const make = async (students: readonly PageStudent[], asks: readonly CardAsk[], isShown: boolean) => {
    if (state.doing !== 'nothing' || !state.cards || !asks.length) return null;
    const before = state.cards;
    moved();
    setHeld(null);
    const named = before.filter(({ id }) => asks.some(({ replaces }) => replaces === id));
    setState({ ...state, doing: 'making', problem: '', named: [...state.named, ...named] });
    await loadQr();
    const made = await makeCards(classId, asks, isHere);
    if (!isHere()) return null;
    const cards = cardsToHandOut(students, made);
    const now = new Date().toISOString();
    const out = new Set(cards.map(({ card }) => card.id));
    const after = withMade(before, made, readUntil(classId).day, now).map(card =>
      out.has(card.id) ? { ...card, printed: now } : card,
    );
    const problem = cards.length ? '' : notMadeSaid(asks.length);
    setState(was => ({ ...was, cards: after, doing: 'nothing', problem }));
    if (cards.length) {
      // Drawn before it is printed.
      flushSync(() => setHeld({ cards, isShown, at: Date.now() }));
      const whose = cards.map(({ card }) => card);
      markPrinted(classId, whose);
    }
    // Anything short of every card: this list may be wrong, so it is read again before the next press.
    if (cards.length < asks.length) readAgain().catch(reportError);
    return cards.length ? cards : null;
  };
  return (...given: Parameters<typeof make>) =>
    make(...given).catch((failure: unknown) => {
      reportError(failure);
      setState(was => ({ ...was, doing: 'nothing', problem: notMadeSaid(given[1].length) }));
      return null;
    });
}

/** The class's cards, and everything that changes them. */
export function useCards(classId: ClassId) {
  const list = useCardList(classId);
  const [held, setHeld] = useHeld();
  const make = useMaking(classId, list, setHeld);
  const { state, patch } = list;
  const readAgain = () => void list.readAgain().catch(reportError);
  const unlocked = (card: PageCard): PageCard => ({ ...card, locked: '', wrongTries: 0 });
  return {
    ...state,
    held,
    isBusy: state.doing !== 'nothing',
    readAgain,
    make,
    printed: () => setHeld(was => was && { ...was, isShown: false }),
    unlock: (id: string) => {
      unlockCard(classId, id, readAgain);
      patch(card => (card.id === id ? unlocked(card) : card));
    },
    unlockAll: () => {
      unlockCards(classId, readAgain);
      patch(card => (card.locked ? unlocked(card) : card));
    },
    stopOn: (day: string | null) => {
      setUntil(classId, day, readAgain);
      const until = readUntil(classId).day;
      patch(card => ({ ...card, until }));
    },
  };
}

export type CardsHere = ReturnType<typeof useCards>;
