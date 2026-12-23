import type { ReactNode } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import css from './Over.module.css';

/** Help opened large, over the page. */
export const Over = (props: {
  readonly title: string;
  readonly holds: 'video' | 'keys';
  readonly onClose: () => void;
  readonly children: ReactNode;
}) => (
  <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={props.onClose}>
    <Modal className={css[props.holds] ?? ''}>
      <Dialog className={css['inside'] ?? ''}>
        <header className={css['head']}>
          <Heading slot="title" className={css['title'] ?? ''}>
            {props.title}
          </Heading>
          <CloseButton label="Close" onClose={props.onClose} />
        </header>
        {props.children}
      </Dialog>
    </Modal>
  </ModalOverlay>
);
