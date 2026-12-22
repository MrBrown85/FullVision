import type { KeyboardEvent, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { Cell } from '../../../data-api/marks.ts';
import { pointsTyped } from '../../../data-api/rowGrades.ts';
import { pointsProblem, typeLevel, typePoints } from '../../../data-api/typed.ts';
import type { Way } from '../model/moves.ts';
import { boxStart, refusedWords, scoreTyped } from '../model/typing.ts';
import { useGrid } from './gridContext.ts';
import css from './ScoreBox.module.css';

interface Props {
  readonly cell: Cell;
  readonly studentName: string;
  readonly assessment: Assessment;
  readonly shown: CellShown;
  readonly digit: string | null;
  /** The % beside points as they are typed, in Competencies. */
  readonly hasPercent?: boolean;
}

/** Saves what the box holds, and answers with what to tell the teacher: '' when there is nothing to say. */
function save(cell: Cell, box: HTMLInputElement, start: string, scoring: 'points' | 'levels'): string {
  // A number box reads a typo ("8..5") as blank. It isn't one, so the score stays.
  const score = box.validity.badInput ? null : scoreTyped(box.value, start, scoring);
  if (!score) return '';
  if (score.scoring === 'levels') return refusedWords(typeLevel(cell, score.level));
  return (score.points !== null && pointsProblem(cell, score.points)) || refusedWords(typePoints(cell, score.points));
}

/** Where a key that saves goes on to. */
function wayOn({ key, shiftKey }: KeyboardEvent): Way | null {
  if (key === 'Tab') return shiftKey ? 'left' : 'right';
  return key === 'Enter' ? 'down' : null;
}

/** Takes the keyboard as it opens, with the score selected when it opened on one. */
function useKeyboard(box: RefObject<HTMLInputElement | null>, selects: boolean): void {
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    if (selects) box.current?.select();
  }, [box, selects]);
}

/** The box a score is typed in, over the cell. Return saves and goes down, Tab goes across, Escape leaves the score as it
    was, and clicking away saves. */
export function ScoreBox(props: Props) {
  const grid = useGrid();
  const box = useRef<HTMLInputElement>(null);
  const isDone = useRef(false);
  const scoring = props.assessment.scoring === 'points' ? 'points' : 'levels';
  // The score may change from another device while the box is open; what it opened with is what an edit is measured by.
  const [start] = useState(() => boxStart(props.shown));
  const [text, setText] = useState(props.digit ?? start);

  useKeyboard(box, props.digit === null);
  const end = (way: Way | null) => {
    if (isDone.current || !box.current) return;
    isDone.current = true;
    const words = save(props.cell, box.current, start, scoring);
    grid.endTyping(way);
    // Named, because Return has moved on to the next student by the time it is read.
    if (words) grid.refuse(`${props.studentName}: ${words}`);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const way = wayOn(event);
    if (way) {
      event.preventDefault();
      end(way);
    } else if (event.key === 'Escape') {
      isDone.current = true;
      grid.endTyping('stay');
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
      defaultValue={props.digit ?? start}
      onChange={event => setText(event.target.value)}
      onKeyDown={onKeyDown}
      onBlur={() => end(null)}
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
      {typed?.bonus && <span className={css['bonus']}>bonus</span>}
    </span>
  );
}
