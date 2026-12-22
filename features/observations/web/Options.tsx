import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { useEffect, useRef } from 'react';
import type { Group } from '../model/search.ts';
import css from './Options.module.css';

/** A line to pick. */
export interface Line {
  readonly id: string;
  /** What typing finds it by. */
  readonly seek: string;
  readonly look: ReactNode;
  readonly isChosen?: boolean;
  /** Something else to do, at the end of a list. */
  readonly isAside?: boolean;
}

export const optionId = (list: string, index: number | null): string | undefined =>
  index === null ? undefined : `${list}-${index}`;

interface OwnKeys {
  readonly ref: Ref<HTMLDivElement>;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}

/** The lines of a list. What it hangs from keeps the keyboard, and says which line is lit. */
export function Options<L extends Line>(props: {
  readonly id: string;
  readonly label: string;
  readonly groups: readonly Group<L>[];
  readonly lit: number | null;
  readonly hasTicks?: boolean | undefined;
  readonly isMany?: boolean | undefined;
  /** A short menu: the chosen line is filled. */
  readonly isMenu?: boolean | undefined;
  /** When nothing else keeps the keyboard for it, the list does. */
  readonly own?: OwnKeys | undefined;
  readonly onPick: (line: L, keepsOpen: boolean) => void;
}) {
  const { id, groups, lit } = props;
  const lines = groups.flatMap(group => group.lines);
  return (
    // Pressing a line leaves the keyboard where it was.
    <div
      id={id}
      role="listbox"
      tabIndex={-1}
      className={css[props.isMenu ? 'menu' : 'list']}
      aria-label={props.label}
      aria-multiselectable={props.isMany}
      onMouseDown={event => event.preventDefault()}
      aria-activedescendant={props.own && optionId(id, lit)}
      {...props.own}
    >
      {groups.map(group => (
        <div key={group.name ?? group.lines[0]?.id} role="group" aria-label={group.name ?? undefined}>
          {group.name && <Heading name={group.name} />}
          {group.lines.map(line => {
            const index = lines.indexOf(line);
            return (
              <Option
                key={line.id}
                id={optionId(id, index)}
                line={line}
                isLit={index === lit}
                hasTick={props.hasTicks}
                onPick={keepsOpen => props.onPick(line, keepsOpen)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

const Heading = ({ name }: { readonly name: string }) => (
  <div className={css['heading']} aria-hidden="true">
    {name}
  </div>
);

function Option(props: {
  readonly id: string | undefined;
  readonly line: Line;
  readonly isLit: boolean;
  readonly hasTick: boolean | undefined;
  readonly onPick: (keepsOpen: boolean) => void;
}) {
  const { id, line, isLit } = props;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isLit) box.current?.scrollIntoView({ block: 'nearest' });
  }, [isLit]);
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- what the list hangs from hears the keys
    <div
      ref={box}
      id={id}
      role="option"
      tabIndex={-1}
      className={css['line']}
      aria-selected={line.isChosen ?? isLit}
      data-lit={isLit || undefined}
      data-chosen={line.isChosen || undefined}
      data-aside={line.isAside || undefined}
      onClick={event => props.onPick(event.shiftKey || event.metaKey || event.ctrlKey)}
    >
      {props.hasTick && (
        <span className={css['tick']} aria-hidden="true">
          {line.isChosen && '✓'}
        </span>
      )}
      {line.look}
    </div>
  );
}

/** A tag's colour. */
export const Dot = ({ colour }: { readonly colour: string }) => (
  <span className={css['dot']} style={{ background: colour }} aria-hidden="true" />
);
