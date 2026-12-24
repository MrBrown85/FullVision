import type { CompetencyId } from '../../../data-api/ids.ts';
import { counted } from '../model/counted.ts';
import { LABELS } from '../model/labels.ts';
import type { CompetencyBar, YourCompetencies as Yours } from '../model/overview.ts';
import type { YearChart } from '../model/overYear.ts';
import type { Pointed } from './useOverviewView.ts';
import { usePointing } from './usePointing.ts';
import css from './YourCompetencies.module.css';

interface Props {
  readonly competencies: Yours;
  readonly chart: YearChart | null;
  /** The one All Your Work is narrowed to. */
  readonly picked: CompetencyId | null;
  readonly pointed: Pointed | null;
  readonly onPoint: (pointed: Pointed | null) => void;
  readonly onPick: (id: CompetencyId) => void;
  readonly onAll: () => void;
}

/** How the levels split, then the strongest competencies and the ones to focus on next. */
export function YourCompetencies(props: Props) {
  const { competencies, pointed, onPoint } = props;
  const { total, scored, groups } = competencies;
  return (
    <section className={css['card']} aria-label={LABELS.yourCompetencies}>
      <header className={css['head']}>
        <h3>{LABELS.yourCompetencies}</h3>
        {scored ? (
          <button type="button" className={css['all']} onClick={props.onAll}>
            See All {total}
          </button>
        ) : (
          <span>None of {total} assessed yet</span>
        )}
      </header>
      {scored > 0 && <Split split={competencies.split} pointed={pointed} onPoint={onPoint} />}
      <div className={css['groups']}>
        {groups.map(({ name, bars }) => (
          <div key={name} className={css['group']} data-wide={groups.length === 1 || undefined}>
            <h4>{name}</h4>
            {bars.map(bar => (
              <Bar key={bar.id} bar={bar} {...props} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function Split({ split, pointed, onPoint }: Pick<Props, 'pointed' | 'onPoint'> & { readonly split: Yours['split'] }) {
  if (!split.length) return null;
  const point = (level: number) => ({
    onPointerEnter: () => onPoint({ kind: 'level', level }),
    onPointerLeave: () => onPoint(null),
  });
  const isDim = (level: number) => (pointed?.kind === 'level' && pointed.level !== level) || undefined;
  return (
    <>
      <div
        className={css['split']}
        role="img"
        aria-label={split.map(({ count, name }) => `${count} ${name}`).join(', ')}
      >
        {split.map(({ level, name, count }) => (
          <span
            key={level}
            style={{ flexGrow: count }}
            data-level={level}
            data-dim={isDim(level)}
            title={`${count} ${name}`}
            {...point(level)}
          >
            {count}
          </span>
        ))}
      </div>
      <div className={css['key']} aria-hidden>
        {split.map(({ level, name }) => (
          <span key={level} {...point(level)}>
            <i data-level={level} />
            {name}
          </span>
        ))}
      </div>
    </>
  );
}

/** Whether a competency goes with what is pointed at. Where nothing on this card does, nothing dims. */
function isLit(bar: CompetencyBar, { pointed, chart, competencies }: Props): boolean {
  if (!pointed) return true;
  if (pointed.kind === 'competency') return pointed.id === bar.id;
  if (pointed.kind === 'level') return pointed.level === bar.level;
  const day = chart?.points.find(point => point.day === pointed.day);
  const bars = competencies.groups.flatMap(group => group.bars);
  const those = bars.filter(({ id }) => day?.competencyIds.includes(id));
  return !those.length || those.includes(bar);
}

const ARROWS: Readonly<Record<CompetencyBar['way'], string>> = { up: '↑', down: '↓', steady: '', unknown: '' };

/** One competency by name. A press narrows All Your Work to its work, and again shows all of it. */
function Bar({ bar, ...props }: Props & { readonly bar: CompetencyBar }) {
  const { id, way, moved, pieces } = bar;
  const isPicked = props.picked === id;
  const isPointed = props.pointed?.kind === 'competency' && props.pointed.id === id;
  const pointing = usePointing(isPointed, is => props.onPoint(is ? { kind: 'competency', id } : null));
  return (
    <button
      type="button"
      className={css['bar']}
      data-level={bar.level}
      data-dim={!isLit(bar, { ...props }) || undefined}
      aria-pressed={isPicked}
      aria-label={bar.said}
      disabled={!pieces.length}
      {...pointing.handlers}
      onClick={() => pointing.press(() => props.onPick(id))}
    >
      <span className={css['name']}>{bar.name}</span>
      <span className={css['level']}>
        <b>{bar.text}</b> {bar.word} {ARROWS[way]}
      </span>
      {isPointed && (
        <span className={css['tip']} role="tooltip">
          {moved && <span>{moved}</span>}
          <span className={css['hint']}>
            {isPicked ? LABELS.showAllWork : `Show its ${counted(pieces.length, 'piece')}`}
          </span>
        </span>
      )}
    </button>
  );
}
