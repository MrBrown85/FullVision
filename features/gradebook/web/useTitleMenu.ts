import type { KeyboardEvent, MouseEvent } from 'react';
import { useState } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { BlankStatus } from '../../../data-api/blanks.ts';
import { hasMarkedBlanks, markBlankCells, unmarkBlankCells } from '../../../data-api/blanks.ts';
import { readClassFigure } from '../../../data-api/results.ts';
import { readReturned, readToReturn, returnGrades, takeBackGrades } from '../../../data-api/returns.ts';
import type { Point } from '../../../ui/PointMenu.tsx';
import type { Ask } from '../../../ui/useQuestion.tsx';
import type { TitleAction } from '../model/titleMenu.ts';
import { blanksWords, takeBackQuestion } from '../model/titleMenu.ts';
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

/** The menu on an assessment's title. It acts on the students shown. */
export function useTitleMenu(sheet: GridSheet, offer: ReturnType<typeof useOffer>, ask: Ask, results: Results) {
  const { classId, students, columns } = sheet;
  const [opened, setOpened] = useState<Opened | null>(null);
  const shown = students.map(({ id }) => id);

  const open = (event: MouseEvent | KeyboardEvent) => {
    const title = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-title]') : null;
    const column = title ? Number(title.dataset['title']) : 'clientX' in event ? titleUnder(event, sheet) : null;
    const assessment = column === null ? undefined : columns[column]?.assessment;
    if (column === null || !assessment) return;
    event.preventDefault();
    setOpened({ at: pointOf(event, title), column, assessment });
  };
  const mark = ({ id }: Assessment, status: BlankStatus) => {
    const count = markBlankCells(classId, id, shown, status);
    if (count) offer.tell(blanksWords(count, status));
  };
  const askToTakeBack = async ({ id }: Assessment) => {
    const { students: whose, names } = readReturned(classId, id, shown);
    if (whose.length && (await ask(takeBackQuestion(names)))) takeBackGrades(classId, id, whose);
  };
  const showResults = ({ id }: Assessment) =>
    results.toggle(id, document.querySelector<HTMLElement>(`[data-title='${opened?.column}']`));
  const act: Readonly<Record<TitleAction, (on: Assessment) => unknown>> = {
    return: ({ id }) => returnGrades(classId, id, shown),
    results: showResults,
    // The line is a link.
    edit: () => null,
    missing: on => mark(on, 'missing'),
    excused: on => mark(on, 'excused'),
    undoBlanks: ({ id }) => unmarkBlankCells(classId, id),
    takeBack: on => askToTakeBack(on).catch(reportError),
  };
  const choose = (action: TitleAction) => {
    setOpened(null);
    if (opened) act[action](opened.assessment);
  };
  const about = opened && {
    toReturn: readToReturn(classId, opened.assessment.id, shown),
    returned: readReturned(classId, opened.assessment.id, shown).students.length,
    hasMarkedBlanks: hasMarkedBlanks(classId, opened.assessment.id),
    average: opened.assessment.scoring === 'dibels' ? '' : readClassFigure(classId, opened.assessment.id).text,
  };
  return { opened, about, open, choose, close: () => setOpened(null) };
}
