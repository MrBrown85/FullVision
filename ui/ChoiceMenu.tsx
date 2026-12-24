import type { ReactNode } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components';
import css from './ChoiceMenu.module.css';

/** A small text button that opens a menu of choices, the chosen one ticked. */
export function ChoiceMenu<Id extends string>(props: {
  /** What a screen reader calls the button and its menu, with the choice in it: "Sort: Last Name". */
  readonly label: string;
  readonly choices: readonly { readonly id: Id; readonly name: string }[];
  readonly chosen: Id;
  readonly onChoose: (id: Id) => void;
  readonly placement: 'bottom start' | 'bottom end';
  /** Beside a heading, in its size. */
  readonly isLarge?: boolean;
  /** Blue, for something to do and not a way of looking. */
  readonly isLink?: boolean;
  readonly children: ReactNode;
}) {
  const choose = (key: unknown) => {
    const choice = props.choices.find(c => c.id === key);
    if (choice) props.onChoose(choice.id);
  };
  return (
    <MenuTrigger>
      <Button
        className={css['button'] ?? ''}
        data-large={props.isLarge}
        data-link={props.isLink}
        aria-label={props.label}
      >
        {props.children}
      </Button>
      <Popover className={css['menu'] ?? ''} placement={props.placement} offset={5}>
        <Menu
          className={css['list'] ?? ''}
          aria-label={props.label}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[props.chosen]}
          onAction={choose}
        >
          {props.choices.map(({ id, name }) => (
            <MenuItem key={id} id={id} className={css['choice'] ?? ''}>
              {name}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}
