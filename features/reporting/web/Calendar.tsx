import { useEffect, useRef, useState } from 'react';
import type { Month } from '../model/deadline.ts';
import { dayNamed, deadlineDays, deadlineOf, monthShown, pickDeadline } from '../model/deadline.ts';
import { pickBy } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import css from './Calendar.module.css';
import { useWriting } from './writing.ts';

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** The days an IE's deadline may be. Its keys never change the student. */
export function Calendar({ onClose }: { readonly onClose: () => void }) {
  const { desk } = useWriting();
  const { classId } = desk.place;
  const { first, last } = deadlineDays(classId);
  const picked = deadlineOf(desk);
  const [shown, setShown] = useState((picked || first).slice(0, 7));
  const month = monthShown(classId, shown);
  const box = useOpen(onClose);
  const pick = (day: string) => {
    pickDeadline(desk, day);
    onClose();
  };
  const turn = (to: string, name: string, words: string) => (
    <button
      type="button"
      className={css['turn']}
      aria-label={name}
      title={name}
      disabled={!to}
      onClick={() => setShown(to)}
    >
      {words}
    </button>
  );
  return (
    <div ref={box} role="group" aria-label={LABELS.calendar} tabIndex={-1} className={css['calendar']}>
      <div className={css['top']}>
        <strong aria-live="polite">{month.name}</strong>
        {turn(month.before, LABELS.monthBefore, '‹')}
        {turn(month.after, LABELS.monthAfter, '›')}
      </div>
      <Days month={month} picked={picked} onPick={pick} />
      <p className={css['note']}>{pickBy(dayNamed(last))}</p>
    </div>
  );
}

function Days(props: { readonly month: Month; readonly picked: string; readonly onPick: (day: string) => void }) {
  return (
    <>
      <div className={css['days']} aria-hidden="true">
        {WEEK.map((day, i) => (
          <span key={i}>{day}</span>
        ))}
      </div>
      <div className={css['days']}>
        {Array.from({ length: props.month.blanks }, (_, i) => (
          <span key={i} />
        ))}
        {props.month.days.map(({ day, number, isOff }) => (
          <button
            key={day}
            type="button"
            className={css['day']}
            aria-label={dayNamed(day)}
            aria-pressed={day === props.picked}
            disabled={isOff}
            onClick={() => props.onPick(day)}
          >
            {number}
          </button>
        ))}
      </div>
    </>
  );
}

/** Takes the keyboard, on the day picked or the first there is. Escape or a press outside closes it. */
function useOpen(onClose: () => void) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const opened = box.current;
    if (!opened) return undefined;
    const day = opened.querySelector<HTMLElement>('[aria-pressed="true"], [aria-pressed]:enabled');
    (day ?? opened).focus();
    const press = ({ target }: PointerEvent) => {
      if (target instanceof Node && !opened.contains(target)) close.current();
    };
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') event.preventDefault();
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close.current();
    };
    document.addEventListener('pointerdown', press, true);
    document.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', press, true);
      document.removeEventListener('keydown', key, true);
    };
  }, []);
  return box;
}
