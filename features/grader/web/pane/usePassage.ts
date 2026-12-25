import type { PointerEvent, RefObject } from 'react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { Passage } from '../../model/pins.ts';
import { passageOf, sentenceAt } from '../../model/pins.ts';
import { placeAt, placesIn, rangeOn, selectedIn } from './passages.ts';
import type { Picker } from './usePicker.ts';

type Sheet = RefObject<HTMLElement | null>;

/** A part of the sheet, from its top left. */
interface Spot {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The lines of some words, on the sheet. */
function linesOf(sheet: HTMLElement, range: Range): readonly Spot[] {
  const from = sheet.getBoundingClientRect();
  return [...range.getClientRects()].map(({ left, top, width, height }) => ({
    left: left - from.left,
    top: top - from.top,
    width,
    height,
  }));
}

/** The end of the first line selected. Null with nothing of this sheet selected. */
function endOfFirst(sheet: HTMLElement | null): Spot | null {
  const range = sheet && selectedIn(sheet);
  const lines = range ? linesOf(sheet, range) : [];
  const [first] = lines;
  if (!first) return null;
  const same = lines.filter(({ top }) => Math.abs(top - first.top) < 4);
  return { ...first, left: Math.max(...same.map(({ left, width }) => left + width)), width: 0 };
}

/** The sentence under the pointer once Comment is pressed on the bar, which a press pins to. */
function useSentence(sheet: Sheet, words: string, isPicking: boolean) {
  const [sentence, setSentence] = useState<Passage | null>(null);
  const [lines, setLines] = useState<readonly Spot[]>([]);
  const show = (next: Passage | null) => {
    if (next?.start === sentence?.start && next?.end === sentence?.end) return;
    setSentence(next);
    setLines(next && sheet.current ? linesOf(sheet.current, rangeOn(sheet.current, next)) : []);
  };
  return {
    lines: isPicking && sentence ? lines : [],
    onMove: ({ clientX, clientY }: PointerEvent) => {
      if (!isPicking || !sheet.current) return;
      const at = placeAt(sheet.current, clientX, clientY);
      show(at === null ? null : sentenceAt(words, at));
    },
    onLeave: () => show(null),
  };
}

/** The words a comment is about to be pinned to: those selected, or a sentence. `onBegin` opens the comment. Without a
    `picker` it takes none, and while one is being written there is no button by a selection. */
export function usePassage(props: {
  readonly sheet: Sheet;
  readonly words: string;
  readonly picker: Picker | null;
  readonly isWriting: boolean;
  readonly onBegin: (at: Passage) => void;
}) {
  const { sheet, words, picker, isWriting, onBegin } = props;
  const [float, setFloat] = useState<Spot | null>(null);
  const isPicking = picker?.isPicking === true;
  const { onLeave, ...sentence } = useSentence(sheet, words, isPicking);
  const begin = (at: Passage | null): boolean => {
    if (!at) return false;
    document.getSelection()?.removeAllRanges();
    setFloat(null);
    onLeave();
    picker?.stop();
    onBegin(at);
    return true;
  };
  const pinSelected = (): boolean => {
    const range = sheet.current && selectedIn(sheet.current);
    const at = range && sheet.current && placesIn(sheet.current, range);
    return at ? begin(passageOf(words, at.start, at.end)) : false;
  };
  const onSelect = useEffectEvent(() => setFloat(isWriting || isPicking ? null : endOfFirst(sheet.current)));
  const onAsk = useEffectEvent(pinSelected);
  const join = picker?.join;
  useEffect(() => {
    if (!join) return undefined;
    const changed = () => onSelect();
    document.addEventListener('selectionchange', changed);
    const leave = join(() => onAsk());
    return () => {
      document.removeEventListener('selectionchange', changed);
      leave();
    };
  }, [join]);
  return {
    ...sentence,
    onLeave,
    /** Where the Comment button goes, over the words selected. Null for none. */
    float: picker ? float : null,
    pinSelected,
    pinSentence: (at: number) => begin(sentenceAt(words, at)),
  };
}

export type PassagePicked = ReturnType<typeof usePassage>;
