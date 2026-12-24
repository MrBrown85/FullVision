import type { ReactNode } from 'react';
import { Button, Menu, MenuItem, MenuSection, MenuTrigger, Popover, Text } from 'react-aria-components';
import css from './ActionMenu.module.css';

export interface Action {
  readonly name: string;
  readonly icon?: ReactNode;
  /** Ends or erases something: it is red. */
  readonly isDanger?: boolean;
  /** It is a switch, and this is where it stands. The menu stays open on it. */
  readonly isOn?: boolean;
  /** What to know about it, under its name. */
  readonly note?: string;
  readonly onChoose: () => void;
}

/** An outlined button that opens a menu of things to do. */
export function ActionMenu(props: {
  readonly label: string;
  readonly actions: readonly Action[];
  /** Joined to the blue button at its left (`main`, with `data-joined`): more ways to do what that does. */
  readonly isJoined?: boolean;
  /** For one at the bottom of its page. */
  readonly opensUp?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <MenuTrigger>
      <Button className={css[props.isJoined ? 'joined' : 'button'] ?? ''} aria-label={props.label}>
        {props.children}
      </Button>
      <Popover className={css['menu'] ?? ''} placement={props.opensUp ? 'top end' : 'bottom end'} offset={4}>
        <Menu className={css['list'] ?? ''} aria-label={props.label}>
          {props.actions.map(action =>
            action.isOn === undefined ? (
              <Item key={action.name} {...action} />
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
          )}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

function Item({ name, icon, isDanger, isOn, note, onChoose }: Action) {
  const isSwitch = isOn !== undefined;
  return (
    <MenuItem
      id={name}
      textValue={name}
      className={css['action'] ?? ''}
      data-danger={isDanger || undefined}
      data-switch={isSwitch || undefined}
      data-icon={icon ? '' : undefined}
      shouldCloseOnSelect={!isSwitch}
      onAction={onChoose}
    >
      {icon}
      <Text slot="label">{name}</Text>
      {note && (
        <Text slot="description" className={css['note'] ?? ''}>
          {note}
        </Text>
      )}
    </MenuItem>
  );
}
