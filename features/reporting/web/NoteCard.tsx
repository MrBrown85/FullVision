import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { ClassObservation } from '../../../data-api/classObservations.ts';
import { coverOf } from '../../../data-api/classObservations.ts';
import { PrivateWords } from '../../../ui/PrivateWords.tsx';
import { LABELS } from '../model/labels.ts';
import { typeName } from '../model/panels.ts';
import css from './NoteCard.module.css';

const NOBODY: ReadonlySet<string> = new Set();

/** One observation, to read. A private one's words wait for Show. `lines`: how many before the rest is cut. */
export function NoteCard(props: {
  readonly note: ClassObservation;
  readonly name: string;
  readonly lines: 2 | 4;
  /** Starts in full. */
  readonly isWhole?: boolean;
  /** Opens it in full elsewhere. Without it, Show More does here. */
  readonly onOpen?: (opener: HTMLElement) => void;
}) {
  const { note, name, onOpen } = props;
  const [isShown, setIsShown] = useState(false);
  const [isWhole, setIsWhole] = useState(props.isWhole ?? false);
  const words = useRef<HTMLParagraphElement>(null);
  const { key, isCovered, text } = coverOf(note, isShown ? new Set([keyOf(note)]) : NOBODY);
  const isPrivate = isShown || isCovered;
  const isCut = useIsCut(words, isWhole);
  const day = new Date(`${note.day}T12:00:00Z`).toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return (
    <article className={css['card']} tabIndex={-1} data-note={key} aria-label={`${typeName(note.type)} ${day}`.trim()}>
      <Head note={note} day={day} onOpen={onOpen} />
      <p ref={words} className={css['words']} data-lines={isWhole ? undefined : props.lines}>
        {isPrivate ? (
          <PrivateWords name={name} text={text} isCovered={isCovered} onToggle={() => setIsShown(!isShown)} />
        ) : (
          text
        )}
      </p>
      {!onOpen && (isCut || isWhole) && (
        <button type="button" className={css['more']} aria-expanded={isWhole} onClick={() => setIsWhole(!isWhole)}>
          {isWhole ? LABELS.showLess : LABELS.showMore}
        </button>
      )}
    </article>
  );
}

/** Its type and day, and what it is about. */
function Head(props: {
  readonly note: ClassObservation;
  readonly day: string;
  readonly onOpen: ((opener: HTMLElement) => void) | undefined;
}) {
  const { note, day, onOpen } = props;
  return (
    <header className={css['head']}>
      {note.type && (
        <span className={css['type']} data-type={note.type}>
          {typeName(note.type)}
        </span>
      )}
      <time dateTime={note.day}>{day}</time>
      {note.work && <span className={css['about']}>{note.work}</span>}
      {note.tags.map(tag => (
        <span key={tag.id} className={css['about']}>
          {tag.name}
        </span>
      ))}
      {onOpen && (
        <button
          type="button"
          className={css['more']}
          title={LABELS.openNoteTip}
          onClick={event => onOpen(event.currentTarget)}
        >
          {LABELS.open}
        </button>
      )}
    </header>
  );
}

const keyOf = (note: ClassObservation): string => coverOf(note, NOBODY).key;

/** Whether some of the words are cut, at the width there is. */
function useIsCut(words: RefObject<HTMLElement | null>, isWhole: boolean): boolean {
  const [isCut, setIsCut] = useState(false);
  useEffect(() => {
    const shown = words.current;
    if (!shown || isWhole) return undefined;
    const watching = new ResizeObserver(() => setIsCut(shown.scrollHeight > shown.clientHeight + 1));
    watching.observe(shown);
    return () => watching.disconnect();
  }, [words, isWhole]);
  return isCut;
}
