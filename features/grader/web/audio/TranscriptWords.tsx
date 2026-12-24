import type { RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { LABELS } from '../../model/labels.ts';
import type { TranscriptShown } from '../../model/transcript.ts';
import { lineAt } from '../../model/transcript.ts';
import type { Session } from './session.ts';
import css from './Transcript.module.css';
import { useTime } from './useListening.ts';

/** It stops going along for this long once the teacher scrolls it. */
const FOLLOWS_AGAIN = 3000;

/** Keeps the line being spoken in view, inside its own box: the page is never moved. */
function useFollow(lines: RefObject<HTMLElement | null>, lit: number) {
  const scrolled = useRef(0);
  useEffect(() => {
    const box = lines.current;
    const line = box?.querySelector(`[data-line="${lit}"]`);
    if (!box || !line || Date.now() - scrolled.current < FOLLOWS_AGAIN) return;
    const [whole, own] = [box.getBoundingClientRect(), line.getBoundingClientRect()];
    if (own.top >= whole.top && own.bottom <= whole.bottom) return;
    box.scrollBy(0, own.top - whole.top - (whole.height - own.height) / 3);
  }, [lines, lit]);
  return () => {
    scrolled.current = Date.now();
  };
}

/** The line words are selected in. */
function selectedLine(box: HTMLElement | null): number | null {
  const chosen = document.getSelection();
  if (!box || !chosen || chosen.isCollapsed || !box.contains(chosen.anchorNode)) return null;
  const line = chosen.anchorNode?.parentElement?.closest<HTMLElement>('[data-line]');
  return line ? Number(line.dataset['line']) : null;
}

/** The line pressed, or the one words are selected in. */
function usePicked(lines: RefObject<HTMLElement | null>) {
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    const select = () => {
      const line = selectedLine(lines.current);
      if (line !== null) setPicked(line);
    };
    document.addEventListener('selectionchange', select);
    return () => document.removeEventListener('selectionchange', select);
  }, [lines]);
  return [picked, setPicked] as const;
}

/** The lines, by part and speaker, the one being spoken lit. A press plays from there. */
export function TranscriptWords(props: {
  readonly session: Session;
  readonly shown: TranscriptShown;
  readonly onComment: (at: number) => void;
}) {
  const { session, shown, onComment } = props;
  const lines = useRef<HTMLDivElement>(null);
  const lit = useTime(session, at => lineAt(shown.starts, at));
  const onScrolled = useFollow(lines, lit);
  const [picked, setPicked] = usePicked(lines);
  const at = picked === null ? undefined : shown.starts[picked];
  const press = (line: Line) => {
    setPicked(line.place);
    // The end of a drag over words plays nothing.
    if (selectedLine(lines.current) === null) session.go(line.at, true);
  };
  const comment = (from: number) => {
    session.go(from, false);
    onComment(from);
  };
  if (!shown.parts.length) return <p>{LABELS.noWords}</p>;
  return (
    <>
      <div ref={lines} className={css['lines']} onWheel={onScrolled} onTouchMove={onScrolled}>
        {shown.parts.map(part => (
          <div key={part.id}>
            <h4 style={{ background: part.soft, color: part.colour }}>{part.name}</h4>
            {part.lines.map(line => (
              <Row
                key={line.place}
                {...{ session, line }}
                isLit={line.place === lit}
                isPicked={line.place === picked}
                onPress={() => press(line)}
              />
            ))}
          </div>
        ))}
      </div>
      {!session.isFirst && <CommentOn at={at} onPress={comment} />}
    </>
  );
}

/** Off until a line is pressed, or words are selected in one. */
const CommentOn = (props: { readonly at: number | undefined; readonly onPress: (at: number) => void }) => {
  const { at, onPress } = props;
  return (
    <button
      type="button"
      className={css['comment']}
      disabled={at === undefined}
      onClick={() => at !== undefined && onPress(at)}
    >
      {LABELS.commentOnWords}
    </button>
  );
};

type Line = TranscriptShown['parts'][number]['lines'][number];

/** A line, and the comments that fall in it. */
const Row = (props: {
  readonly session: Session;
  readonly line: Line;
  readonly isLit: boolean;
  readonly isPicked: boolean;
  readonly onPress: () => void;
}) => {
  const { session, line, onPress } = props;
  return (
    <div className={css['row']} data-lit={props.isLit || undefined}>
      <div
        role="button"
        tabIndex={0}
        className={css['line']}
        data-line={line.place}
        data-picked={props.isPicked || undefined}
        onClick={onPress}
        onKeyDown={({ key }) => key === 'Enter' && onPress()}
      >
        <span className={css['time']}>{line.time}</span>
        <span>{line.text}</span>
      </div>
      {line.moments.map(moment => (
        <button
          key={moment.id}
          type="button"
          aria-label={`${LABELS.comment} at ${moment.time}`}
          onClick={() => session.go(moment.at, true)}
        >
          {moment.time}
        </button>
      ))}
    </div>
  );
};
