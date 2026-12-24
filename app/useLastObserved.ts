import type { KeyboardEvent } from 'react';
import { useState } from 'react';
import type { ClassId, StudentId } from '../data-api/ids.ts';
import { useDoor } from '../data-api/useDoor.ts';
import type { LastObserved } from '../features/observations/model/roster.ts';
import { readLastObserved } from '../features/observations/model/roster.ts';
import { useReportBeside } from './useReportBeside.ts';
import { usePicked } from './usePicked.tsx';

const NOTHING: readonly LastObserved[] = [];

/** What the class list says beside Observations, in place of the grades. Null beside any other page. */
export function useLastObserved(classId: ClassId) {
  // Print Reports picks students too, and keeps the grades.
  const isReporting = useReportBeside(classId) !== null;
  const { picked: inList } = usePicked(classId);
  const picked = isReporting ? null : inList;
  const isBeside = picked !== null;
  const days = useDoor(() => (isBeside ? readLastObserved(classId) : NOTHING));
  const overdue = days.filter(({ isOverdue }) => isOverdue).length;
  const [isOnly, setIsOnly] = useState(false);
  // Off once nobody is overdue, and on another page or class.
  const [shownFor, setShownFor] = useState(classId);
  if (shownFor !== classId) setShownFor(classId);
  if (isOnly && (!overdue || !isBeside || shownFor !== classId)) setIsOnly(false);
  if (!picked) return null;
  return {
    of: (id: StudentId) => days.find(each => each.studentId === id),
    /** Those picked stay in the list, so writing to one doesn't take their row away. */
    isListed: (id: StudentId) =>
      !isOnly || picked.includes(id) || days.some(each => each.studentId === id && each.isOverdue),
    overdue,
    isOnly,
    toggle: () => setIsOnly(!isOnly),
  };
}

/** ↑ and ↓ go to the next name and press it. */
export function goToNext(event: KeyboardEvent<HTMLElement>): void {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step || event.altKey || event.metaKey || event.ctrlKey) return;
  const names = [...(event.currentTarget.closest('ul')?.querySelectorAll('a') ?? [])];
  const at = names.findIndex(name => name === event.currentTarget);
  const next = names[at + step];
  if (at < 0) return;
  event.preventDefault();
  next?.focus();
  next?.click();
}
