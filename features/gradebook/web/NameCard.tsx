import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { CategoryGrade, StudentCard } from '../../../data-api/card.ts';
import { readStudentCard } from '../../../data-api/card.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { NAME } from '../model/moves.ts';
import { CARD_WORDS, categoryWords, gainWords, gradeWords, LINE, linePlaces, moreWords } from '../model/nameCard.ts';
import css from './NameCard.module.css';
import { cellId } from './StudentRow.tsx';

const [GAP, EDGE] = [4, 8];

/** Under the name, or over it where there is no room below, and always inside the window. */
function placeAt(card: HTMLElement, name: DOMRect): void {
  const lowest = window.innerHeight - EDGE - card.offsetHeight;
  const under = name.bottom + GAP;
  const over = Math.max(EDGE, name.top - GAP - card.offsetHeight);
  card.style.left = `${name.left + EDGE}px`;
  card.style.top = `${under <= lowest ? under : Math.min(over, lowest)}px`;
}

interface Props {
  readonly classId: ClassId;
  readonly student: Student;
  readonly row: number;
  readonly onGone: () => void;
}

/** The card on a student's name: their grade and how it has moved, their categories, and their missing work. */
export function NameCard({ classId, student, row, onGone }: Props) {
  const said = useDoor(() => readStudentCard(classId, student.id));
  const card = useRef<HTMLDivElement>(null);
  const gone = useEffectEvent(onGone);
  useLayoutEffect(() => {
    const name = document.getElementById(cellId(row, NAME));
    if (card.current && name) placeAt(card.current, name.getBoundingClientRect());
  }, [row, said]);
  useEffect(() => {
    // Escape puts it away wherever the keyboard is.
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && gone();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return createPortal(
    <div ref={card} role="tooltip" className={css['card']}>
      <strong className={css['name']}>{student.name}</strong>
      <div className={css['top']} data-level={said.grade.level}>
        <div>
          <div className={css['grade']}>{gradeWords(said)}</div>
          {said.move && <Move {...said.move} />}
        </div>
        {said.line.length > 0 && <Line line={said.line} />}
      </div>
      {said.categories.length > 0 && <Categories categories={said.categories} />}
      {said.missing.length > 0 && <MissingWork {...said} />}
    </div>,
    document.body,
  );
}

function Move({ isUp, words }: NonNullable<StudentCard['move']>) {
  return (
    <div className={css['move']} data-up={isUp || undefined}>
      <svg aria-hidden="true" width="9" height="8" viewBox="0 0 9 8">
        <path d={isUp ? 'M4.5 0L9 8H0z' : 'M4.5 8L0 0h9z'} fill="currentColor" />
      </svg>
      <span>{words}</span>
    </div>
  );
}

function Line({ line }: Pick<StudentCard, 'line'>) {
  const { width, height } = LINE;
  const places = linePlaces(line);
  const end = places.at(-1);
  return (
    <svg
      className={css['line']}
      role="img"
      aria-label={CARD_WORDS.line}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
    >
      <polyline points={places.map(({ x, y }) => `${x},${y}`).join(' ')} />
      <circle cx={end?.x} cy={end?.y} r="3" />
    </svg>
  );
}

function Categories({ categories }: { readonly categories: readonly CategoryGrade[] }) {
  return (
    <>
      <div className={css['bars']} role="img" aria-label={categoryWords(categories)}>
        {categories.map(({ name, share, grade, fill }) => (
          <div key={name} className={css['bar']} style={{ flexGrow: share }} data-level={grade.level}>
            <div style={{ width: `${fill}%` }} />
          </div>
        ))}
      </div>
      {categories.map(({ name, share, grade }) => (
        <div key={name} className={css['row']} data-category="">
          <span className={css['what']}>{name}</span>
          <small>{share}%</small>
          <b data-level={grade.level}>{grade.text || '—'}</b>
        </div>
      ))}
    </>
  );
}

function MissingWork({ missing, more, withAll }: Pick<StudentCard, 'missing' | 'more' | 'withAll'>) {
  const hasGains = missing.some(({ gain }) => gain !== null);
  return (
    <>
      <div className={css['head']}>
        <span>{CARD_WORDS.missing}</span>
        {hasGains && <span>{CARD_WORDS.gains}</span>}
      </div>
      {missing.map(({ title, day, gain }, at) => (
        // Two pieces can have the same title and day.
        <div key={`${title} ${day} ${at}`} className={css['row']}>
          <span className={css['what']}>{title}</span>
          <small>{day}</small>
          {hasGains && <b className={css['gain']}>{gainWords(gain)}</b>}
        </div>
      ))}
      {more > 0 && <div className={css['more']}>{moreWords(more)}</div>}
      {withAll && (
        <div className={css['total']}>
          <span>{withAll.words}</span>
          <b data-level={withAll.grade.level}>{withAll.grade.text}</b>
        </div>
      )}
    </>
  );
}
