import type { ReactNode } from 'react';
import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { Span, Standing } from '../../../data-api/results.ts';
import { readClassFigure, readCompletion, readLevelCounts, readSpan, readStanding } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LevelBar } from '../../../ui/LevelBar.tsx';
import { Excused, Late, Missing } from '../../../ui/StatusMark.tsx';
import css from './AverageCard.module.css';

const [GAP, EDGE] = [6, 8];

/** Over the average, which is at the foot of the grid, or under it where there is no room; always inside the window. */
function placeAt(card: HTMLElement, cell: DOMRect): void {
  const { offsetWidth: width, offsetHeight: height } = card;
  const inside = (at: number, size: number, room: number) => Math.max(EDGE, Math.min(at, room - size - EDGE));
  const over = cell.top - height - GAP;
  const top = over < EDGE ? cell.bottom + GAP : over;
  card.style.left = `${inside(cell.left + cell.width / 2 - width / 2, width, window.innerWidth)}px`;
  card.style.top = `${inside(top, height, window.innerHeight)}px`;
}

/** Puts the card by its cell. Escape, or scrolling away from it, puts it away. */
function useCardAt(cell: HTMLElement, onGone: () => void) {
  const card = useRef<HTMLDivElement>(null);
  const gone = useEffectEvent(onGone);
  useLayoutEffect(() => {
    if (card.current) placeAt(card.current, cell.getBoundingClientRect());
  });
  useEffect(() => {
    const onKey = ({ key }: KeyboardEvent) => key === 'Escape' && gone();
    // It goes along with an average the keyboard has just brought into view.
    const onScroll = () => {
      if (cell.matches(':focus-visible') && card.current) placeAt(card.current, cell.getBoundingClientRect());
      else gone();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [cell]);
  return card;
}

/** The card on a Class Average: how the class did, at a glance. Class Results has the rest. */
export function AverageCard(props: {
  readonly classId: ClassId;
  readonly assessment: Assessment;
  readonly cell: HTMLElement;
  readonly onGone: () => void;
}) {
  const { classId, assessment, cell } = props;
  const { id, scoring } = assessment;
  const figure = useDoor(() => readClassFigure(classId, id));
  const standing = useDoor(() => readStanding(classId, id));
  const card = useCardAt(cell, props.onGone);
  return createPortal(
    <div ref={card} role="tooltip" className={css['card']}>
      <Part title="Class Average">
        <div className={css['top']}>
          <b className={css['figure']} data-level={figure.level}>
            {figure.text || '—'} {figure.word && <small>{figure.word}</small>}
          </b>
          <span className={css['note']}>
            {standing.scored} of {standing.total} scored
          </span>
        </div>
      </Part>
      {scoring === 'complete' ? (
        <Done classId={classId} id={id} />
      ) : (
        <Spread classId={classId} id={id} isPoints={scoring === 'points'} />
      )}
      <Chips {...standing} />
      <div className={css['foot']}>
        View Class Results<span aria-hidden="true">›</span>
      </div>
    </div>,
    document.body,
  );
}

const Part = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <div className={css['part']}>
    <div className={css['head']}>{title}</div>
    {children}
  </div>
);

const Stats = ({ of }: { readonly of: readonly { readonly name: string; readonly value: string | number }[] }) => (
  <div className={css['stats']}>
    {of.map(({ name, value }) => (
      <div key={name}>
        <span>{name}</span>
        <b>{value}</b>
      </div>
    ))}
  </div>
);

interface Work {
  readonly classId: ClassId;
  readonly id: AssessmentId;
}

function Done({ classId, id }: Work) {
  const { complete, incomplete, unmarked } = useDoor(() => readCompletion(classId, id));
  return (
    <Stats
      of={[
        { name: 'Complete', value: complete.length },
        { name: 'Incomplete', value: incomplete.length },
        { name: 'Unmarked', value: unmarked.length },
      ]}
    />
  );
}

function Spread({ classId, id, isPoints }: Work & { readonly isPoints: boolean }) {
  const levels = useDoor(() => readLevelCounts(classId, id));
  const span = useDoor(() => readSpan(classId, id));
  return (
    <>
      {levels.some(({ students }) => students.length) && (
        <Part title="Proficiency">
          <LevelBar levels={levels.map(({ level, name, students }) => ({ level, name, count: students.length }))} />
        </Part>
      )}
      {span && <Stats of={figuresOf(span, isPoints)} />}
    </>
  );
}

const figuresOf = ({ median, lowest, highest, range }: Span, isPoints: boolean) => [
  { name: 'Median', value: median },
  ...(isPoints
    ? [
        { name: 'Lowest', value: lowest },
        { name: 'Highest', value: highest },
      ]
    : [{ name: 'Range', value: range }]),
];

function Chips({ missing, excused, late }: Standing) {
  if (!missing.length && !excused.length && !late.length) return null;
  return (
    <Part title="Completion">
      <div className={css['chips']}>
        {missing.length > 0 && (
          <span>
            <Missing />
            {missing.length} missing
          </span>
        )}
        {excused.length > 0 && (
          <span>
            <Excused />
            {excused.length} excused
          </span>
        )}
        {late.length > 0 && (
          <span>
            <Late />
            {late.length} late
          </span>
        )}
      </div>
    </Part>
  );
}
