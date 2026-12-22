import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { CellShown } from '../../../data-api/grades.ts';
import type { Cell } from '../../../data-api/marks.ts';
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
}

/** Saves what the box holds, and answers with what to tell the teacher: '' when there is nothing to say. */
function save(cell: Cell, box: HTMLInputElement, start: string, scoring: 'points' | 'levels'): string {
  // A number box reads a typo ("8..5") as blank. It isn't one, so the score stays.
  const score = box.validity.badInput ? null : scoreTyped(box.value, start, scoring);
  if (!score) return '';
  if (score.scoring === 'levels') return refusedWords(typeLevel(cell, score.level));
  return (score.points !== null && pointsProblem(cell, score.points)) || refusedWords(typePoints(cell, score.points));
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

  useEffect(() => {
    box.current?.focus({ preventScroll: true });
    if (props.digit === null) box.current?.select();
  }, [props.digit]);

  const end = (way: Way | null) => {
    if (isDone.current || !box.current) return;
    isDone.current = true;
    const words = save(props.cell, box.current, start, scoring);
    grid.endTyping(way);
    // Named, because Return has moved on to the next student by the time it is read.
    if (words) grid.refuse(`${props.studentName}: ${words}`);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const way = { Enter: 'down', Tab: event.shiftKey ? 'left' : 'right' } as const;
    if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      end(way[event.key]);
    } else if (event.key === 'Escape') {
      isDone.current = true;
      grid.endTyping('stay');
    }
  };
  return (
    <input
      ref={box}
      className={css['box']}
      type="number"
      inputMode={scoring === 'points' ? 'decimal' : 'numeric'}
      step={scoring === 'points' ? 'any' : 1}
      aria-label={`Score for ${props.assessment.title}`}
      defaultValue={props.digit ?? start}
      onKeyDown={onKeyDown}
      onBlur={() => end(null)}
    />
  );
}
