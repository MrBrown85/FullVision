import type { ReactNode } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  const pressed = useRef<Point | null>(null);
  useEffect(() => {
    const note = ({ clientX: x, clientY: y }: PointerEvent) => (pressed.current = { x, y });
    document.addEventListener('pointerdown', note, { capture: true });
    return () => document.removeEventListener('pointerdown', note, { capture: true });
  }, []);
  const ask: Ask = question => new Promise(resolve => setAsked({ question, answer: resolve }));
  const answer = (isYes: boolean) => {
    asked?.answer(isYes);
    setAsked(null);
  };
  return { box: asked && <ConfirmBox question={asked.question} pressed={pressed} onAnswer={answer} />, ask };
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Moves the box off where the press that opened it was, when its Yes would be there: a second press must not answer. */
function keepClear(words: HTMLElement | null, at: Point | null): void {
  const box = words?.closest<HTMLElement>('[role=alertdialog]')?.parentElement;
  const yes = [...(box?.querySelectorAll('button') ?? [])].at(-1)?.getBoundingClientRect();
  if (!box || !yes || !at) return;
  const [across, down] = [at.x - yes.left, at.y - yes.top];
  if (across < -8 || across > yes.width + 8 || down < -8 || down > yes.height + 8) return;
  const { top, height } = box.getBoundingClientRect();
  box.style.translate = `0 ${top > height + 24 ? '-' : ''}${Math.ceil(height + 24)}px`;
}

function ConfirmBox(props: {
  readonly question: Question;
  readonly pressed: { readonly current: Point | null };
  readonly onAnswer: (isYes: boolean) => void;
}) {
  const words = useRef<HTMLParagraphElement>(null);
  const { pressed } = props;
  useLayoutEffect(() => keepClear(words.current, pressed.current), [pressed]);
  const { title, message, yes, no = LABELS.cancel, isDanger = false, mustAnswer = false } = props.question;
  return (
    <Box title={title} role="alertdialog" mustAnswer={mustAnswer} onClose={() => props.onAnswer(false)}>
      <p ref={words} className={css['message']}>
        {message}
      </p>
      <Answers yes={yes} no={no} isDanger={isDanger} first={isDanger ? 'no' : 'yes'} onAnswer={props.onAnswer} />
    </Box>
  );
}
