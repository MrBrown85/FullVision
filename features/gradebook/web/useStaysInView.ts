import type { RefObject } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect } from 'react';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { assessmentIdNow } from '../../../data-api/ids.ts';
import type { Undone } from '../../../data-api/undo.ts';
import { EDGE, scrolledTo } from '../model/gridSize.ts';
import type { Place } from '../model/moves.ts';
import type { GridSheet } from './useChosen.ts';

/** The page has less room, for a panel beside it or a smaller window. What is looked at stays in view if it was. */
export function useStaysInView(box: RefObject<HTMLElement | null>, sheet: GridSheet, place: Place | null): void {
  const keep = useEffectEvent((element: HTMLElement, width: number, height: number) => {
    const column = place && sheet.columns[place.column];
    if (!place) return;
    const across = (room: number) =>
      column ? scrolledTo(column, element.scrollLeft, room - sheet.names) : element.scrollLeft;
    const down = (room: number) =>
      scrolledTo({ left: place.row * sheet.row, width: sheet.row }, element.scrollTop, room - sheet.titles - EDGE);
    if (across(width) !== element.scrollLeft || down(height) !== element.scrollTop) return;
    element.scrollTo({ left: across(element.clientWidth), top: down(element.clientHeight), behavior: 'instant' });
  });
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return undefined;
    let [width, height] = [element.clientWidth, element.clientHeight];
    const resized = new ResizeObserver(() => {
      if (element.clientWidth < width || element.clientHeight < height) keep(element, width, height);
      [width, height] = [element.clientWidth, element.clientHeight];
    });
    resized.observe(element);
    return () => resized.disconnect();
  }, [box]);
}

/** The assessment just made, until it has been shown. */
export interface Newest {
  readonly id: AssessmentId | null;
  readonly onShown: () => void;
}

/** An assessment just made is scrolled into view once, wherever the sort puts it, with its title, which leans `lean` past
    its column. */
export function useShowsNew(box: RefObject<HTMLElement | null>, sheet: GridSheet, newest: Newest, lean: number): void {
  const { id } = newest;
  const show = useEffectEvent((made: AssessmentId) => {
    newest.onShown();
    const column = sheet.columns.find(({ assessment }) => assessment.id === assessmentIdNow(made));
    const element = box.current;
    if (!column || !element) return;
    const { left, width } = column;
    const across = scrolledTo({ left, width: width + lean }, element.scrollLeft, element.clientWidth - sheet.names);
    element.scrollTo({ left: across, behavior: 'instant' });
  });
  useEffect(() => {
    if (!id) return undefined;
    // The next frame has the sizes as measured.
    const frame = requestAnimationFrame(() => show(id));
    return () => cancelAnimationFrame(frame);
  }, [id]);
}

/** The student and the work of a cell that was left for another page. */
export interface BackOn {
  readonly classId: ClassId;
  readonly studentId: StudentId | null;
  readonly assessmentId: AssessmentId;
}

/** That cell is chosen as the page opens again, in view and with the keyboard on it. */
export function useComesBack(backOn: BackOn | null, show: (at: Undone) => void): void {
  const come = useEffectEvent(() => {
    if (!backOn?.studentId) return;
    const { classId, studentId, assessmentId } = backOn;
    show({ cell: { classId, studentId, assessmentId, rowId: null } });
  });
  useEffect(() => {
    // The next frame has the sizes as measured.
    const frame = requestAnimationFrame(() => come());
    return () => cancelAnimationFrame(frame);
  }, []);
}
