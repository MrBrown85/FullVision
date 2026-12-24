import type { AssessmentId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import type { Overview } from '../model/overview.ts';
import type { YearChart, YearPoint } from '../model/overYear.ts';
import css from './OverYear.module.css';
import type { Pointed } from './useOverviewView.ts';
import { usePointing } from './usePointing.ts';

declare module 'react' {
  interface CSSProperties {
    '--at'?: string;
  }
}

/** Whether this day goes with what is pointed at: itself, or a competency its work was scored on. */
function isLit(point: YearPoint, pointed: Pointed | null, competencies: Overview['competencies']): boolean {
  if (pointed?.kind === 'day') return pointed.day === point.day;
  if (pointed?.kind !== 'competency') return true;
  const those = competencies?.groups.flatMap(({ bars }) => bars).find(({ id }) => id === pointed.id)?.pieces ?? [];
  return !those.length || point.pieces.some(({ id }) => those.includes(id));
}

/** The grade on each day work counted, to today. */
export function OverYear(props: {
  readonly chart: YearChart | null;
  readonly competencies: Overview['competencies'];
  readonly pointed: Pointed | null;
  readonly onPoint: (pointed: Pointed | null) => void;
  readonly onPiece: (id: AssessmentId) => void;
}) {
  const { chart, competencies, pointed } = props;
  return (
    <div className={css['year']} role="group" aria-label={LABELS.yourGradeOverYear}>
      <h3 className={css['head']}>{LABELS.overYear}</h3>
      {chart ? (
        <div className={css['plot']}>
          <Names lines={chart.lines} />
          <div className={css['area']}>
            <Lines chart={chart} />
            {chart.points.map((point, at) => (
              <Day
                key={point.day}
                point={point}
                isLast={at === chart.points.length - 1}
                isLit={isLit(point, pointed, competencies)}
                isPointed={pointed?.kind === 'day' && pointed.day === point.day}
                onPoint={props.onPoint}
                onPiece={props.onPiece}
              />
            ))}
          </div>
          <div className={css['months']} aria-hidden>
            {chart.months.map(({ name, across }) => (
              <span key={name} style={{ left: `${across}%` }}>
                {name}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p>{LABELS.noAssessedWork}</p>
      )}
    </div>
  );
}

const Names = ({ lines }: Pick<YearChart, 'lines'>) => (
  <div className={css['names']} aria-hidden>
    {lines.map(({ name, down }) => (
      <span key={name} style={{ top: `${down}%` }}>
        {name}
      </span>
    ))}
    {/* The room the widest takes. */}
    {lines.map(({ name }) => (
      <i key={name}>{name}</i>
    ))}
  </div>
);

function Lines({ chart: { points, lines, ahead } }: { readonly chart: YearChart }) {
  const last = points.at(-1);
  const path = points.map(({ across, down }) => `${across},${down}`).join(' ');
  return (
    <>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        {lines.map(({ name, down }) => (
          <line key={name} className={css['line']} x1="0" x2="100" y1={down} y2={down} />
        ))}
        <polygon className={css['under']} points={`${points[0]?.across ?? 0},100 ${path} ${last?.across ?? 0},100`} />
        <polyline className={css['path']} points={path} />
        {ahead && last && (
          <line className={css['ahead']} x1={last.across} x2={last.across} y1={last.down} y2={ahead.down} />
        )}
      </svg>
      {ahead && last && (
        <span
          className={css['goal']}
          role="img"
          aria-label={ahead.words}
          title={ahead.words}
          style={{ left: `${last.across}%`, top: `${ahead.down}%` }}
        />
      )}
    </>
  );
}

/** A day takes the strip of the chart nearest to it, however close the days are. */
function Day(props: {
  readonly point: YearPoint;
  readonly isLast: boolean;
  readonly isLit: boolean;
  readonly isPointed: boolean;
  readonly onPoint: (pointed: Pointed | null) => void;
  readonly onPiece: (id: AssessmentId) => void;
}) {
  const { point, isPointed } = props;
  const { day, from, to, across, down, pieces } = point;
  const first = pieces[0];
  const pointing = usePointing(isPointed, is => props.onPoint(is ? { kind: 'day', day } : null));
  const at = to > from ? ((across - from) / (to - from)) * 100 : 50;
  return (
    <button
      type="button"
      className={css['day']}
      style={{ left: `${from}%`, width: `${to - from}%`, '--at': `${at}%` }}
      data-last={props.isLast || undefined}
      data-dim={!props.isLit || undefined}
      data-side={across > 70 ? 'end' : across < 20 ? 'start' : undefined}
      aria-label={point.said}
      {...pointing.handlers}
      onClick={() => pointing.press(() => first && props.onPiece(first.id))}
    >
      <span className={css['point']} style={{ top: `${down}%` }}>
        <span className={css['dot']} data-level={point.level} />
        {isPointed && <Tip point={point} />}
      </span>
    </button>
  );
}

const Tip = ({ point: { name, text, word, pieces } }: { readonly point: YearPoint }) => (
  <span className={css['tip']} role="tooltip">
    <span>{name}</span>
    <b>
      {text} {word}
    </b>
    {pieces.map(piece => (
      <span key={piece.id} className={css['piece']}>
        <span>{piece.title}</span>
        <b>{piece.text}</b>
      </span>
    ))}
    {pieces.length > 0 && (
      <span className={css['hint']}>{pieces.length > 1 ? LABELS.showThisWork : LABELS.showItBelow}</span>
    )}
  </span>
);
