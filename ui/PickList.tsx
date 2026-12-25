import type { KeyboardEvent, ReactNode } from 'react';
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react';
import type { Group } from './search.ts';
import { found } from './search.ts';
import type { Line } from './Options.tsx';
import { optionId, Options } from './Options.tsx';
import css from './PickList.module.css';

/** Where a list opens, from the corner of what it is placed in. */
export interface Spot {
  readonly left: number;
  readonly top?: number;
  /** In place of `top`, for one that opens up. */
  readonly bottom?: number;
}

interface Props<L extends Line> {
  readonly label: string;
  readonly at: Spot;
  readonly width: number;
  readonly groups: readonly Group<L>[];
  /** "Search tags…". Without it there is no box to type in. */
  readonly search?: string | undefined;
  /** Leaves out of what is typed, and of the lines, what makes no difference to finding one. Capitals, without this. */
  readonly fold?: (text: string) => string;
  /** Said over the lines. */
  readonly note?: string | undefined;
  /** Said when what is typed finds nothing, in place of the list's own words. */
  readonly none?: string;
  readonly foot?: ReactNode;
  readonly hasTicks?: boolean;
  /** Several can be picked: Space, or a click with Shift, keeps the list open. */
  readonly isMany?: boolean;
  /** A short menu, with no box to type in. */
  readonly isMenu?: boolean;
  readonly onPick: (line: L, keepsOpen: boolean) => void;
  /** Escape gives the keyboard back to the button. */
  readonly onClose: (isByKey: boolean) => void;
}

const lower = (text: string): string => text.toLowerCase();

/** What the keys do in a list: the arrows light a line, and Return or Space picks it. */
function useLit<L extends Line>(props: Props<L>, shown: readonly Group<L>[]) {
  const { groups, isMany = false, onPick, onClose } = props;
  const chosen = groups.flatMap(({ lines }) => lines).findIndex(({ isChosen }) => isChosen);
  const [lit, setLit] = useState<number | null>(isMany || chosen < 0 ? null : chosen);
  const lines = shown.flatMap(group => group.lines);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const isPick = event.key === 'Enter' || (event.key === ' ' && lit !== null);
    if (event.nativeEvent.isComposing || !(step || isPick || event.key === 'Escape')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') return onClose(true);
    if (step) {
      const from = lit ?? (step > 0 ? -1 : lines.length);
      return setLit(lines.length ? Math.max(0, Math.min(lines.length - 1, from + step)) : null);
    }
    const line = lines[lit ?? 0];
    if (line) onPick(line, event.shiftKey || event.key === ' ');
  };
  return { lit, setLit, onKeyDown };
}

/** Closes the list when anything outside it is pressed. Its own button closes it by itself. */
function usePressOutside(onOutside: () => void) {
  const list = useRef<HTMLDivElement>(null);
  const pressed = useEffectEvent(({ target }: Event) => {
    if (!(target instanceof Element) || list.current?.contains(target)) return;
    if (!target.closest('[aria-expanded="true"]')) onOutside();
  });
  useEffect(() => {
    const onPress = (event: Event) => pressed(event);
    document.addEventListener('pointerdown', onPress, true);
    document.addEventListener('focusin', onPress);
    return () => {
      document.removeEventListener('pointerdown', onPress, true);
      document.removeEventListener('focusin', onPress);
    };
  }, []);
  return list;
}

/** A list to pick from, under the button that opened it. */
export function PickList<L extends Line>(props: Props<L>) {
  const { at, width, groups, search, fold = lower, note, foot } = props;
  const id = useId();
  const [typed, setTyped] = useState('');
  const shown = found(groups, typed, fold);
  const { lit, setLit, onKeyDown } = useLit(props, shown);
  const list = usePressOutside(() => props.onClose(false));
  const box = useRef<HTMLInputElement>(null);
  const lines = useRef<HTMLDivElement>(null);
  useEffect(() => (box.current ?? lines.current)?.focus({ preventScroll: true }), []);
  const left = `clamp(0px, ${at.left}px, max(0px, 100% - ${width}px))`;
  return (
    <div ref={list} className={css['list']} data-menu={props.isMenu} style={{ ...at, left, width }}>
      {search && (
        <input
          ref={box}
          type="text"
          role="combobox"
          aria-label={search}
          aria-expanded="true"
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={optionId(id, lit)}
          autoComplete="off"
          className={css['search']}
          placeholder={search}
          value={typed}
          onKeyDown={onKeyDown}
          onChange={event => {
            setTyped(event.target.value);
            setLit(null);
          }}
        />
      )}
      {note && <p className={css['note']}>{note}</p>}
      {typed && !shown.length && <p className={css['note']}>{props.none ?? `Nothing matches “${typed}”.`}</p>}
      <Options {...props} id={id} groups={shown} lit={lit} own={search ? undefined : { ref: lines, onKeyDown }} />
      {foot}
    </div>
  );
}
