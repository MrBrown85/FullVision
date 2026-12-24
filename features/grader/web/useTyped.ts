import type { ChangeEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { GraderTold } from '../model/act.ts';

type Save = (text: string) => GraderTold | null;

/** What is being typed, and not what is saved. It keeps its own save, so wherever the page has gone on to, the words go
    to the student they were typed for. */
interface Typed {
  readonly box: string;
  readonly text: string;
  /** What was saved as the typing began. */
  readonly was: string;
  readonly save: Save;
  /** Saved while it was still being typed in. */
  readonly isSaved: boolean;
  readonly savesAfter: number;
}

/** What a box is given to draw. */
export interface BoxProps {
  readonly value: string;
  readonly onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  readonly onBlur: () => void;
}
type BoxOf = (box: string, saved: string, save: Save, savesAfter?: number) => BoxProps;

/** Has what else is half typed on the page saved with `leave`. Answers with the way to stop. */
export type AlsoLeave = (does: () => void) => () => void;

/** The one box being typed in. `leave` saves it: call it before anything takes the page away from under it. A change from
    another device shows once it is left. */
export function useTyped(tell: (told: GraderTold) => void) {
  const [typed, setTyped] = useState<Typed | null>(null);
  const save = () => {
    if (!typed || typed.isSaved || typed.text === typed.was) return;
    const told = typed.save(typed.text);
    if (told) tell(told);
  };
  const [others] = useState(() => new Set<() => void>());
  const alsoLeave: AlsoLeave = does => {
    others.add(does);
    return () => others.delete(does);
  };
  const drop = () => setTyped(null);
  const leaveBox = () => {
    save();
    drop();
  };
  const leave = () => {
    leaveBox();
    for (const does of others) does();
  };
  const rest = useEffectEvent(() => {
    save();
    if (typed) setTyped({ ...typed, was: typed.text, isSaved: true });
  });
  useEffect(() => {
    if (!typed?.savesAfter || typed.isSaved) return undefined;
    const timer = setTimeout(rest, typed.savesAfter);
    return () => clearTimeout(timer);
  }, [typed]);
  useGone(leaveBox);
  const boxOf: BoxOf = (box, saved, keep, savesAfter = 0) => {
    const mine = typed?.box === box ? typed : null;
    return {
      value: mine?.text ?? saved,
      onChange: ({ target }) =>
        setTyped({ box, text: target.value, was: mine?.was ?? saved, save: keep, isSaved: false, savesAfter }),
      onBlur: leaveBox,
    };
  };
  return { boxOf, leave, alsoLeave, drop, isTyped: typed !== null && typed.text !== typed.was };
}

/** Saves too when the page goes with no blur, which is what Back and a closed window give. */
function useGone(leave: () => void): void {
  const gone = useEffectEvent(leave);
  useEffect(() => {
    const close = () => gone();
    // Before the outbox stops listening for this page's saves (shared/offline-queue.ts).
    window.addEventListener('pagehide', close, { capture: true });
    return () => {
      window.removeEventListener('pagehide', close, { capture: true });
      close();
    };
  }, []);
}
