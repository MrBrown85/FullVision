import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { ResultsLook } from '../model/look.ts';
import { FIRST_LOOK } from '../model/look.ts';
import type { BodyProps } from './body.ts';
import type { Grade, Observe, Ways } from './ClassResults.tsx';
import { ClassResults } from './ClassResults.tsx';

interface Shown {
  readonly assessmentId: AssessmentId;
  /** What opened it. The keyboard goes back there. */
  readonly opener: HTMLElement | null;
  readonly isOpen: boolean;
  /** Goes up each time it opens. */
  readonly opening: number;
}

type Open = (assessmentId: AssessmentId, opener: HTMLElement | null) => void;

/** What opened it, or what would now: a page that has drawn itself again has a new button for the same work. */
const backTo = ({ opener, assessmentId }: Shown): HTMLElement | null =>
  opener?.isConnected
    ? opener
    : (document.querySelector<HTMLElement>(`[data-results='${CSS.escape(assessmentId)}']`) ??
      document.querySelector<HTMLElement>('[role="grid"]'));

/** Class Results, for any page with a piece of work on it: put `panel` beside the page, then `toggle(work, opener)` from
    a button marked `data-results`. */
export function useClassResults(props: {
  readonly classId: ClassId;
  readonly ways: Ways;
  readonly observe: Observe;
  readonly grade: Grade;
  readonly onMarked: BodyProps['onMarked'];
}): {
  readonly panel: ReactNode;
  /** The work whose results are open. */
  readonly openOn: AssessmentId | null;
  readonly open: Open;
  /** Opens its results, or puts them away when they are open. */
  readonly toggle: Open;
} {
  const [shown, setShown] = useState<Shown | null>(null);
  const [look, setLook] = useState<{ readonly of: AssessmentId; readonly look: ResultsLook } | null>(null);
  const openOn = shown?.isOpen ? shown.assessmentId : null;
  const close = () => {
    if (!shown) return;
    setShown({ ...shown, isOpen: false });
    backTo(shown)?.focus({ preventScroll: true });
  };
  const open: Open = (assessmentId, opener) => {
    if (look?.of !== assessmentId) setLook(null);
    setShown({ assessmentId, opener, isOpen: true, opening: (shown?.opening ?? 0) + 1 });
  };
  const toggle: Open = (assessmentId, opener) => (openOn === assessmentId ? close() : open(assessmentId, opener));
  const panel = shown && (
    <ClassResults
      {...props}
      {...shown}
      look={look?.look ?? FIRST_LOOK}
      onLook={next => setLook({ of: shown.assessmentId, look: next })}
      onClose={close}
      onGone={() => setShown(null)}
    />
  );
  return { panel, openOn, open, toggle };
}
