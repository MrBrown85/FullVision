import type { ReactNode } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import css from './ActionMenu.module.css';

export interface Action {
  readonly name: string;
  /** Ends or erases something: it is red. */
  readonly isDanger?: boolean;
  readonly onChoose: () => void;
}

/** An outlined button that opens a menu of things to do. */
export function ActionMenu(props: {
  readonly label: string;
  readonly actions: readonly Action[];
  readonly children: ReactNode;
}) {
  return (
    <MenuTrigger>
      <Button className={css['button'] ?? ''} aria-label={props.label}>
        {props.children}
      </Button>
      <Popover className={css['menu'] ?? ''} placement="bottom end" offset={4}>
        <Menu className={css['list'] ?? ''} aria-label={props.label}>
          {props.actions.map(({ name, isDanger, onChoose }) => (
            <MenuItem
              key={name}
              className={css['action'] ?? ''}
              data-danger={isDanger || undefined}
              onAction={onChoose}
            >
              {name}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
