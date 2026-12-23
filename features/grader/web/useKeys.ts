import type { RefObject } from 'react';
import { useEffect, useEffectEvent } from 'react';
import { flushSync } from 'react-dom';
import { undoKey } from '../../../ui/undoKey.ts';
import { levelPicked, plusMinusPicked } from '../model/act.ts';
import type { GraderFocus } from '../model/keys.ts';
import { graderKeyDoes } from '../model/keys.ts';
import type { Grading } from './useGrader.ts';

/** What `data-keys` on a part can say, for what the keys do in it. */
const PARTS: readonly GraderFocus[] = ['card', 'score', 'comment', 'number', 'check'];

function focusOf(target: Element, page: HTMLElement): GraderFocus {
  // A menu or a question is drawn over the page, outside it.
  if (target !== document.body && !page.contains(target)) return 'question';
  const part = target.closest<HTMLElement>('[data-keys]')?.dataset['keys'];
  return PARTS.find(each => each === part) ?? 'page';
}

function goToCard(card: HTMLElement | undefined): void {
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: 'nearest' });
}

/** What the keys do. What each means is the page rules' (model/keys.ts). */
export function useKeys(page: RefObject<HTMLElement | null>, grading: Grading): void {
  const { shown, typed, tell, goTo, close, undo, redo } = grading;
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { target } = event;
    const asked = undoKey(event);
    // The page behind answers these too, wherever the keyboard is.
    if (asked) event.stopPropagation();
    if (!page.current || !shown || !(target instanceof Element)) return;
    const focus = focusOf(target, page.current);
    const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
    const { does, level, sign } = graderKeyDoes(
      asked ? 'z' : event.key,
      focus,
      typed.isTyped,
      asked ? asked === 'redo' : event.shiftKey,
      hasModifier,
    );
    if (does === 'nothing') return;
    event.preventDefault();
    const cards = [...page.current.querySelectorAll<HTMLElement>('[data-keys="card"]')];
    const at = cards.findIndex(card => card.contains(target));
    const row = shown.cards[at]?.rowId;
    if (does === 'previous') goTo(shown.bar.previous.studentId);
    else if (does === 'next' || does === 'saveNext') goTo(shown.bar.next.studentId);
    else if (does === 'cardAbove') goToCard(cards[at - 1]);
    else if (does === 'cardBelow') goToCard(cards[at + 1]);
    else if (does === 'close') close();
    else if (does === 'undo') undo();
    else if (does === 'redo') redo();
    else if (does === 'putBack' || does === 'leave') {
      // Put back first: leaving a box saves what it holds.
      if (does === 'putBack') flushSync(typed.drop);
      page.current.focus();
    } else if (row) {
      // − and + go with the level they are on, and would take the keyboard with them.
      cards[at]?.focus({ preventScroll: true });
      tell(
        does === 'level' ? levelPicked(shown.cell, row, level) : plusMinusPicked(shown.cell, row, sign === 1 ? 1 : -1),
      );
    }
  });
  useEffect(() => {
    // Before a part of the page takes the key for itself.
    document.addEventListener('keydown', onKeyDown, { capture: true });
    return () => document.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);
}
