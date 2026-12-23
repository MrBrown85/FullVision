import type { ChangeEvent, FocusEvent } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { DetailRefusal, TypedDetail } from '../../../data-api/classDetails.ts';
import { saveClassDetail } from '../../../data-api/classDetails.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useUnsaved } from '../../../data-api/useDoor.ts';

type Box = HTMLInputElement | HTMLTextAreaElement;

/** A box that saves as the teacher leaves it, by any way out, with no Save button. What is typed stays through every
    redraw, unless the saved words changed meanwhile, as from another device: then those show. Refused, it takes the
    cursor back, and says so until something is typed. */
export function useSavedOnLeaving(classId: ClassId, detail: TypedDetail, saved: string) {
  const [typed, setTyped] = useState<{ readonly text: string; readonly over: string } | null>(null);
  const [refusal, setRefusal] = useState<DetailRefusal | null>(null);
  const text = typed?.over === saved ? typed.text : saved;
  const isChanged = text.trim() !== saved;
  const leave = () => (isChanged ? saveClassDetail(classId, detail, text) : null);
  const leaveLast = useEffectEvent(leave);
  useUnsaved(`class-settings|${classId}|${detail}`, isChanged);
  // Back, or another page, takes the box away without its blur.
  useEffect(() => () => void leaveLast(), []);
  const box = {
    value: text,
    'aria-invalid': refusal !== null,
    onChange: (event: ChangeEvent<Box>) => {
      setRefusal(null);
      setTyped({ text: event.target.value, over: saved });
    },
    onBlur: (event: FocusEvent<Box>) => {
      const why = leave();
      setRefusal(why);
      if (why) event.currentTarget.focus();
      else setTyped(null);
    },
  };
  return { box, refusal };
}
