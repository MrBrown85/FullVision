import { useEffect, useEffectEvent } from 'react';
import type { ClassId, StudentId } from '../../../data-api/ids.ts';
import { readRoster } from '../../../data-api/roster.ts';

/** Keys of their own: a box, a menu, a switch, or anything in a box over the page. */
const KEEPS = 'input, textarea, select, [role=menu], [role=tab], [role=dialog], [role=alertdialog], [contenteditable]';

/** With one student picked, Left and Right go to the one before or after in the class list, as it is searched, and the keyboard stays on the
    same row. In a points box they do too: there is nothing to move through but a few figures. */
export function useSteps(
  classId: ClassId,
  student: StudentId | null,
  found: readonly StudentId[] | null,
  onStudent: (student: StudentId) => void,
): void {
  const step = useEffectEvent((event: KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey || event.defaultPrevented) return;
    const { target } = event;
    if (target instanceof Element && target.closest(KEEPS) && !target.matches('input[data-score]')) return;
    const order = found ?? readRoster(classId).map(({ id }) => id);
    const next = student && order[order.indexOf(student) + by];
    if (!next) return;
    event.preventDefault();
    onStudent(next);
  });
  useEffect(() => {
    if (!student) return undefined;
    const press = (event: KeyboardEvent) => step(event);
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, [student]);
}
