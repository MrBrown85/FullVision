import { useState } from 'react';
import type { Benchmark, ReadingCount, ReadingMove, ReadingWindow } from '../../../data-api/benchmark.ts';
import { readBenchmark } from '../../../data-api/benchmark.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LevelBar } from '../../../ui/LevelBar.tsx';
import { readingFigures } from '../model/figures.ts';
import { LABELS } from '../model/labels.ts';
import { furthestBehind } from '../model/lists.ts';
import type { Pick } from '../model/picks.ts';
import { picked, readingPicks, windowKey } from '../model/picks.ts';
import { readersWords } from '../model/words.ts';
import { Band, Figures } from './Band.tsx';
import css from './BenchmarkResults.module.css';
import { PickedList, Seen } from './Lists.tsx';
import { useResults } from './resultsContext.ts';
import { Column, Columns, Section } from './Section.tsx';
import { ObserveButton, StudentList } from './StudentList.tsx';

/** A reading benchmark (DIBELS): each window's levels, and who has moved between them. */
export function BenchmarkResults() {
  const { classId, assessmentId } = useResults();
  const benchmark = useDoor(() => readBenchmark(classId, assessmentId));
  const { latest, moves, windows } = benchmark;
  const [key, setKey] = useState<string | null>(null);
  const pick = picked(readingPicks(windows), key);
  return (
    <>
      <Whole {...benchmark} />
      {latest && (
        <>
          <Section title={LABELS.byWindow}>
            {windows.map(window => (
              <Window
                key={window.name}
                window={window}
                picked={pick?.key ?? null}
                onPick={next => setKey(next === pick?.key ? null : next)}
              />
            ))}
            {moves && <Moves {...moves} />}
          </Section>
          <Columns count={2}>
            <Column>
              {pick ? (
                <PickedReaders key={pick.key} pick={pick} windows={windows} onClear={() => setKey(null)} />
              ) : (
                <Intensive latest={latest} />
              )}
            </Column>
            <Column>
              {moves && <MovedDown down={moves.down} />}
              <Seen />
            </Column>
          </Columns>
        </>
      )}
    </>
  );
}

const Whole = (benchmark: Benchmark) => (
  <Band>
    <Figures of={readingFigures(benchmark)} />
    {benchmark.latest && (
      <LevelBar
        levels={benchmark.latest.levels.map(({ level, name, readers }) => ({ level, name, count: readers.length }))}
      />
    )}
  </Band>
);

function Window(props: {
  readonly window: ReadingWindow;
  readonly picked: string | null;
  readonly onPick: (key: string) => void;
}) {
  const { name, tested, levels } = props.window;
  return (
    <div className={css['window']}>
      <span>{name}</span>
      {tested ? (
        <div className={css['parts']}>
          {levels.map(({ level, name: word, readers }) => {
            const key = windowKey(name, level);
            return (
              readers.length > 0 && (
                <button
                  key={level}
                  type="button"
                  className={css['part']}
                  data-level={level}
                  style={{ flexGrow: readers.length }}
                  aria-pressed={props.picked === key}
                  aria-label={readersWords(readers.length, word, name)}
                  onClick={() => props.onPick(key)}
                >
                  {readers.length}
                </button>
              )
            );
          })}
        </div>
      ) : (
        <div className={css['untested']}>{LABELS.notTested}</div>
      )}
    </div>
  );
}

const Moves = ({ up, same, down }: NonNullable<Benchmark['moves']>) => (
  <div className={css['moves']}>
    <span>
      <b data-level="3">↑ {up}</b>
      {LABELS.movedUp}
    </span>
    <span>
      <b>{same}</b>
      {LABELS.same}
    </span>
    <span>
      <b data-level="1">↓ {down.length}</b>
      {LABELS.movedDown}
    </span>
  </div>
);

function PickedReaders(props: {
  readonly pick: Pick;
  readonly windows: readonly ReadingWindow[];
  readonly onClear: () => void;
}) {
  const { pick, windows, onClear } = props;
  const part = windows
    .flatMap(({ name, levels }) => levels.map(level => ({ ...level, key: windowKey(name, level.level) })))
    .find(({ key }) => key === pick.key);
  return part && <PickedList pick={pick} onClear={onClear} beside={id => <Words {...part} of={id} />} />;
}

function Words(props: ReadingCount & { readonly of: StudentId }) {
  const reader = props.readers.find(({ studentId }) => studentId === props.of);
  return (
    <b className={css['words']} data-level={props.level}>
      {reader?.words}
    </b>
  );
}

/** The ones furthest behind, the fewest words first. */
function Intensive({ latest }: { readonly latest: ReadingWindow }) {
  const lowest = furthestBehind(latest);
  if (!lowest) return null;
  const ids = lowest.readers.map(({ studentId }) => studentId);
  return (
    <Section title={lowest.name} count={ids.length}>
      <StudentList ids={ids} beside={id => <Words {...lowest} of={id} />} />
      <ObserveButton ids={ids} />
    </Section>
  );
}

function MovedDown({ down }: { readonly down: readonly ReadingMove[] }) {
  if (!down.length) return null;
  const ids = down.map(({ studentId }) => studentId);
  const beside = (id: StudentId) => {
    const move = down.find(({ studentId }) => studentId === id);
    return (
      move && (
        <span className={css['move']}>
          <span data-level={move.from.level}>{move.from.name}</span>→
          <span data-level={move.to.level}>{move.to.name}</span>
        </span>
      )
    );
  };
  return (
    <Section title={LABELS.movedDown} count={ids.length}>
      <StudentList ids={ids} beside={beside} />
      <ObserveButton ids={ids} />
    </Section>
  );
}
