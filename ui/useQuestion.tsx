import type { ReactNode } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Answers, Box } from './Box.tsx';
import { Icon } from './Icon.tsx';
import css from './useQuestion.module.css';
import { LABELS } from './labels.ts';

/** One of the things Yes does, where it does several. */
interface QuestionLine {
  readonly title: string;
  readonly count: number;
  readonly words: string;
  /** What Yes leaves out, and why. '' for nothing. */
  readonly warning: string;
  /** A press on the row answers No, and opens it to look over. */
  readonly onOpen?: () => void;
}

export interface Question {
  readonly title: string;
  readonly message?: string;
  /** In a wider box, a row each. Many scroll, with the title and the buttons still in view. */
  readonly lines?: readonly QuestionLine[];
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
  const [asked, setAsked] = useState<{ question: Question; answer: (isYes: boolean) => void; nth: number } | null>(
    null,
  );
  const count = useRef(0);
  const pressed = useRef<Point | null>(null);
  useEffect(() => {
    const note = ({ clientX: x, clientY: y }: PointerEvent) => (pressed.current = { x, y });
    document.addEventListener('pointerdown', note, { capture: true });
    return () => document.removeEventListener('pointerdown', note, { capture: true });
  }, []);
  const ask: Ask = question =>
    new Promise(resolve => setAsked({ question, answer: resolve, nth: (count.current += 1) }));
  const answer = (isYes: boolean) => {
    asked?.answer(isYes);
    setAsked(null);
  };
  // Each question is a box of its own, one asked as another is answered too.
  return {
    box: asked && <ConfirmBox key={asked.nth} question={asked.question} pressed={pressed} onAnswer={answer} />,
    ask,
  };
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** How far the box may stand from the window's edge, and Yes from the press. */
const ROOM = 8;

/** Moves the box when its Yes would be where the press that opened it was: a second press must not answer. It goes only as
 * far as it must, and never past the window's edge, where nobody could press its buttons. With no room either way, in a
 * window hardly larger than the box, it stays. */
function keepClear(box: HTMLElement, at: Point | null): void {
  const yes = [...box.querySelectorAll('button')].at(-1)?.getBoundingClientRect();
  if (!yes || !at) return;
  const [left, right] = [at.x - yes.right - ROOM, at.x - yes.left + ROOM];
  const [up, down] = [at.y - yes.bottom - ROOM, at.y - yes.top + ROOM];
  if (left > 0 || right < 0 || up > 0 || down < 0) return;
  const now = box.getBoundingClientRect();
  if (now.top + up >= ROOM) box.style.translate = `0 ${up}px`;
  else if (now.bottom + down <= innerHeight - ROOM) box.style.translate = `0 ${down}px`;
  else if (now.left + left >= ROOM) box.style.translate = `${left}px 0`;
  else if (now.right + right <= innerWidth - ROOM) box.style.translate = `${right}px 0`;
}

const Line = ({ title, count, words, warning, onOpen }: QuestionLine) => (
  <>
    <b>{title}</b>
    <span className={css['count']}>{count}</span>
    {onOpen && <Icon name="next" />}
    <span className={css['words']}>{words}</span>
    {warning && (
      <span className={css['warning']}>
        <Icon name="warning" />
        {warning}
      </span>
    )}
  </>
);

const Lines = (props: { readonly lines: readonly QuestionLine[]; readonly onLeave: () => void }) => (
  <ul className={css['lines']}>
    {props.lines.map((line, i) => {
      const { onOpen } = line;
      const open = () => {
        props.onLeave();
        onOpen?.();
      };
      return (
        <li key={i}>
          {onOpen ? (
            <button type="button" className={css['line']} onClick={open}>
              <Line {...line} />
            </button>
          ) : (
            <div className={css['line']}>
              <Line {...line} />
            </div>
          )}
        </li>
      );
    })}
  </ul>
);

function ConfirmBox(props: {
  readonly question: Question;
  readonly pressed: { readonly current: Point | null };
  readonly onAnswer: (isYes: boolean) => void;
}) {
  const said = useRef<HTMLDivElement>(null);
  const { pressed } = props;
  useLayoutEffect(() => {
    const box = said.current?.closest<HTMLElement>('[role=alertdialog]')?.parentElement;
    if (!box) return undefined;
    keepClear(box, pressed.current);
    // It was moved for the window as it was.
    const back = () => (box.style.translate = '');
    addEventListener('resize', back);
    return () => removeEventListener('resize', back);
  }, [pressed]);
  const { title, message, lines, yes, no = LABELS.cancel, isDanger = false, mustAnswer = false } = props.question;
  return (
    <Box
      title={title}
      role="alertdialog"
      mustAnswer={mustAnswer}
      {...(lines && { wide: 520 })}
      onClose={() => props.onAnswer(false)}
    >
      {/* The keyboard reaches a list, to scroll it. */}
      <div ref={said} className={css[lines ? 'list' : 'message']} {...(lines && { tabIndex: 0 })}>
        {message}
        {lines && <Lines lines={lines} onLeave={() => props.onAnswer(false)} />}
      </div>
      <Answers yes={yes} no={no} isDanger={isDanger} first={isDanger ? 'no' : 'yes'} onAnswer={props.onAnswer} />
    </Box>
  );
}
