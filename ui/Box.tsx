import type { ReactNode } from 'react';
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import css from './Box.module.css';
import { useOwnPress } from './useOwnPress.ts';

/** A box over the page, with a title and something to answer. */
export function Box(props: {
  readonly title: string;
  readonly role?: 'dialog' | 'alertdialog';
  /** Only a button answers it: not Escape, not a click beside it. */
  readonly mustAnswer?: boolean;
  /** Escape doesn't close it. A click beside it may. */
  readonly keepsOnEscape?: boolean;
  /** A click beside it doesn't close it, and what was done in it is safe. */
  readonly keepsClicks?: boolean;
  /** How wide it is, for a box with work in it. It is as tall as it needs, then scrolls. */
  readonly wide?: 520 | 720 | 820 | 860 | 1160;
  /** Beside the title. The last of it is at the right. */
  readonly head?: ReactNode;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const { mustAnswer = false, keepsClicks = false, wide } = props;
  useOwnPress();
  return (
    <ModalOverlay
      className={css['behind'] ?? ''}
      isOpen
      isDismissable={!mustAnswer && !keepsClicks}
      isKeyboardDismissDisabled={mustAnswer || props.keepsOnEscape === true}
      onOpenChange={props.onClose}
    >
      <Modal className={css[wide ? 'wide' : 'box'] ?? ''} {...(wide && { style: { maxWidth: wide } })}>
        <Dialog role={props.role ?? 'dialog'} className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <Heading slot="title" className={css['title'] ?? ''}>
              {props.title}
            </Heading>
            {props.head}
          </header>
          {props.children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** What a wide box ends with: its buttons, at the right. */
export const Foot = ({ children }: { readonly children: ReactNode }) => (
  <footer className={css['foot']}>{children}</footer>
);

/** The two buttons at the foot of a box. */
export function Answers(props: {
  readonly yes: string;
  readonly no: string;
  /** Yes loses something: it is red. */
  readonly isDanger?: boolean;
  /** The one that has the focus as the box opens. */
  readonly first?: 'yes' | 'no';
  readonly onAnswer: (isYes: boolean) => void;
}) {
  const button = (words: string, look: string, isYes: boolean) => (
    <Button
      className={css[look] ?? ''}
      // oxlint-disable-next-line jsx-a11y/no-autofocus -- a box opens with the keyboard in it
      autoFocus={props.first === (isYes ? 'yes' : 'no')}
      onPress={() => props.onAnswer(isYes)}
    >
      {words}
    </Button>
  );
  return (
    <div className={css['answers']}>
      {button(props.no, 'no', false)}
      {button(props.yes, props.isDanger ? 'danger' : 'yes', true)}
    </div>
  );
}
