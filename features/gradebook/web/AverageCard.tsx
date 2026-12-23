import type { ReactNode } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { AssessmentId, ClassId } from '../../../data-api/ids.ts';
import type { Standing } from '../../../data-api/results.ts';
import { readClassFigure, readCompletion, readLevelCounts, readSpan, readStanding } from '../../../data-api/results.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import { LevelBar } from '../../../ui/LevelBar.tsx';
import { StatusCounts } from '../../../ui/StatusCounts.tsx';
import type { CardFigure } from '../model/averageCard.ts';
import { doneFigures, scoredNote, spanFigures } from '../model/averageCard.ts';
import { LABELS } from '../model/labels.ts';
import css from './AverageCard.module.css';

const [GAP, EDGE] = [6, 8];

/** Over the average, which is at the foot of the grid, or under it where there is no room; always inside the window. */
const place: Place = (cell, card) => {
  const over = cell.top - card.offsetHeight - GAP;
  return centredAt(over < EDGE ? cell.bottom + GAP : over, cell, card);
};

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
  return (
    <HoverCard look="card" className={css['card']} on={() => cell} place={place} isGoneOnScroll onGone={props.onGone}>
      <Part title={LABELS.classAverage}>
        <div className={css['top']}>
          <b className={css['figure']} data-level={figure.level}>
            {figure.text || '—'} {figure.word && <small>{figure.word}</small>}
          </b>
          <span className={css['note']}>{scoredNote(standing)}</span>
        </div>
      </Part>
      {scoring === 'complete' ? (
        <Done classId={classId} id={id} />
      ) : (
        <Spread classId={classId} id={id} isPoints={scoring === 'points'} />
      )}
      <Chips {...standing} />
      <div className={css['foot']}>
        {LABELS.viewResults}
        <span aria-hidden="true">›</span>
      </div>
    </HoverCard>
  );
}

const Part = ({ title, children }: { readonly title: string; readonly children: ReactNode }) => (
  <div className={css['part']}>
    <div className={css['head']}>{title}</div>
    {children}
  </div>
);

const Stats = ({ of }: { readonly of: readonly CardFigure[] }) => (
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
  const completion = useDoor(() => readCompletion(classId, id));
  return <Stats of={doneFigures(completion)} />;
}

function Spread({ classId, id, isPoints }: Work & { readonly isPoints: boolean }) {
  const levels = useDoor(() => readLevelCounts(classId, id));
  const span = useDoor(() => readSpan(classId, id));
  return (
    <>
      {levels.some(({ students }) => students.length) && (
        <Part title={LABELS.proficiency}>
          <LevelBar levels={levels.map(({ level, name, students }) => ({ level, name, count: students.length }))} />
        </Part>
      )}
      {span && <Stats of={spanFigures(span, isPoints)} />}
    </>
  );
}

function Chips({ missing, excused, late }: Standing) {
  if (!missing.length && !excused.length && !late.length) return null;
  return (
    <Part title={LABELS.completion}>
      <div className={css['chips']}>
        <StatusCounts missing={missing} excused={excused} late={late} />
      </div>
    </Part>
  );
}
