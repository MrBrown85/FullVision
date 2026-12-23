import type { KeyboardEvent, MouseEvent } from 'react';
import { useRef, useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Point } from '../../../ui/PointMenu.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import { takeBackConfirmed, titleChose, titleLines } from '../model/menuActs.ts';
import type { TitleAction } from '../model/titleMenu.ts';
import type { Results } from './gridContext.ts';
import { titleUnder } from './Titles.tsx';
import type { GridSheet } from './useChosen.ts';
import type { useOffer } from './useOffer.ts';

interface Opened {
  readonly at: Point;
  readonly column: number;
  readonly assessment: Assessment;
}

/** Under a title, for a menu opened from the keyboard, or at the pointer. */
function pointOf(event: MouseEvent | KeyboardEvent, title: Element | null): Point {
  const isPointed = 'clientX' in event && (event.clientX !== 0 || event.clientY !== 0);
  if (isPointed || !title) return 'clientX' in event ? { x: event.clientX, y: event.clientY } : { x: 0, y: 0 };
  const box = title.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.bottom };
}

/** Milliseconds a click waits to be a double-click, as today's page does. */
const SECOND_CLICK = 260;

/** The menu on an assessment's title, which acts on the students shown. A double-click types down its column instead. */
export function useTitleMenu(
  sheet: GridSheet,
  offer: ReturnType<typeof useOffer>,
  ask: Ask,
  results: Results,
  typeDown: (column: number) => void,
) {
  const { classId, students, columns } = sheet;
  const [opened, setOpened] = useState<Opened | null>(null);
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const work = opened && { classId, assessmentId: opened.assessment.id, shown: students.map(({ id }) => id) };

  const open = (event: MouseEvent | KeyboardEvent) => {
    const title = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-title]') : null;
    const column = title ? Number(title.dataset['title']) : 'clientX' in event ? titleUnder(event, sheet) : null;
    const assessment = column === null ? undefined : columns[column]?.assessment;
    if (column === null || !assessment) return;
    event.preventDefault();
    clearTimeout(waiting.current);
    if (event.type === 'dblclick') return typeDown(column);
    const show = () => setOpened({ at: pointOf(event, title), column, assessment });
    // A click from the keyboard counts none.
    if (event.type !== 'click' || event.detail === 0) show();
    else if (event.detail === 1) waiting.current = setTimeout(show, SECOND_CLICK);
  };
  const showResults = ({ id }: Assessment) =>
    results.toggle(id, document.querySelector<HTMLElement>(`:is(a, button)[data-title='${opened?.column}']`));
  /** The lines, and what each does, are the page rules' (model/menuActs.ts). Edit Assessment Details and Print
      are links. */
  const choose = (action: TitleAction | 'print') => {
    setOpened(null);
    if (!opened || !work || action === 'print') return;
    const { opens, told, question } = titleChose(work, action);
    if (opens === 'results') showResults(opened.assessment);
    if (told) offer.give(told);
    if (!question) return;
    ask(question)
      .then(isYes => isYes && takeBackConfirmed(work))
      .catch(reportError);
  };
  return { opened, menu: work && titleLines(work), open, choose, close: () => setOpened(null) };
}
