import type { ReactNode } from 'react';
import { useState } from 'react';
import { Answers, Box } from './Box.tsx';
import css from './useQuestion.module.css';
import { LABELS } from './labels.ts';

export interface Question {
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
  const { title, message, yes, no = LABELS.cancel, isDanger = false, mustAnswer = false } = props.question;
  return (
    <Box title={title} role="alertdialog" mustAnswer={mustAnswer} onClose={() => props.onAnswer(false)}>
      <p className={css['message']}>{message}</p>
      <Answers yes={yes} no={no} isDanger={isDanger} first={isDanger ? 'no' : 'yes'} onAnswer={props.onAnswer} />
    </Box>
  );
}
