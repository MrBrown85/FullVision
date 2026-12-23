import type { FormEvent, KeyboardEvent, RefObject } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { pointsTyped } from '../../../data-api/rowGrades.ts';
import { LABELS } from '../model/labels.ts';
import type { Way } from '../model/moves.ts';
import { boxDone, boxWay } from '../model/act.ts';
import { boxStart } from '../model/typing.ts';
import { useGrid } from './gridContext.ts';
import css from './ScoreBox.module.css';

interface Props {
  readonly cell: Cell;
  readonly assessment: Assessment;
  readonly shown: CellShown;
  readonly digit: string | null;
  /** The % beside points as they are typed, in Competencies. */
  readonly hasPercent?: boolean;
}

/** Saves what the box holds, and answers with what to tell the teacher: '' when there is nothing to say. */
function save(cell: Cell, box: HTMLInputElement, isTyped: boolean, scoring: 'points' | 'levels'): string {
  // A number box reads a typo ("8..5") as blank. It isn't one, so the score stays.
  return box.validity.badInput ? '' : boxDone(cell, box.value, isTyped, scoring);
}

/** Takes the keyboard as it opens, with the score selected when it opened on one. */
function useKeyboard(box: RefObject<HTMLInputElement | null>, selects: boolean): void {
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    if (selects) box.current?.select();
  }, [box, selects]);
}

/** Tells of the box going with no blur, which is what Back and a closed window give. */
function useGone(box: RefObject<HTMLInputElement | null>, onGone: (input: HTMLInputElement) => void): void {
  const gone = useEffectEvent(onGone);
  useEffect(() => {
    const input = box.current;
    if (!input) return undefined;
    const leave = () => gone(input);
    // Before the outbox stops listening for this page's saves (shared/offline-queue.ts).
    window.addEventListener('pagehide', leave, { capture: true });
    return () => {
      window.removeEventListener('pagehide', leave, { capture: true });
      // StrictMode ends every effect once as the box opens, with the box still on the page.
      if (!input.isConnected) leave();
    };
  }, [box]);
}

/** What the box opened with, what it holds now, and whether anyone has typed in it: the digit that opened it counts. */
function useTyped({ digit, shown }: Props) {
  // The score may change from another device while the box is open: the box keeps what it opened with.
  const [start] = useState(() => digit ?? boxStart(shown));
  const [text, setText] = useState(start);
  const isTyped = useRef(digit !== null);
  const onInput = (event: FormEvent<HTMLInputElement>) => {
    isTyped.current = true;
    setText(event.currentTarget.value);
  };
  return { start, text, isTyped, onInput };
}

/** The box a score is typed in, over the cell. Return saves and goes down, Tab goes across, Escape leaves the score as it
    was, and leaving any other way saves. */
export function ScoreBox(props: Props) {
  const grid = useGrid();
  const box = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);
  const scoring = props.assessment.scoring === 'points' ? 'points' : 'levels';
  const { start, text, isTyped, onInput } = useTyped(props);

  useKeyboard(box, props.digit === null);
  const end = (input: HTMLInputElement, way: Way | null) => {
    if (isDone.current) return;
    isDone.current = true;
    const words = save(props.cell, input, isTyped.current, scoring);
    grid.endTyping(way);
    if (words) grid.refuse(words);
  };
  useGone(box, input => end(input, null));
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const way = boxWay(event.key, event.shiftKey);
    if (way) {
      event.preventDefault();
      end(event.currentTarget, way);
    } else if (event.key === 'Escape') {
      isDone.current = true;
      grid.endTyping('stay');
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault(); // or the browser changes the score by one
    }
  };
  const input = (
    <input
      ref={box}
      className={css[props.hasPercent ? 'line' : 'box']}
      type="number"
      inputMode={scoring === 'points' ? 'decimal' : 'numeric'}
      step={scoring === 'points' ? 'any' : 1}
      aria-label={`Score for ${props.assessment.title}`}
      defaultValue={start}
      onInput={onInput} // not onChange, which says nothing of a 3 typed over a 3
      onKeyDown={onKeyDown}
      onBlur={event => end(event.currentTarget, null)}
    />
  );
  if (!props.hasPercent) return input;
  return (
    <span className={css['withPercent']}>
      {input}
      <Percent cell={props.cell} text={text} />
    </span>
  );
}

function Percent({ cell, text }: { readonly cell: Cell; readonly text: string }) {
  const typed = pointsTyped(cell, text);
  return (
    <span className={css['percent']}>
      {typed?.percent}
      {typed?.bonus && <span className={css['bonus']}>{LABELS.bonusUnit}</span>}
    </span>
  );
}
