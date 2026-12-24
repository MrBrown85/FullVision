import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import { undoKey } from '../../../ui/undoKey.ts';
import { plusMinusPicked } from '../model/act.ts';
import type { GraderFocus } from '../model/keys.ts';
import type { GraderCard } from '../model/cards.ts';
import { graderKeyDoes, isReturnKey } from '../model/keys.ts';
import { keyTarget } from '../model/members.ts';
import type { Grading } from './useGrader.ts';

/** What `data-keys` on a part can say, for what the keys do in it. */
const PARTS: readonly GraderFocus[] = ['card', 'score', 'comment', 'number', 'check', 'question'];

export function focusOf(target: Element, page: HTMLElement): GraderFocus {
  // A menu or a question is drawn over the page, outside it.
  if (target !== document.body && !page.contains(target)) return 'question';
  const part = target.closest<HTMLElement>('[data-keys]')?.dataset['keys'];
  return PARTS.find(each => each === part) ?? 'page';
}

/** What a key press means here. `asked`: it is Undo's or Redo's. */
function meaningOf(event: KeyboardEvent, asked: ReturnType<typeof undoKey>, focus: GraderFocus, isTyped: boolean) {
  const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
  const hasShift = asked ? asked === 'redo' : event.shiftKey;
  return graderKeyDoes(asked ? 'z' : event.key, focus, isTyped, hasShift, hasModifier, event.repeat);
}

function goToCard(card: HTMLElement | undefined): void {
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: 'nearest' });
}

/** Where ↓ and ↑ stop: each criterion's card, and in it the line of each student graded there on their own. `by`: how many
    from the one the keyboard is in, 0 for that one. */
function stopFrom(page: HTMLElement, target: Element, by: -1 | 0 | 1): HTMLElement | undefined {
  const stops = [...page.querySelectorAll<HTMLElement>('[data-keys="card"], [data-stop]')];
  const own = target.closest('[data-member]')?.querySelector('[data-stop]') ?? target.closest('[data-keys="card"]');
  return stops[stops.findIndex(stop => stop === own) + by];
}

/** The card a student's own levels are on: the row's, or their line of it. */
const cardFor = (card: GraderCard, studentId: StudentId): GraderCard =>
  card.own?.lines.find(line => line.studentId === studentId)?.card ?? card;

const memberAt = (target: Element): string => target.closest<HTMLElement>('[data-member]')?.dataset['member'] ?? '';

/** The card the keyboard was last on. */
function useLastCard(): RefObject<HTMLElement | null> {
  const last = useRef<HTMLElement>(null);
  useEffect(() => {
    const seen = ({ target }: FocusEvent) => {
      const card = target instanceof Element ? target.closest<HTMLElement>('[data-keys="card"]') : null;
      if (card) last.current = card;
    };
    document.addEventListener('focusin', seen);
    return () => document.removeEventListener('focusin', seen);
  }, []);
  return last;
}

/** What the keys do. What each means is the page rules' (model/keys.ts). */
export function useKeys(page: RefObject<HTMLElement | null>, grading: Grading): void {
  const { shown, typed, tell, pickLevel, goTo, onReturn, close, undo, redo } = grading;
  const lastCard = useLastCard();
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const { target } = event;
    const asked = undoKey(event);
    // The page behind answers these too, wherever the keyboard is.
    if (asked) event.stopPropagation();
    if (!page.current || !shown || !(target instanceof Element)) return;
    const focus = focusOf(target, page.current);
    const hasCommand = (event.metaKey || event.ctrlKey) && !event.altKey;
    if (isReturnKey(event.key, focus, hasCommand, event.repeat, shown.bar.isDoneGrey)) {
      event.preventDefault();
      onReturn('returnNext');
      return;
    }
    const { does, level, sign } = meaningOf(event, asked, focus, typed.isTyped);
    if (does !== 'nothing') event.preventDefault();
    if (does === 'nothing' || does === 'taken') return;
    const cards = [...page.current.querySelectorAll<HTMLElement>('[data-keys="card"]')];
    const card = shown.cards[cards.findIndex(each => each.contains(target))];
    if (does === 'previous') goTo(shown.bar.previous.studentId);
    else if (does === 'next' || does === 'saveNext') goTo(shown.bar.next.studentId);
    else if (does === 'cardAbove') goToCard(stopFrom(page.current, target, -1));
    else if (does === 'cardBelow') goToCard(stopFrom(page.current, target, 1));
    else if (does === 'close') close();
    else if (does === 'undo') undo();
    else if (does === 'redo') redo();
    else if (does === 'putBack' || does === 'leave') {
      // Put back first: leaving a box saves what it holds.
      if (does === 'putBack') flushSync(typed.drop);
      // To a card, so a level can be given at once. Work with none leaves it on the page.
      goToCard((lastCard.current?.isConnected ? lastCard.current : cards[0]) ?? page.current);
    } else if (card) {
      const studentId = keyTarget(card, memberAt(target), shown.cell.studentId, shown.workCell.studentId);
      // − and + go with the level they are on, and would take the keyboard with them.
      stopFrom(page.current, target, 0)?.focus({ preventScroll: true });
      if (!studentId) return;
      const cell = { ...shown.cell, studentId };
      const { rowId } = card;
      if (does === 'level') pickLevel(cell, cardFor(card, studentId), level);
      else tell(plusMinusPicked(cell, rowId, sign === 1 ? 1 : -1));
    }
  });
  useEffect(() => {
    // Before a part of the page takes the key for itself.
    document.addEventListener('keydown', onKeyDown, { capture: true });
    return () => document.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);
}
