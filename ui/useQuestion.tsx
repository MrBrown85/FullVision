import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import css from './useQuestion.module.css';

interface Question {
  readonly title: string;
  readonly message: string;
  readonly yes: string;
  readonly no?: string;
  /** Yes loses something: it is red, and No has the focus. */
  readonly isDanger?: boolean;
  /** Only a button answers it: not Escape, not a click beside it. */
  readonly mustAnswer?: boolean;
}

export type Ask = (question: Question) => Promise<boolean>;

/** The Confirm Box. Put `box` on the screen, then `await ask({…})`: true for Yes. */
export function useQuestion(): { readonly box: ReactNode; readonly ask: Ask } {
  const [asked, setAsked] = useState<{ question: Question; answer: (isYes: boolean) => void } | null>(null);
  const ask: Ask = question => new Promise(resolve => setAsked({ question, answer: resolve }));
  const answer = (isYes: boolean) => {
    asked?.answer(isYes);
    setAsked(null);
  };
  return { box: asked && <ConfirmBox question={asked.question} onAnswer={answer} />, ask };
}

function ConfirmBox(props: { readonly question: Question; readonly onAnswer: (isYes: boolean) => void }) {
  const { title, message, yes, no = 'Cancel', isDanger = false, mustAnswer = false } = props.question;
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <ModalOverlay
      className={css['behind'] ?? ''}
      isOpen
      isDismissable={!mustAnswer}
      isKeyboardDismissDisabled={mustAnswer}
      onOpenChange={() => props.onAnswer(false)}
    >
      <Modal className={css['box'] ?? ''}>
        <Dialog role="alertdialog" className={css['inside'] ?? ''}>
          <Heading slot="title" className={css['title'] ?? ''}>
            {title}
          </Heading>
          <p className={css['message']}>{message}</p>
          <div className={css['answers']}>
            <Button className={css['no'] ?? ''} ref={isDanger ? first : null} onPress={() => props.onAnswer(false)}>
              {no}
            </Button>
            <Button
              className={(isDanger ? css['danger'] : css['yes']) ?? ''}
              ref={isDanger ? null : first}
              onPress={() => props.onAnswer(true)}
            >
              {yes}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
