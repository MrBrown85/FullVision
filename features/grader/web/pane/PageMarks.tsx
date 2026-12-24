import type { CSSProperties } from 'react';
import type { PageId } from '../../../../data-api/ids.ts';
import type { PageMark } from '../../../../data-api/pageMarks.ts';
import { INKS } from '../../../../data-api/pageMarks.ts';
import { LABELS } from '../../model/labels.ts';
import type { NumberedNote } from '../../model/markUp.ts';
import { isLeftward, notesIn, PIN, SIGN } from '../../model/markUp.ts';
import css from './PageMarks.module.css';
import { NewNoteBox } from './NewNoteBox.tsx';
import type { Marking } from './useMarking.ts';

/** The drawing is this wide, and as tall as the page's shape makes it. */
const WIDE = 1000;

interface Props {
  readonly page: PageId;
  readonly marking: Marking;
  /** The page's height over its width. */
  readonly tall: number;
  /** In degrees. */
  readonly turn: number;
}

/** The marks over a page, each note's words beside its pin, and the note being written. */
export function PageMarks({ page, marking, tall, turn }: Props) {
  const marks = marking.marksOf(page);
  const { note, tools } = marking;
  const own = note?.page === page ? note : null;
  if (!marks.length && !own) return null;
  return (
    <div className={css['marks']} style={{ '--unturn': `${-turn}deg`, '--note': INKS.red }}>
      <svg
        viewBox={`0 0 ${WIDE} ${WIDE * tall}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        className={css['drawn']}
      >
        {marks.map(mark => (
          <Mark key={mark.id} mark={mark} high={WIDE * tall} />
        ))}
        {own && <circle cx={own.at.x * WIDE} cy={own.at.y * WIDE * tall} r={PIN * WIDE} fill={INKS.red} />}
      </svg>
      {notesIn(marks).map(each => (
        <Note
          key={each.id}
          note={each}
          isLeft={isLeftward(each.at, turn)}
          onRemove={tools.isDown ? () => marking.remove(page, each.id) : null}
        />
      ))}
      {own && (
        <NewNoteBox
          key={`${own.at.x} ${own.at.y}`}
          style={placeOf(own)}
          marking={marking}
          isLeft={isLeftward(own.at, turn)}
        />
      )}
    </div>
  );
}

/** As shared/markup-draw.ts draws them, for the student and in print. */
function Mark({ mark, high }: { readonly mark: PageMark; readonly high: number }) {
  if (mark.type === 'note') return null;
  const drawn = { fill: 'none', stroke: INKS[mark.color], strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  if ('points' in mark) {
    const places = mark.points.map(({ x, y }) => `${x * WIDE},${y * high}`);
    // A press with no drag is a dot.
    const points = [...places, ...(places.length === 1 ? places : [])].join(' ');
    const opacity = mark.type === 'highlight' ? 0.35 : undefined;
    return (
      <polyline
        points={points}
        strokeWidth={mark.width * WIDE}
        strokeOpacity={opacity}
        {...drawn}
        data-mark={mark.type}
      />
    );
  }
  const [x, y, size] = [mark.at.x * WIDE, mark.at.y * high, SIGN * WIDE];
  const to = (across: number, down: number) => `${x + size * across} ${y + size * down}`;
  const path =
    mark.type === 'tick'
      ? `M${to(-1, 0)} L${to(-0.3, 0.7)} L${to(1, -0.8)}`
      : `M${to(-0.8, -0.8)} L${to(0.8, 0.8)} M${to(0.8, -0.8)} L${to(-0.8, 0.8)}`;
  return <path d={path} strokeWidth={size * 0.28} {...drawn} data-mark={mark.type} />;
}

const placeOf = ({ at }: Pick<NumberedNote, 'at'>): CSSProperties => ({
  left: `${at.x * 100}%`,
  top: `${at.y * 100}%`,
});

/** Its number on the pin, and its words toward the page's middle. */
const Note = (props: {
  readonly note: NumberedNote;
  readonly isLeft: boolean;
  readonly onRemove: (() => void) | null;
}) => {
  const { note, isLeft, onRemove } = props;
  return (
    <div className={css['note']} style={placeOf(note)} data-left={isLeft || undefined}>
      <span className={css['pin']}>{note.number}</span>
      <div className={css['words']} data-own-press>
        <p title={note.text}>{note.text}</p>
        {onRemove && (
          <button type="button" aria-label={note.removes} title={LABELS.removeNote} onClick={onRemove}>
            ×
          </button>
        )}
      </div>
    </div>
  );
};
