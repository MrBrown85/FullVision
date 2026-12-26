import type { MouseEvent } from 'react';
import css from './Segments.module.css';
import { useSlide } from './useSlide.ts';

interface Segment<Id extends string> {
  readonly id: Id;
  readonly name: string;
  readonly tip?: string;
  /** `digits` holds that many digits' room, so a falling count moves nothing. `hidesNone`: at 0 it is hidden, and keeps
      its room. */
  readonly badge?: {
    readonly count: number;
    readonly look: 'blue' | 'amber';
    readonly digits?: 2;
    readonly hidesNone?: true;
  };
}

/** `press`: for a toggle that must tell the second press of a double click (isRepeatPress.ts). */
type Choose<Id> = (id: Id, press: MouseEvent) => void;

/** A switch between a few views, with the chosen one raised. Its pill slides to a new choice. */
export function Segments<Id extends string>(props: {
  readonly label: string;
  /** tabs: one is always on. toggles: a second press can let it go. */
  readonly kind: 'tabs' | 'toggles';
  readonly segments: readonly Segment<Id>[];
  readonly chosen: Id;
  readonly onChoose: Choose<Id>;
  /** Goes onto a second line where there is no room for all of it. */
  readonly wraps?: boolean;
  /** Shows the choice, and takes no other. */
  readonly isOff?: boolean;
  /** For a line of a table. */
  readonly isSmall?: boolean;
  /** The one the pointer or the keyboard rests on; null when it leaves. */
  readonly onRest?: (id: Id | null) => void;
}) {
  const { kind, chosen, onRest } = props;
  const { pill, hold } = useSlide(chosen, [props.label, ...props.segments.map(each => each.id)].join('|'));
  const press = (id: Id, event: MouseEvent) => (hold(), props.onChoose(id, event)); // what it opens may draw this row again
  return (
    <div
      className={css['track']}
      data-wraps={props.wraps || undefined}
      role={kind === 'tabs' ? 'tablist' : 'group'}
      aria-label={props.label}
      data-small={props.isSmall}
    >
      {props.segments.map(({ id, name, tip, badge }) => {
        const isOn = id === chosen;
        return (
          <button
            key={id}
            type="button"
            disabled={props.isOff}
            {...(kind === 'tabs' ? { role: 'tab', 'aria-selected': isOn } : { 'aria-pressed': isOn })}
            className={css['segment']}
            title={tip}
            data-on={isOn || undefined}
            onClick={event => press(id, event)}
            {...restsOn(id, onRest)}
          >
            {isOn && <span ref={pill} className={css['pill']} />}
            <Name of={name} />
            {badge && <Badge {...badge} />}
          </button>
        );
      })}
    </div>
  );
}

const Name = ({ of }: { readonly of: string }) => (
  <span className={css['name']} data-name={of}>
    <span>{of}</span>
  </span>
);

/** What hears the pointer or the keyboard rest on one. */
const restsOn = <Id extends string>(id: Id, onRest?: (id: Id | null) => void) => ({
  onPointerEnter: () => onRest?.(id),
  onPointerLeave: () => onRest?.(null),
  onFocus: ({ currentTarget }: { readonly currentTarget: Element }) =>
    currentTarget.matches(':focus-visible') && onRest?.(id),
  onBlur: () => onRest?.(null),
});

function Badge({ count, look, digits, hidesNone }: NonNullable<Segment<string>['badge']>) {
  const isHidden = hidesNone && count === 0;
  return (
    <span className={css['badge']} data-look={look} data-digits={digits} data-hidden={isHidden || undefined}>
      {count}
    </span>
  );
}
