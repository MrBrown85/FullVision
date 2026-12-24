import type { KeyboardEvent, PointerEvent } from 'react';
import type { Scale } from '../../../data-api/percentSetup.ts';
import type { Handle, Moved } from '../model/scale.ts';
import {
  handleKey,
  levelName,
  markersOf,
  movedOf,
  percentText,
  rangeOf,
  startOf,
  stepName,
  valueOf,
} from '../model/scale.ts';
import css from './Ruler.module.css';

interface Props {
  readonly shown: Scale;
  readonly saved: Scale;
  /** Null while it is locked: the markers are labels, and a press on one points to Edit. */
  readonly editing: {
    readonly picked: Handle | null;
    readonly onPick: (handle: Handle) => void;
    readonly onMove: (handle: Handle, to: number) => void;
    readonly onBack: (moved: Moved) => void;
  } | null;
  /** A preset is pointed at: the markers glide to where it would put them. */
  readonly isPreview: boolean;
  readonly onLocked: () => void;
}

/** 0 to 100%: the markers on top are what each step counts as, and the bands below what a points score shows as. */
export function Ruler(props: Props) {
  const { shown, saved, editing } = props;
  return (
    <div className={css['scroll']} data-editing={editing !== null || undefined}>
      <div className={css['ruler']} data-glides={props.isPreview || undefined}>
        {editing &&
          movedOf(saved, shown).map(moved => (
            <Ghost key={moved.name} moved={moved} saved={saved} onBack={editing.onBack} />
          ))}
        {markersOf(shown).map(({ step, level, percent, isLow, says }) => (
          <div key={step} className={css['marker']} data-low={isLow || undefined} style={{ left: `${percent}%` }}>
            <Grip {...props} handle={{ step }} look="pill" level={level} says={says}>
              {stepName(step)}
            </Grip>
            <span className={css['stem']} />
          </div>
        ))}
        <Bands scale={shown} />
        {[2, 3, 4].map(level => (
          <div key={level} className={css['start']} style={{ left: `${startOf(shown, level)}%` }}>
            <Grip
              {...props}
              handle={{ level }}
              look="tab"
              says={`${levelName(level)} starts at ${startOf(shown, level)}%`}
            >
              {`${startOf(shown, level)}%`}
            </Grip>
          </div>
        ))}
        <Ticks />
      </div>
    </div>
  );
}

function Bands({ scale }: { readonly scale: Scale }) {
  const cuts = [0, ...[2, 3, 4].map(level => startOf(scale, level)), 100];
  return (
    <div className={css['bands']} aria-hidden="true">
      {[1, 2, 3, 4].map(level => (
        <span
          key={level}
          className={css['band']}
          data-level={level}
          style={{ width: `${Math.max(0, (cuts[level] ?? 0) - (cuts[level - 1] ?? 0))}%` }}
        >
          {levelName(level)}
        </span>
      ))}
    </div>
  );
}

const Ticks = () => (
  <div className={css['ticks']} aria-hidden="true">
    {[0, 25, 50, 75, 100].map(tick => (
      <span key={tick} style={{ left: `${tick}%` }}>
        {tick}%
      </span>
    ))}
  </div>
);

function Ghost(props: { readonly moved: Moved; readonly saved: Scale; readonly onBack: (moved: Moved) => void }) {
  const { moved, saved, onBack } = props;
  const { handle } = moved;
  const isStep = 'step' in handle;
  const isLow = isStep && markersOf(saved).find(({ step }) => step === handle.step)?.isLow;
  return (
    <div className={css[isStep ? 'marker' : 'start']} data-low={isLow || undefined} style={{ left: `${moved.from}%` }}>
      <button
        type="button"
        className={`${css[isStep ? 'pill' : 'tab']} ${css['ghost']}`}
        aria-label={moved.back}
        title={moved.back}
        onClick={() => onBack(moved)}
      >
        {isStep ? moved.name : `${percentText(moved.from)}%`}
      </button>
    </div>
  );
}

/** A marker, or the % where a band starts. Dragged, nudged with the arrows, or pressed to type. */
function Grip(
  props: Pick<Props, 'shown' | 'editing' | 'onLocked'> & {
    readonly handle: Handle;
    readonly look: 'pill' | 'tab';
    readonly level?: number;
    readonly says: string;
    readonly children: string;
  },
) {
  const { shown, editing, handle, look, says } = props;
  const named = { className: css[look], 'data-level': props.level, 'aria-label': says, title: says };
  if (!editing)
    return (
      <span role="img" {...named} onPointerDown={props.onLocked}>
        {props.children}
      </span>
    );
  const isStart = 'level' in handle;
  const onKeyDown = (event: KeyboardEvent) => {
    const by = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    if (!by || event.altKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    const [small, large] = isStart ? [1, 5] : [0.1, 1];
    editing.onMove(handle, valueOf(shown, handle) + by * (event.shiftKey ? large : small));
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.closest(`.${css['ruler']}`)?.getBoundingClientRect();
    if (!box?.width) return;
    const [low, high] = rangeOf(shown, handle);
    const at = ((event.clientX - box.left) / box.width) * 100;
    if (Math.abs(at - valueOf(shown, handle)) < 0.05) return;
    editing.onMove(handle, Math.max(low, Math.min(high, isStart ? Math.round(at) : Math.round(at * 10) / 10)));
  };
  return (
    <button
      type="button"
      {...named}
      aria-pressed={editing.picked !== null && handleKey(editing.picked) === handleKey(handle)}
      onClick={() => editing.onPick(handle)}
      onKeyDown={onKeyDown}
      onPointerDown={event => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={onPointerMove}
    >
      {props.children}
    </button>
  );
}
