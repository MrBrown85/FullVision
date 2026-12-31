import { useEffect, useEffectEvent } from 'react';
import type { ClassId } from '../data-api/ids.ts';
import { openClass, openClassId } from '../data-api/open.ts';

/** Not opened: not one of this teacher's, or another was picked first. */
type Outcome = 'opened' | 'not opened' | 'failed';
type OnEnd = (outcome: Outcome) => void;

const nothing = (): OnEnd => () => {};

/** Opens the class a link names, for every page. Once for each: a class the teacher picks after that stays open. Null has
    nothing to open. `onStart` gives what to do at the end, for that link however the address changes meanwhile. `again` is
    for a page that answers two links to one class: it changes with the link. */
export function useLinkedClass(
  course: ClassId | null | undefined,
  onStart: () => OnEnd = nothing,
  again?: unknown,
): void {
  const start = useEffectEvent(onStart);
  useEffect(() => {
    if (!course) return;
    const onEnd = start();
    const opening = course === openClassId() ? Promise.resolve(true) : openClass(course);
    opening
      .then(isOpen => (isOpen ? 'opened' : 'not opened'))
      .catch((error: unknown) => {
        reportError(error);
        return 'failed' as const;
      })
      .then(onEnd)
      .catch((error: unknown) => reportError(error));
  }, [course, again]);
}
