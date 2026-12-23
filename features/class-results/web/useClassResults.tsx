import type { ReactNode } from 'react';
import { useState } from 'react';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { ResultsLook } from '../model/look.ts';
import { FIRST_LOOK } from '../model/look.ts';
import type { BodyProps } from './body.ts';
import type { Observe, Ways } from './ClassResults.tsx';
import { ClassResults } from './ClassResults.tsx';

interface Shown {
  readonly assessmentId: AssessmentId;
  /** What opened it. The keyboard goes back there. */
  readonly opener: HTMLElement | null;
  readonly isOpen: boolean;
}

/** Class Results, for any page with a piece of work on it: put `panel` beside the page, then `toggle(work, opener)`. */
export function useClassResults(props: {
  readonly classId: ClassId;
  readonly ways: Ways;
  readonly observe: Observe;
  readonly onMarked: BodyProps['onMarked'];
}): {
  readonly panel: ReactNode;
  /** The work whose results are open. */
  readonly openOn: AssessmentId | null;
  /** Opens its results. Pressing what opened them puts them away. */
  readonly toggle: (assessmentId: AssessmentId, opener: HTMLElement | null) => void;
} {
  const [shown, setShown] = useState<Shown | null>(null);
  const [look, setLook] = useState<{ readonly of: AssessmentId; readonly look: ResultsLook } | null>(null);
  const openOn = shown?.isOpen ? shown.assessmentId : null;
  const close = () => {
    setShown(shown && { ...shown, isOpen: false });
    shown?.opener?.focus({ preventScroll: true });
  };
  const toggle = (assessmentId: AssessmentId, opener: HTMLElement | null) => {
    if (openOn === assessmentId && opener !== null && opener === shown?.opener) return close();
    if (look?.of !== assessmentId) setLook(null);
    setShown({ assessmentId, opener, isOpen: true });
  };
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
  return { panel, openOn, toggle };
}
