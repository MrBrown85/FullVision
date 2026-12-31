import type { ReactElement, ReactNode } from 'react';
import { Button, Header, Menu, MenuItem, MenuSection, MenuTrigger, Popover } from 'react-aria-components';
import css from './ChoiceMenu.module.css';

interface ActionUnder {
  readonly name: string;
  readonly tip: string;
  readonly icon: ReactElement;
  readonly onChoose: () => void;
}

/** People to go to, under a heading. The one here has a dot. */
interface Names {
  readonly title: string;
  readonly names: readonly { readonly id: string; readonly name: string; readonly isHere: boolean }[];
  readonly onChoose: (id: string) => void;
}

interface Props<Id extends string> {
  /** What a screen reader calls the button and its menu, with the choice in it: "Sort: Last Name". */
  readonly label: string;
  /** `count`: how many it shows. With none, it is grey. */
  readonly choices: readonly {
    readonly id: Id;
    readonly name: string;
    readonly count?: number;
    readonly icon?: ReactElement;
  }[];
  readonly chosen: Id;
  readonly onChoose: (id: Id) => void;
  readonly placement: 'bottom start' | 'bottom end';
  /** Beside a heading, in its size. */
  readonly isLarge?: boolean;
  /** With a line round it, for one that says what the page shows. */
  readonly isBoxed?: boolean;
  /** Blue, for something to do and not a way of looking. */
  readonly isLink?: boolean;
  readonly names?: Names | null;
  /** A thing to do with them, under a line. */
  readonly action?: ActionUnder | null;
  readonly children: ReactNode;
}

/** A small text button that opens a menu of choices, the chosen one ticked. */
export function ChoiceMenu<Id extends string>(props: Props<Id>) {
  const choose = (key: unknown) => {
    const choice = props.choices.find(c => c.id === key);
    if (choice) props.onChoose(choice.id);
  };
  return (
    <MenuTrigger>
      <Button
        className={css['button'] ?? ''}
        data-large={props.isLarge}
        data-boxed={props.isBoxed}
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
          disabledKeys={props.choices.filter(({ count }) => count === 0).map(({ id }) => id)}
          onAction={choose}
        >
          {props.choices.map(({ id, name, count, icon }) => (
            <MenuItem key={id} id={id} textValue={name} className={css['choice'] ?? ''}>
              {icon ? (
                <span className={css['named']}>
                  {icon} {name}
                </span>
              ) : (
                name
              )}
              {count !== undefined && <span className={css['count']}>{count}</span>}
            </MenuItem>
          ))}
          {props.names && namesUnder(props.names)}
          {props.action && lineUnder(props.action)}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

/** Not a component of its own: the menu reads its lines from what it is given. */
const lineUnder = ({ name, tip, icon, onChoose }: ActionUnder) => (
  <MenuSection className={css['under'] ?? ''} aria-label={name} selectionMode="none">
    <MenuItem className={css['choice'] ?? ''} textValue={name} onAction={onChoose}>
      <span title={tip} className={css['named']}>
        {icon} {name}
      </span>
    </MenuItem>
  </MenuSection>
);

const namesUnder = ({ title, names, onChoose }: Names) => (
  <MenuSection className={css['under'] ?? ''} aria-label={title} selectionMode="none">
    <Header className={css['head'] ?? ''}>{title}</Header>
    {names.map(({ id, name, isHere }) => (
      <MenuItem
        key={id}
        id={`name ${id}`}
        className={css['name'] ?? ''}
        textValue={name}
        data-here={isHere || undefined}
        onAction={() => onChoose(id)}
      >
        {name}
      </MenuItem>
    ))}
  </MenuSection>
);
