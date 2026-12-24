import { useEffect, useRef, useState } from 'react';
import type { AssessmentId, CompetencyId, StudentId } from '../../../data-api/ids.ts';
import type { PieceFilter } from '../model/pieces.ts';

interface Narrowed {
  readonly filter: PieceFilter;
  readonly competency: CompetencyId | null;
}
const ALL: Narrowed = { filter: 'all', competency: null };

/** What All Your Work is narrowed to, for this visit to this student. */
export function useOverviewView(studentId: StudentId) {
  const [kept, setKept] = useState<Narrowed & { readonly of: StudentId }>();
  const { filter, competency } = kept?.of === studentId ? kept : ALL;
  return {
    filter,
    competency,
    narrow: (to: Partial<Narrowed>) => setKept({ filter, competency, ...to, of: studentId }),
  };
}

export type OverviewView = ReturnType<typeof useOverviewView>;

/** What is pointed at: a day, a competency or a level. The others that go with it stay bright, and the rest dim. */
export type Pointed =
  | { readonly kind: 'day'; readonly day: string }
  | { readonly kind: 'competency'; readonly id: CompetencyId }
  | { readonly kind: 'level'; readonly level: number };

/** One part of the page alone on the screen, to turn toward a student: give it the ref. A browser that can't fill the
 * screen with it fills its page. */
export function useFullScreen() {
  const part = useRef<HTMLDivElement>(null);
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    if (!isFull) return undefined;
    const left = () => {
      if (!document.fullscreenElement) setIsFull(false);
    };
    const pressed = ({ key }: KeyboardEvent) => key === 'Escape' && setIsFull(false);
    document.addEventListener('fullscreenchange', left);
    document.addEventListener('keydown', pressed);
    return () => {
      document.removeEventListener('fullscreenchange', left);
      document.removeEventListener('keydown', pressed);
    };
  }, [isFull]);
  const leave = () => {
    setIsFull(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  const enter = () => {
    setIsFull(true);
    part.current?.requestFullscreen?.().catch(() => {});
  };
  return { part, isFull, leave, toggle: isFull ? leave : enter };
}

/** The piece that flashes, to show which one a day led to. */
export function useFlash() {
  const [flashing, setFlashing] = useState<AssessmentId | null>(null);
  useEffect(() => {
    if (!flashing) return undefined;
    const timer = setTimeout(() => setFlashing(null), 1200);
    return () => clearTimeout(timer);
  }, [flashing]);
  return { flashing, flash: setFlashing };
}
