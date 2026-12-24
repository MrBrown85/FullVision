import type { KeyboardEvent, PointerEvent } from 'react';
import { useRef, useState } from 'react';
import { rate } from '../model/act.ts';
import { ratingWord, STOPS } from '../model/habits.ts';
import { LABELS } from '../model/labels.ts';
import css from './HabitSlider.module.css';
import { useWriting } from './writing.ts';

/** How far the pointer goes, in pixels, before a press is a drag. */
const DRAG = 4;

/** Where a key takes the rating, or null for a key that isn't the slider's. 0 clears it. */
function keyed(key: string, rating: number): number | null {
  if (key === 'ArrowLeft' || key === 'ArrowDown') return Math.max(1, rating - 1);
  if (key === 'ArrowRight' || key === 'ArrowUp') return Math.min(STOPS, rating + 1);
  if (key === 'Home') return 1;
  if (key === 'End') return STOPS;
  if (key === 'Delete' || key === 'Backspace') return 0;
  return /^[1-4]$/.test(key) ? Number(key) : null;
}

/** A press goes to the nearest stop, and one on the stop already chosen clears it. A drag is saved where it is let go. */
function useDragged(rating: number, onRate: (rating: number) => void) {
  const from = useRef<{ readonly x: number; isDrag: boolean } | null>(null);
  const [dragged, setDragged] = useState<number | null>(null);
  const stopAt = ({ currentTarget, clientX }: PointerEvent): number => {
    const { left, width } = currentTarget.getBoundingClientRect();
    return Math.max(1, Math.min(STOPS, Math.ceil(((clientX - left) / width) * STOPS)));
  };
  const down = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    from.current = { x: event.clientX, isDrag: false };
  };
  const move = (event: PointerEvent) => {
    if (!from.current) return;
    from.current.isDrag ||= Math.abs(event.clientX - from.current.x) >= DRAG;
    if (from.current.isDrag) setDragged(stopAt(event));
  };
  const end = () => {
    from.current = null;
    setDragged(null);
  };
  const up = (event: PointerEvent) => {
    if (!from.current) return;
    const { isDrag } = from.current;
    end();
    const stop = stopAt(event);
    if (stop !== rating) onRate(stop);
    else if (!isDrag) onRate(0);
  };
  const handlers = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: end };
  return { shown: dragged ?? rating, handlers };
}

/** One habit's rating, Rarely to Consistently. */
export function HabitSlider(props: { readonly habit: string; readonly name: string; readonly rating: number }) {
  const { habit, name, rating } = props;
  const { desk } = useWriting();
  const onRate = (next: number) => rate(desk, habit, next);
  const { shown, handlers } = useDragged(rating, onRate);
  const press = (event: KeyboardEvent) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const next = keyed(event.key, rating);
    if (next === null) return;
    event.preventDefault();
    if (next !== rating) onRate(next);
  };
  return (
    <div
      className={css['slider']}
      role="slider"
      tabIndex={0}
      aria-label={name}
      aria-valuemin={1}
      aria-valuemax={STOPS}
      aria-valuenow={shown || undefined}
      aria-valuetext={shown ? ratingWord(shown) : LABELS.notRated}
      onKeyDown={press}
      {...handlers}
    >
      {Array.from({ length: STOPS }, (_, i) => (
        <span key={i} className={css['stop']} data-on={i < shown || undefined} />
      ))}
    </div>
  );
}
