import { useLayoutEffect, useRef } from 'react';
import css from './Segments.module.css';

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

/** A switch between a few views, with the chosen one raised. Its pill slides to a new choice. */
export function Segments<Id extends string>(props: {
  readonly label: string;
  /** tabs: one is always on. toggles: a second press can let it go. */
  readonly kind: 'tabs' | 'toggles';
  readonly segments: readonly Segment<Id>[];
  readonly chosen: Id;
  readonly onChoose: (id: Id) => void;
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
  const pill = useSlide(chosen);
  const role = kind === 'tabs' ? 'tablist' : 'group';
  return (
    <div
      className={css['track']}
      data-wraps={props.wraps || undefined}
      role={role}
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
            onClick={() => props.onChoose(id)}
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

const still = matchMedia('(prefers-reduced-motion: reduce)');

/** Slides the pill from where it was to where it is, when the choice changes. */
function useSlide(chosen: string) {
  const pill = useRef<HTMLSpanElement>(null);
  const last = useRef<{
    readonly chosen: string;
    readonly left: number;
    readonly top: number;
    readonly width: number;
  } | null>(null);
  useLayoutEffect(() => {
    const element = pill.current;
    const button = element?.parentElement;
    if (!element || !button) return;
    const now = { chosen, left: button.offsetLeft, top: button.offsetTop, width: button.offsetWidth };
    const was = last.current;
    last.current = now;
    if (!was || was.chosen === chosen || still.matches) return;
    const from = `translate(${was.left - now.left}px, ${was.top - now.top}px) scaleX(${was.width / now.width})`;
    element.animate([{ transform: from }, { transform: 'none' }], {
      duration: 220,
      easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
    });
  });
  return pill;
}
