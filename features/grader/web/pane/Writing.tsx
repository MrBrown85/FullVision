import type { MouseEvent } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { HandInId } from '../../../../data-api/ids.ts';
import { toPinId } from '../../../../data-api/ids.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import type { OpenedWriting } from '../../../../data-api/writing.ts';
import { openWriting } from '../../../../data-api/writing.ts';
import type { GraderTold } from '../../model/act.ts';
import { LABELS } from '../../model/labels.ts';
import type { Room } from '../../model/view.ts';
import { Said } from '../Said.tsx';
import { WordFile } from './Files.tsx';
import { PinCards } from './PinCards.tsx';
import { placeAt } from './passages.ts';
import { PickedWords } from './PickedWords.tsx';
import type { PassagePicked } from './usePassage.ts';
import { usePassage } from './usePassage.ts';
import type { Picker } from './usePicker.ts';
import type { Pins } from './usePins.ts';
import { usePins } from './usePins.ts';
import css from './Writing.module.css';
import { WritingWords } from './WritingWords.tsx';

/** The words' size at 100%, in pixels. */
const READ_AT = 16;

interface Opened {
  /** Whose it is: what comes for one hand-in is never drawn for another. */
  readonly id: HandInId;
  readonly writing: OpenedWriting | null;
}

/** Null while it is on its way. */
function useWriting({ classId, assessmentId, studentId }: Cell, id: HandInId) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let isLeft = false;
    const came = (writing: OpenedWriting | null) => {
      if (!isLeft) setOpened({ id, writing });
    };
    openWriting({ classId, assessmentId, studentId }, id).then(came, () => came(null));
    return () => {
      isLeft = true;
    };
  }, [classId, assessmentId, studentId, id, tries]);
  const again = () => {
    setOpened(null);
    setTries(tries + 1);
  };
  return { opened: opened?.id === id ? opened : null, again };
}

export interface WritingProps {
  readonly cell: Cell;
  readonly id: HandInId;
  readonly by: string;
  readonly size: Room;
  readonly zoom: number;
  /** Comments can be pinned to it. Null where they can't. */
  readonly picker: Picker | null;
  /** Where the comments go. hidden: in Side by Side. */
  readonly cards: 'beside' | 'under' | 'hidden';
  /** Whether it has any, which take room beside it. */
  readonly onCards: (hasCards: boolean) => void;
  readonly tell: (told: GraderTold | null) => void;
}

/** On a comment's words or its number: the comment lights up. Not at the end of a drag over them. */
function pressed(
  { target, clientX, clientY }: MouseEvent,
  sheet: HTMLElement | null,
  picker: Picker | null,
  passage: PassagePicked,
  pins: Pins,
): void {
  if (picker?.isPicking) {
    const at = sheet && placeAt(sheet, clientX, clientY);
    if (at !== null) passage.pinSentence(at);
    return;
  }
  const on = target instanceof Element ? target.closest<HTMLElement>('[data-pins]') : null;
  const [pin] = (on?.dataset['pins'] ?? '').split(' ');
  if (pin && document.getSelection()?.isCollapsed) pins.press(toPinId(pin));
}

/** What a student typed, on a white sheet the width of a page and at least as tall, with the comments pinned to it. Its
    words keep a size to read at, and grow with the zoom. */
export function Writing(props: WritingProps) {
  const { cell, id, by, picker, cards, onCards, tell } = props;
  const { width, height } = props.size;
  const { opened, again } = useWriting(cell, id);
  const sheet = useRef<HTMLDivElement>(null);
  const writing = opened?.writing ?? null;
  const pins = usePins(cell, id, writing);
  const passage = usePassage({
    sheet,
    words: writing?.words ?? '',
    picker,
    isWriting: pins.draft !== null,
    onBegin: pins.begin,
  });
  const hasCards = pins.shown.length > 0;
  const tellCards = useEffectEvent(onCards);
  useEffect(() => tellCards(hasCards), [hasCards]);
  const onClick = (event: MouseEvent) => pressed(event, sheet.current, picker, passage, pins);
  return (
    <div className={css['row']} data-cards={hasCards ? cards : undefined}>
      <section className={css['whole']} style={{ width }} data-sheet="writing" aria-label={by || LABELS.writing}>
        {by && <h3 className={css['by']}>{by}</h3>}
        <WordFile cell={cell} id={id} />
        {/* oxlint-disable-next-line click-events-have-key-events, no-static-element-interactions -- its cards are buttons */}
        <div
          ref={sheet}
          className={css['sheet']}
          style={{ minHeight: height, fontSize: (READ_AT * props.zoom) / 100 }}
          data-picking={picker?.isPicking || undefined}
          onClick={onClick}
          onPointerMove={passage.onMove}
          onPointerLeave={passage.onLeave}
        >
          {!opened && <Said words={LABELS.writingOpening} />}
          {opened && !writing && <Said words={LABELS.writingFailed} onAgain={again} />}
          {writing && <WritingWords blocks={writing.blocks} on={{ pins: pins.shown, lit: pins.lit }} />}
          <PickedWords passage={passage} />
        </div>
      </section>
      {hasCards && cards !== 'hidden' && (
        <PinCards cell={cell} pins={pins} sheet={sheet} isUnder={cards === 'under'} tell={tell} />
      )}
    </div>
  );
}
