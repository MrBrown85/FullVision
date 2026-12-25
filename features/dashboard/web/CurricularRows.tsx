import type { MouseEvent, PointerEvent } from 'react';
import { useEffect, useState } from 'react';
import { lookForNextSteps } from '../../../data-api/covered.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Place } from '../../../ui/HoverCard.tsx';
import { centredAt, HoverCard } from '../../../ui/HoverCard.tsx';
import hidden from '../../../ui/Hidden.module.css';
import type { CompetenciesTile, CurricularRow, Tick } from '../model/competencies.ts';
import { LABELS } from '../model/labels.ts';
import css from './Competencies.module.css';
import type { Ways } from './Dashboard.tsx';
import type { OpenTick } from './LevelList.tsx';
import { LevelList } from './LevelList.tsx';
import { NotCovered, ScrollList } from './ScrollList.tsx';

interface Props {
  readonly classId: ClassId;
  readonly tile: CompetenciesTile;
  readonly ways: Ways;
}

const under: Place = (tick, card) => centredAt(tick.bottom + 8, tick, card);

interface Pointed {
  readonly tick: HTMLElement;
  readonly words: string;
}

/** Whose tick it is, and their level. */
const Tip = ({ of, onGone }: { readonly of: Pointed; readonly onGone: () => void }) => (
  <HoverCard look="tip" on={() => of.tick} place={under} isGoneOnScroll onGone={onGone}>
    {of.words}
  </HoverCard>
);

/** A row for each competency with work, with a tick for each student. */
export function CurricularRows({ classId, tile, ways }: Props) {
  const [open, setOpen] = useState<OpenTick | null>(null);
  const [pointed, setPointed] = useState<Pointed | null>(null);
  useEffect(() => {
    lookForNextSteps().catch(reportError);
  }, []);
  const press = (row: CurricularRow, tick: Tick, event: MouseEvent<HTMLButtonElement>) => {
    setPointed(null);
    setOpen({ row, tick, from: event.currentTarget });
  };
  const point = ({ currentTarget, pointerType }: PointerEvent<HTMLElement>, words: string) => {
    if (pointerType === 'mouse' && !open) setPointed({ tick: currentTarget, words });
  };
  return (
    <>
      <ScrollList>
        {tile.noCurricular && <p className={css['none']}>{tile.noCurricular}</p>}
        {tile.span === 'term' && tile.folders.length > 0 && <p className={css['soFar']}>{LABELS.yearSoFar}</p>}
        {tile.folders.map(({ name, rows }) => (
          <div key={name} className={css['folder']}>
            {name && <h3>{name}</h3>}
            {rows.map(row => (
              <Row
                key={row.id}
                row={row}
                ways={ways}
                open={open?.row.id === row.id ? open.tick : null}
                onPress={press}
                onPoint={point}
                onLeave={() => setPointed(null)}
              />
            ))}
          </div>
        ))}
        <NotCovered words={tile.notAssessed.words}>
          {tile.notAssessed.names.map((name, i) => (
            <li key={tile.notAssessedIds[i]}>
              <a href={ways.newAssessment(tile.notAssessedIds[i] ?? '')}>{name}</a>
            </li>
          ))}
        </NotCovered>
      </ScrollList>
      {open && <LevelList classId={classId} open={open} ways={ways} onClose={() => setOpen(null)} />}
      {pointed && <Tip of={pointed} onGone={() => setPointed(null)} />}
    </>
  );
}

function Row(props: {
  readonly row: CurricularRow;
  readonly ways: Ways;
  readonly open: Tick | null;
  readonly onPress: (row: CurricularRow, tick: Tick, event: MouseEvent<HTMLButtonElement>) => void;
  readonly onPoint: (event: PointerEvent<HTMLElement>, words: string) => void;
  readonly onLeave: () => void;
}) {
  const { row, ways, open, onPress, onPoint, onLeave } = props;
  return (
    <div className={css['row']}>
      <a className={css['name']} href={ways.onCompetency(row.id, [])} title={row.name}>
        {row.name}
      </a>
      <span className={css['count']} data-one={row.count === 1 || undefined}>
        {row.count}
      </span>
      <div className={css['ticks']} role="group" aria-label={`${row.name}: one mark for each student`}>
        {row.ticks.map(tick => {
          const shared = {
            className: css['tick'],
            'data-level': tick.level,
            'aria-label': tick.words,
            onPointerEnter: (event: PointerEvent<HTMLElement>) => onPoint(event, tick.words),
            onPointerLeave: onLeave,
          };
          return tick.level ? (
            <button
              key={tick.studentId}
              type="button"
              {...shared}
              aria-haspopup="dialog"
              aria-expanded={open?.studentId === tick.studentId}
              onClick={event => onPress(row, tick, event)}
            />
          ) : (
            <a key={tick.studentId} {...shared} href={ways.student(tick.studentId, 'comps')}>
              <span className={hidden['heard']}>{tick.words}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
