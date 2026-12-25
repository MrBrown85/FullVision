import { useEffect, useRef, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { keepDraft } from '../../../data-api/reflections.ts';
import type { OwnKind } from '../../../data-api/reflectQuestions.ts';
import type { ReflectDraft, DraftCard } from '../model/builder.ts';
import { blankCard, cardSaid, copyCard, keptDraft, movedSaid } from '../model/builder.ts';
import type { Say } from './TabProps.ts';

/** The most steps Undo goes back. */
const STEPS = 50;

interface Step {
  readonly cards: readonly DraftCard[];
  readonly open: string;
  readonly label: string;
}

/** A box in the builder, for the cursor to go to: a card's `words`, or `choices.2`. */
export const boxId = (key: string, box: string): string => `builder-${key}-${box}`;

const isTyping = (at: EventTarget | null) =>
  at instanceof HTMLElement && (at.isContentEditable || /^(?:INPUT|TEXTAREA|SELECT)$/.test(at.tagName));

/** The cursor goes to a box once it is drawn. */
function useAim() {
  const aim = useRef('');
  useEffect(() => {
    if (!aim.current) return;
    document.getElementById(aim.current)?.focus();
    aim.current = '';
  });
  return (key: string, box: string) => {
    aim.current = boxId(key, box);
  };
}

/** ⌘Z outside a box, and the message's Undo, which is pressed later: there may be more to go back over by then. */
function useUndo(undo: () => boolean): () => void {
  const latest = useRef(undo);
  useEffect(() => {
    latest.current = undo;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === 'z';
      if (isUndo && !isTyping(event.target) && latest.current()) event.preventDefault();
    };
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
  return () => void latest.current();
}

/** The draft, kept on this device as it changes, and the way back through what was done to it. */
function useSteps(classId: ClassId, start: ReflectDraft) {
  const [draft, setDraft] = useState(start);
  const [past, setPast] = useState<readonly Step[]>([]);
  const [heard, setHeard] = useState('');
  useEffect(() => {
    keepDraft(classId, keptDraft(draft));
  }, [classId, draft]);
  const change = (part: Partial<ReflectDraft>) => setDraft(was => ({ ...was, ...part }));
  const step = (label: string, cards: readonly DraftCard[], open: string) => {
    setPast(was => [...was.slice(1 - STEPS), { cards: draft.cards, open: draft.open, label }]);
    change({ cards, open });
  };
  /** Words typed since stay: the cards still here are as they are now. */
  const undoLast = useUndo(() => {
    const last = past.at(-1);
    if (!last) return false;
    setPast(past.slice(0, -1));
    const cards = last.cards.map(card => draft.cards.find(({ key }) => key === card.key) ?? card);
    change({ cards, open: last.open });
    setHeard(`Undid: ${last.label}.`);
    return true;
  });
  return { draft, heard, setHeard, change, step, undoLast };
}

/** The draft being built, and everything that is done to its questions. */
export function useDraft(classId: ClassId, start: ReflectDraft, say: Say) {
  const { draft, heard, setHeard, change, step, undoLast } = useSteps(classId, start);
  const goTo = useAim();
  const addAt = (at: number, kind: OwnKind, cards = draft.cards) => {
    const card = blankCard(kind);
    step(
      kind === 'section' ? 'Added a heading' : 'Added a question',
      [...cards.slice(0, at), card, ...cards.slice(at)],
      card.key,
    );
    goTo(card.key, 'words');
  };
  return {
    draft,
    heard,
    change,
    goTo,
    addAt,
    open: (key: string) => {
      change({ open: key });
      goTo(key, 'words');
    },
    setCard: (card: DraftCard) => change({ cards: draft.cards.map(each => (each.key === card.key ? card : each)) }),
    move: (cards: readonly DraftCard[], key: string) => {
      if (cards === draft.cards) return;
      const at = draft.cards.findIndex(card => card.key === key);
      step(`Moved ${cardSaid(draft.cards, at)}`, cards, draft.open);
      setHeard(movedSaid(cards, key));
    },
    copy: (at: number) => {
      const card = draft.cards[at];
      if (!card) return;
      const copy = copyCard(card);
      step(
        `Copied ${cardSaid(draft.cards, at)}`,
        [...draft.cards.slice(0, at + 1), copy, ...draft.cards.slice(at + 1)],
        copy.key,
      );
      goTo(copy.key, 'words');
    },
    remove: (at: number) => {
      const label = `Removed ${cardSaid(draft.cards, at)}`;
      const rest = draft.cards.filter((_, each) => each !== at);
      step(label, rest, '');
      say(label, undoLast);
    },
  };
}

export type Editing = ReturnType<typeof useDraft>;
