// What a key does in the Grader, by where the keyboard is. The screen does it: it moves, or asks act.ts.

/** card: a criterion's or a competency's. score: the Score box. comment: a comment. number: any other box. check: a
    checklist's. question: anything open over the page. */
export type GraderFocus = 'card' | 'score' | 'comment' | 'number' | 'check' | 'question' | 'page';

export interface GraderKey {
  /** saveNext: leave the box, which saves it, then the next student. putBack: the box takes the saved words again, and is
      left. leave: the box keeps its words, and is left. close: leave the box and close the Grader. undo, redo: this
      class's last change (undoLast, redoLast). taken: nothing, and the browser does nothing with it either. */
  readonly does:
    | 'nothing'
    | 'taken'
    | 'previous'
    | 'next'
    | 'cardAbove'
    | 'cardBelow'
    | 'level'
    | 'plusMinus'
    | 'saveNext'
    | 'putBack'
    | 'leave'
    | 'close'
    | 'undo'
    | 'redo';
  /** With level: the one to pick (levelPicked). */
  readonly level: number;
  /** With plusMinus: 1 or -1 (plusMinusPicked). */
  readonly sign: -1 | 0 | 1;
}

const doing = (does: GraderKey['does']): GraderKey => ({ does, level: 0, sign: 0 });
const NOTHING = doing('nothing');

const SIGNS: Readonly<Record<string, 1 | -1>> = { '+': 1, '=': 1, '-': -1, _: -1 };

function onEscape(focus: GraderFocus, isTyped: boolean): GraderKey {
  if (focus === 'comment') return doing('leave');
  return doing((focus === 'score' || focus === 'number') && isTyped ? 'putBack' : 'close');
}

function onCard(key: string, hasShift: boolean): GraderKey | null {
  if (/^[1-6]$/.test(key)) return { ...doing('level'), level: Number(key) };
  const sign = SIGNS[key];
  if (sign) return { ...doing('plusMinus'), sign };
  if (hasShift) return null;
  return key === 'ArrowDown' ? doing('cardBelow') : key === 'ArrowUp' ? doing('cardAbove') : null;
}

/** A box being typed in has its own Undo, and a comment's box always. */
function onModified(key: string, focus: GraderFocus, isTyped: boolean, hasShift: boolean): GraderKey {
  if (key.toLowerCase() !== 'z' || isTyped || focus === 'comment') return NOTHING;
  return doing(hasShift ? 'redo' : 'undo');
}

/** A key held down gives no grade: a level, a sign, or Return on a status, a question or in the Score box, which would go on
    through the class. The arrows go on, and so does typing. */
const onHeld = (key: string, focus: GraderFocus): GraderKey | null =>
  focus !== 'comment' && (key === 'Enter' || (focus === 'card' && (/^[1-6]$/.test(key) || key in SIGNS)))
    ? doing('taken')
    : null;

/** `isTyped`: the box no longer holds what is saved. `hasModifier`: ⌘, Ctrl or ⌥ is down. `isHeld`: the key is repeating. */
export function graderKeyDoes(
  key: string,
  focus: GraderFocus,
  isTyped: boolean,
  hasShift: boolean,
  hasModifier: boolean,
  isHeld: boolean,
): GraderKey {
  const held = isHeld ? onHeld(key, focus) : null;
  if (held) return held;
  if (focus === 'question') return NOTHING;
  if (key === 'Enter' && focus === 'score') return doing('saveNext');
  if (hasModifier) return onModified(key, focus, isTyped, hasShift);
  if (key === 'Escape') return onEscape(focus, isTyped);
  const onIt = focus === 'card' ? onCard(key, hasShift) : null;
  if (onIt) return onIt;
  const steps = focus === 'card' || focus === 'page' || (focus === 'score' && !isTyped);
  if (!steps || hasShift) return NOTHING;
  return key === 'ArrowLeft' ? doing('previous') : key === 'ArrowRight' ? doing('next') : NOTHING;
}

/** ⌘Return or Ctrl+Enter is Return & Next (`returnNext`), from a box too. Asked before graderKeyDoes, which has the key when
    this is false. `hasDraft`: that button is there and blue, before what is being typed is saved, so a first score still in
    its box is only saved. `hasCommand`: ⌘ or Ctrl is down, and not ⌥. A key held down returns one grade. */
export const isReturnKey = (
  key: string,
  focus: GraderFocus,
  hasCommand: boolean,
  isHeld: boolean,
  hasDraft: boolean,
): boolean => key === 'Enter' && hasCommand && hasDraft && !isHeld && focus !== 'question';
