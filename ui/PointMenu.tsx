import { Fragment, useRef } from 'react';
import { Menu, MenuItem, Popover, Separator } from 'react-aria-components';
import { Icon } from './Icon.tsx';
import css from './PointMenu.module.css';

/** Where a menu opens, in the window. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

interface Line<Id extends string> {
  readonly id: Id;
  readonly name: string;
  readonly icon: Parameters<typeof Icon>[0]['name'];
  /** Why it can't be chosen: it is grey, and says so under the pointer. */
  readonly off?: string | undefined;
  /** The line the menu is most often opened for. */
  readonly isStrong?: boolean;
  /** It goes to a page. */
  readonly href?: string | undefined;
}

/** A right-click menu, open at the pointer, or beside what the keyboard is on. Put it on the screen to open it. */
export function PointMenu<Id extends string>(props: {
  readonly label: string;
  readonly at: Point;
  /** A few words over the first line, about what it does. */
  readonly note?: string | undefined;
  /** Its lines, in groups a thin line parts. */
  readonly groups: readonly (readonly Line<Id>[])[];
  readonly onChoose: (id: Id) => void;
  readonly onClose: () => void;
}) {
  const point = useRef<HTMLSpanElement>(null);
  const lines = props.groups.flat();
  const choose = (key: unknown) => {
    const line = lines.find(({ id }) => id === key);
    if (line) props.onChoose(line.id);
  };
  return (
    <>
      <span ref={point} className={css['point']} style={{ left: props.at.x, top: props.at.y }} />
      <Popover
        className={css['menu'] ?? ''}
        triggerRef={point}
        isOpen
        placement="bottom start"
        offset={0}
        containerPadding={8}
        onOpenChange={props.onClose}
      >
        {props.note && <p className={css['note']}>{props.note}</p>}
        <Menu
          className={css['list'] ?? ''}
          aria-label={props.label}
          // oxlint-disable-next-line jsx-a11y/no-autofocus -- a menu takes the keyboard as it opens, or the arrows do nothing
          autoFocus
          disabledKeys={lines.filter(({ off }) => off).map(({ id }) => id)}
          onAction={choose}
          onClose={props.onClose}
        >
          {props.groups.map((group, index) => (
            <Fragment key={group[0]?.id}>
              {index > 0 && <Separator className={css['parting'] ?? ''} />}
              {group.map(menuLine)}
            </Fragment>
          ))}
        </Menu>
      </Popover>
    </>
  );
}

/** Not a component of its own: the menu reads its lines from what it is given. */
const menuLine = ({ id, name, icon, off, isStrong, href }: Line<string>) => (
  <MenuItem
    key={id}
    id={id}
    className={css['line'] ?? ''}
    textValue={name}
    data-strong={isStrong || undefined}
    {...(href && { href })}
  >
    <span className={css['inside']} title={off}>
      <Icon name={icon} />
      {name}
    </span>
  </MenuItem>
);
