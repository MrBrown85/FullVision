import type { ReactNode } from 'react';
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import css from './Box.module.css';

/** A box over the page, with a title and something to answer. */
export function Box(props: {
  readonly title: string;
  readonly role?: 'dialog' | 'alertdialog';
  /** Only a button answers it: not Escape, not a click beside it. */
  readonly mustAnswer?: boolean;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  const { mustAnswer = false } = props;
  return (
    <ModalOverlay
      className={css['behind'] ?? ''}
      isOpen
      isDismissable={!mustAnswer}
      isKeyboardDismissDisabled={mustAnswer}
      onOpenChange={props.onClose}
    >
      <Modal className={css['box'] ?? ''}>
        <Dialog role={props.role ?? 'dialog'} className={css['inside'] ?? ''}>
          <Heading slot="title" className={css['title'] ?? ''}>
            {props.title}
          </Heading>
          {props.children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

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
