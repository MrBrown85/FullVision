import type { ScoreSpread } from '../../../data-api/scoreSpread.ts';
import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LevelDot } from '../../../ui/LevelBar.tsx';
import { bandKey } from '../model/picks.ts';
import { LABELS } from '../model/labels.ts';
import type { Chart } from '../model/spread.ts';
import { across, bars, CHARTS, medianWords, stacked } from '../model/spread.ts';
import { scoredWords } from '../model/words.ts';
import { Donut } from './Donut.tsx';
import { useResults } from './resultsContext.ts';
import { Section } from './Section.tsx';
import css from './Spread.module.css';

export interface SpreadProps {
  readonly spread: ScoreSpread;
  readonly picked: string | null;
  readonly onPick: (key: string) => void;
}

const DRAWN = { bars: Bars, donut: Donut, dots: Dots } as const;

/** Score Spread: the class's scores from none of the points to all of them, drawn the way the teacher likes. */
export function Spread(props: SpreadProps & { readonly chart: Chart; readonly onChart: (chart: Chart) => void }) {
  const { spread, chart } = props;
  const Drawn = DRAWN[chart];
  const shown = CHARTS.find(({ id }) => id === chart)?.shown ?? '';
  return (
    <Section
      title={LABELS.scoreSpread}
      by={
        <ChoiceMenu
          label={`${LABELS.scoreSpread} ${shown}`}
          choices={CHARTS}
          chosen={chart}
          onChoose={props.onChart}
          placement="bottom start"
          isLarge
        >
          {shown}
          <Icon name="chevron" />
        </ChoiceMenu>
      }
      aside={
        <div className={css['key']}>
          {spread.levels.map(({ level, name }) => (
            <span key={level}>
              <LevelDot level={level} />
              {name}
            </span>
          ))}
        </div>
      }
    >
      <Drawn {...props} />
    </Section>
  );
}

const MedianName = ({ spread }: Pick<SpreadProps, 'spread'>) => (
  <div className={css['medianName']} style={{ left: across(spread, spread.median.at) }}>
    {medianWords(spread)}
  </div>
);

const MedianLine = ({ spread }: Pick<SpreadProps, 'spread'>) => (
  <span className={css['median']} style={{ left: across(spread, spread.median.at) }} aria-hidden="true" />
);

function Bars({ spread, picked, onPick }: SpreadProps) {
  const drawn = bars(spread);
  return (
    <div className={css['chart']}>
      <MedianName spread={spread} />
      <div className={css['bars']}>
        {drawn.map(({ points, count, stack }) =>
          count ? (
            <button
              key={points}
              type="button"
              className={css['bar']}
              aria-pressed={picked === bandKey(points)}
              aria-label={scoredWords(count, points)}
              onClick={() => onPick(bandKey(points))}
            >
              <b>{count}</b>
              <span className={css['stack']}>
                {stack.map(({ level, height }) => (
                  <i key={level} data-level={level} style={{ height }} />
                ))}
              </span>
            </button>
          ) : (
            <span key={points} className={css['bar']} />
          ),
        )}
        <MedianLine spread={spread} />
      </div>
      <div className={css['bands']}>
        {drawn.map(({ points }) => (
          <span key={points}>{points}</span>
        ))}
      </div>
    </div>
  );
}

function Dots({ spread }: SpreadProps) {
  const { students, studentPage } = useResults();
  return (
    <div className={css['chart']}>
      <MedianName spread={spread} />
      <div className={css['dots']}>
        <MedianLine spread={spread} />
        {stacked(spread.dots).map(({ studentId, level, at, words, bottom }) => {
          const says = `${students.get(studentId)?.name ?? ''}, ${words}`;
          return (
            <a
              key={studentId}
              className={css['dot']}
              href={studentPage(studentId)}
              data-level={level}
              style={{ left: across(spread, at), bottom }}
              title={says}
              aria-label={says}
            />
          );
        })}
      </div>
      <div className={css['ticks']}>
        {spread.ticks.map(({ at, words }) => (
          <span key={at} style={{ left: across(spread, at) }}>
            {words}
          </span>
        ))}
      </div>
    </div>
  );
}
