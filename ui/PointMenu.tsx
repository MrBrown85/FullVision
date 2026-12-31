import type { ReactElement, ReactNode } from 'react';
import { Fragment, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Menu, MenuItem, Popover, Separator, SubmenuTrigger } from 'react-aria-components';
import { Icon } from './Icon.tsx';
import css from './PointMenu.module.css';

/** Where a menu opens, in the window. */
export interface Point {
  readonly x: number;
  readonly y: number;
  /** How much above it stays clear where the menu opens upward: a button's height, so no line comes up under the pointer. */
  readonly over?: number;
}

interface Line<Id extends string> {
  readonly id: Id;
  readonly name: string;
  /** One of the app's, by name, or the page's own. */
  readonly icon?: Parameters<typeof Icon>[0]['name'] | ReactElement | undefined;
  /** How many it acts on. With none, it is grey. */
  readonly count?: number;
  /** A figure at its end: "Avg 3.0". */
  readonly hint?: string | undefined;
  /** What it does, under the pointer. */
  readonly tip?: string | undefined;
  /** Why it can't be chosen: it is grey, and says so under the pointer. */
  readonly off?: string | undefined;
  /** The line the menu is most often opened for. */
  readonly isStrong?: boolean;
  /** Ends or erases something: it is red. */
  readonly isDanger?: boolean;
  /** It goes to a page. */
  readonly href?: string | undefined;
  /** The list it opens beside it. */
  readonly lines?: Groups<Id>;
}

/** Lines, in groups a thin line parts. */
type Groups<Id extends string> = readonly (readonly Line<Id>[])[];

/** A right-click menu, open at the pointer, or beside what the keyboard is on. Put it on the screen to open it. */
export function PointMenu<Id extends string>(props: {
  readonly label: string;
  readonly at: Point;
  /** A few words over the first line, about what it does. */
  readonly note?: ReactNode;
  readonly groups: Groups<Id>;
  /** A line that erases is a brighter red, and filled with it under the pointer: the Gradebook's menus, as today's are. */
  readonly isBrightDanger?: boolean;
  /** Opened by a key: the first line has the focus, not the menu. */
  readonly isByKey?: boolean;
  readonly onChoose: (id: Id) => void;
  readonly onClose: () => void;
}) {
  const point = useRef<HTMLSpanElement>(null);
  const { x, y, over = 0 } = props.at;
  const lines = props.groups.flat().flatMap(line => [line, ...(line.lines ?? []).flat()]);
  const choose = (key: unknown) => {
    const line = lines.find(({ id }) => id === key);
    if (line) props.onChoose(line.id);
  };
  return (
    <>
      {/* On the page itself: inside a card that keeps its layout to itself, a place in the window would be a place in it. */}
      {createPortal(
        <span ref={point} className={css['point']} style={{ left: x, top: y - over, height: over }} />,
        document.body,
      )}
      <Popover
        className={css['menu'] ?? ''}
        data-bright-danger={props.isBrightDanger || undefined}
        triggerRef={point}
        isOpen
        placement="bottom start"
        offset={0}
        containerPadding={8}
        onOpenChange={props.onClose}
      >
        {props.note && <p className={css['note']}>{props.note}</p>}
        <Lines {...props} focus={{ autoFocus: props.isByKey ? 'first' : true }} onChoose={choose} />
      </Popover>
    </>
  );
}

function Lines(props: {
  readonly label: string;
  readonly groups: Groups<string>;
  /** Takes the keyboard as it opens, on its first line or on none. A list beside a line knows by itself. */
  readonly focus?: { readonly autoFocus: 'first' | true };
  readonly onChoose: (key: unknown) => void;
  readonly onClose?: () => void;
}) {
  // With an icon on some lines the others keep its room, so the words line up.
  const hasIcons = props.groups.flat().some(({ icon }) => icon);
  const off = props.groups.flat().filter(line => line.off || line.count === 0);
  return (
    <Menu
      className={css['list'] ?? ''}
      aria-label={props.label}
      disabledKeys={off.map(({ id }) => id)}
      onAction={props.onChoose}
      {...props.focus}
      {...(props.onClose && { onClose: props.onClose })}
    >
      {props.groups.map((group, index) => (
        <Fragment key={group[0]?.id}>
          {index > 0 && <Separator className={css['parting'] ?? ''} />}
          {group.map(line =>
            line.lines ? listLine(line, hasIcons, line.lines, props.onChoose) : menuLine(line, hasIcons),
          )}
        </Fragment>
      ))}
    </Menu>
  );
}

/** Not a component of its own, nor is the next: the menu reads its lines from what it is given. */
const menuLine = (
  { id, name, icon, count, hint, tip, off, isStrong, isDanger, href, lines }: Line<string>,
  hasIcons: boolean,
) => (
  <MenuItem
    key={id}
    id={id}
    className={css['line'] ?? ''}
    textValue={name}
    data-strong={isStrong || undefined}
    data-danger={isDanger || undefined}
    {...(href && { href })}
  >
    <span className={css['inside']} title={off ?? tip}>
      {hasIcons && <span className={css['icon']}>{typeof icon === 'string' ? <Icon name={icon} /> : icon}</span>}
      {name}
      {count || hint ? <span className={css['count']}>{count || hint}</span> : null}
      {lines && (
        <span className={css['opens']}>
          <Icon name="opensList" />
        </span>
      )}
    </span>
  </MenuItem>
);

const listLine = (line: Line<string>, hasIcons: boolean, lines: Groups<string>, onChoose: (key: unknown) => void) => (
  <SubmenuTrigger key={line.id}>
    {menuLine(line, hasIcons)}
    <Popover className={css['menu'] ?? ''} data-list offset={-3} crossOffset={-5} containerPadding={8}>
      <Lines label={line.name} groups={lines} onChoose={onChoose} />
    </Popover>
  </SubmenuTrigger>
);
