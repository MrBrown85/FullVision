import { useEffect, useRef, useState } from 'react';
import type { HandInId, PinId } from '../../../../data-api/ids.ts';
import { toPinId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { OpenedPins, Pin } from '../../../../data-api/pins.ts';
import { openPins } from '../../../../data-api/pins.ts';
import type { OpenedWriting } from '../../../../data-api/writing.ts';
import type { Passage, PinDraft, ShownPin } from '../../model/pins.ts';
import { draftKept, inOrder, pinGone } from '../../model/pins.ts';

/** Comments half written, kept while another student is open or the Grader is closed. */
const halfWritten = new Map<HandInId, PinDraft>();
/** A new comment's id until it is kept. */
const NEW = toPinId('new');

const withDraft = (pins: readonly Pin[], draft: PinDraft | null): readonly ShownPin[] =>
  inOrder(draft ? [...pins.filter(({ id }) => id !== draft.id), { ...draft, id: draft.id ?? NEW }] : pins);

/** What of them is on the page, once the writing is. */
function useOpened({ classId, assessmentId, studentId }: Cell, id: HandInId, writing: OpenedWriting | null) {
  const [pins, setPins] = useState<readonly Pin[]>([]);
  const opened = useRef<OpenedPins>(null);
  useEffect(() => {
    if (!writing) return undefined;
    let isLeft = false;
    const length = Array.from(writing.words).length;
    openPins({ classId, assessmentId, studentId }, id, length)
      .then(came => {
        if (isLeft || !came) return;
        opened.current = came;
        setPins(came.now());
      })
      .catch(reportError);
    return () => {
      isLeft = true;
    };
  }, [classId, assessmentId, studentId, id, writing]);
  const change = (does: Parameters<OpenedPins['change']>[0]) => {
    const all = opened.current;
    if (!all) return;
    const saved = all.change(does);
    setPins(all.now());
    saved.then(() => setPins(all.now())).catch(reportError);
  };
  return { pins, change };
}

/** The comments pinned to one writing: which is lit, and the one being written. */
export function usePins(cell: Cell, id: HandInId, writing: OpenedWriting | null) {
  const { pins, change } = useOpened(cell, id, writing);
  const [draft, setDraft] = useState<PinDraft | null>(() => halfWritten.get(id) ?? null);
  const [lit, setLit] = useState<PinId | null>(null);
  const write = (next: PinDraft | null) => {
    if (next) halfWritten.set(id, next);
    else halfWritten.delete(id);
    setDraft(next);
  };
  const keep = () => {
    if (!draft) return;
    const made = toPinId(crypto.randomUUID());
    const does = draftKept(draft, made);
    write(null);
    setLit(draft.text.trim() ? (draft.id ?? made) : null);
    if (does) change(does);
  };
  return {
    shown: withDraft(pins, draft),
    draft,
    /** The one being written, or the one lit. */
    lit: draft ? (draft.id ?? NEW) : lit,
    /** A new one on these words. One half written is kept first. */
    begin: (at: Passage) => {
      keep();
      write({ ...at, id: null, text: '' });
    },
    edit: (pin: Pin) => write(pin),
    type: (text: string) => draft && write({ ...draft, text }),
    keep,
    drop: () => write(null),
    remove: (pin: PinId) => {
      setLit(null);
      change(pinGone(pin));
    },
    /** Pressed again, neither it nor its words are lit. */
    press: (pin: PinId) => {
      if (!draft) setLit(lit === pin ? null : pin);
    },
  };
}

export type Pins = ReturnType<typeof usePins>;
