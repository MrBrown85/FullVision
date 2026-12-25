import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { Fragment, useEffect, useState } from 'react';
import { Button, Menu, MenuItem, MenuSection, MenuTrigger, Popover, Separator, Text } from 'react-aria-components';
import css from './ActionMenu.module.css';
import { Icon } from './Icon.tsx';

export interface Action {
  readonly name: string;
  /** Ends or erases something: it is red. */
  readonly isDanger?: boolean;
  /** It is a switch, and this is where it stands. The menu stays open on it. */
  readonly isOn?: boolean;
  /** It can't be done now: it is grey. */
  readonly isOff?: boolean;
  /** What to know about it, under its name. */
  readonly note?: string;
  /** One of the app's, by name, or the page's own. */
  readonly icon?: ComponentProps<typeof Icon>['name'] | ReactElement | undefined;
  /** A line goes above it. */
  readonly startsGroup?: boolean;
  readonly onChoose: () => void;
}

/** A button that opens a menu of things to do: outlined round its words, or ⋯ with none. */
export function ActionMenu(props: {
  readonly label: string;
  readonly actions: readonly Action[];
  /** Joined to the blue button at its left (`main`, with `data-joined`): more ways to do what that does. */
  readonly isJoined?: boolean;
  /** For one at the bottom of its page. */
  readonly opensUp?: boolean;
  /** As a page's own ⋯ is: the keyboard starts on its first action, with the mouse too, and Tab shuts it. */
  readonly startsOnFirst?: boolean;
  /** Words under the actions. */
  readonly foot?: string | undefined;
  readonly children?: ReactNode;
}) {
  const { startsOnFirst = false } = props;
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    if (!isOpen || !startsOnFirst) return undefined;
    // Tab leaves the menu, so it shuts.
    const leave = ({ key }: KeyboardEvent) => key === 'Tab' && setIsOpen(false);
    document.addEventListener('keydown', leave, true);
    return () => document.removeEventListener('keydown', leave, true);
  }, [isOpen, startsOnFirst]);
  return (
    <MenuTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button
        className={css[props.isJoined ? 'joined' : props.children ? 'button' : 'more'] ?? ''}
        aria-label={props.label}
      >
        {props.children ?? <Icon name="more" />}
      </Button>
      <Popover className={css['menu'] ?? ''} placement={props.opensUp ? 'top end' : 'bottom end'} offset={4}>
        <Menu className={css['list'] ?? ''} aria-label={props.label} {...(startsOnFirst && { autoFocus: 'first' })}>
          <Items actions={props.actions} />
        </Menu>
        {props.foot && <p className={css['foot']}>{props.foot}</p>}
      </Popover>
    </MenuTrigger>
  );
}

const Items = ({ actions }: { readonly actions: readonly Action[] }) =>
  actions.map(action =>
    action.isOn === undefined ? (
      <Fragment key={action.name}>
        {action.startsGroup && <Separator className={css['parting'] ?? ''} />}
        <Item {...action} />
      </Fragment>
    ) : (
      <MenuSection
        key={action.name}
        aria-label={action.name}
        selectionMode="multiple"
        selectedKeys={action.isOn ? [action.name] : []}
      >
        <Item {...action} />
      </MenuSection>
    ),
  );

function Item({ name, isDanger, isOff = false, isOn, note, icon, onChoose }: Action) {
  const isSwitch = isOn !== undefined;
  return (
    <MenuItem
      id={name}
      textValue={name}
      isDisabled={isOff}
      className={css['action'] ?? ''}
      data-danger={isDanger || undefined}
      data-switch={isSwitch || undefined}
      shouldCloseOnSelect={!isSwitch}
      onAction={onChoose}
    >
      <Text slot="label" className={icon && css['named']}>
        {typeof icon === 'string' ? <Icon name={icon} /> : icon}
        {name}
      </Text>
      {note && (
        <Text slot="description" className={css['note'] ?? ''}>
          {note}
        </Text>
      )}
    </MenuItem>
  );
}
