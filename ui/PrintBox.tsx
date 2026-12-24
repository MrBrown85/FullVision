import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, Heading, Modal, ModalOverlay, Switch } from 'react-aria-components';
import { Icon } from './Icon.tsx';
import { LABELS } from './labels.ts';
import { Picker } from './Picker.tsx';
import css from './PrintBox.module.css';
import { Segments } from './Segments.tsx';

/** A file's name from its parts, less what one can't hold: "Rubrics – Lab Report – Science 8 Block A". */
export const fileNameFrom = (parts: readonly string[]): string =>
  parts
    .map(part => part.replaceAll(/[\\/:*?"<>|\s]+/g, ' ').replaceAll(/^[ .]+|[ .]+$/g, ''))
    .filter(Boolean)
    .join(' – ')
    .slice(0, 150);

/** The browser's own print. The page takes the sheet's name while it prints: Save as PDF names the file from it. */
export function print(fileName: string, onDone: () => void): void {
  const title = document.title;
  document.title = fileName;
  const done = () => {
    document.title = title;
    onDone();
  };
  window.addEventListener('afterprint', done, { once: true });
  window.print();
}

interface PrintBoxProps {
  readonly title: string;
  /** Beside the title: whose, or what of. */
  readonly about: string;
  readonly picture: ReactNode;
  readonly settings: ReactNode;
  /** At the foot: what will print. */
  readonly foot: string;
  readonly printWords: string;
  readonly cancelWords: string;
  /** There is nothing to print. */
  readonly isOff: boolean;
  readonly paper: ReactNode;
  /** The paper is laid out off the screen, for a sheet that measures itself. */
  readonly measuresPaper?: boolean;
  readonly onPrint: () => void;
  readonly onClose: () => void;
}

/** What to print, beside a picture of each page as it will come out. `paper` is every page, for the printer: the screen
    never shows it, and paper shows nothing else. */
export function PrintBox(props: PrintBoxProps) {
  const { onClose } = props;
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={onClose}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <Heading slot="title" className={css['title'] ?? ''}>
              {props.title}
            </Heading>
            {props.about}
          </header>
          <div className={css['body']}>
            {props.picture}
            <div className={css['settings']}>{props.settings}</div>
          </div>
          <PrintFoot {...props} />
        </Dialog>
      </Modal>
      <Paper isMeasured={props.measuresPaper}>{props.paper}</Paper>
    </ModalOverlay>
  );
}

/** Pages for the printer alone. */
export const Paper = (props: { readonly isMeasured?: boolean | undefined; readonly children: ReactNode }) =>
  createPortal(
    <div className={css['paper']} data-measured={props.isMeasured || undefined} aria-hidden inert>
      {props.children}
    </div>,
    document.body,
  );

const PrintFoot = ({ foot, cancelWords, printWords, isOff, onPrint, onClose }: PrintBoxProps) => (
  <footer className={css['foot']}>
    <p aria-live="polite">{foot}</p>
    <button type="button" className={css['cancel']} onClick={onClose}>
      {cancelWords}
    </button>
    <button type="button" className={css['print']} disabled={isOff} onClick={onPrint}>
      {printWords}
    </button>
  </footer>
);

/** One page as it prints, with Previous and Next Page under it. `at` counts from 0. */
export function Picture(props: {
  /** The page itself, drawn small. Null when there is none. */
  readonly page: ReactNode;
  readonly at: number;
  readonly count: number;
  /** "Page 1 of 4". */
  readonly words: string;
  readonly onTurn: (at: number) => void;
}) {
  const { at, count, onTurn } = props;
  const arrow = (name: string, to: number) => (
    <button type="button" aria-label={name} disabled={to < 0 || to >= count} onClick={() => onTurn(to)}>
      <Icon name="next" />
    </button>
  );
  return (
    <div className={css['picture']}>
      {props.page}
      <div className={css['turn']}>
        {arrow(LABELS.previousPage, at - 1)}
        <span aria-live="polite">{props.words}</span>
        {arrow(LABELS.nextPage, at + 1)}
      </div>
    </div>
  );
}

/** A named group of choices, each a row. */
export const Part = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <section>
    <h3 className={css['name']}>{name}</h3>
    <div className={css['rows']}>{children}</div>
  </section>
);

interface ChooseProps<Id extends string> {
  readonly name: string;
  readonly of: readonly { readonly id: Id; readonly name: string }[];
  readonly chosen: Id;
  readonly onChoose: (id: Id) => void;
}

/** A list of choices. */
export const Choose = <Id extends string>(props: ChooseProps<Id> & { readonly isOff?: boolean }) => (
  <fieldset className={css['row']} disabled={props.isOff}>
    {props.name}
    <Picker label={props.name} isSmall choices={props.of} chosen={props.chosen} onChoose={props.onChoose} />
  </fieldset>
);

/** Choices side by side. */
export const Toggle = <Id extends string>({ name, of, ...rest }: ChooseProps<Id>) => (
  <div className={css['row']}>
    {name}
    <Segments label={name} kind="toggles" segments={of} {...rest} />
  </div>
);

/** A switch. */
export const OnOff = (props: {
  readonly name: string;
  readonly isOn: boolean;
  readonly isOff?: boolean;
  readonly onChange: (isOn: boolean) => void;
}) => (
  <Switch
    className={css['row'] ?? ''}
    isSelected={props.isOn}
    isDisabled={props.isOff ?? false}
    onChange={props.onChange}
  >
    {props.name}
    <span className={css['switch']} />
  </Switch>
);
