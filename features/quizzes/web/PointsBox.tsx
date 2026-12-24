import { quizPointsStepped, quizPointsTyped } from '../../../data-api/quizGrading.ts';
import { LABELS } from '../model/labels.ts';
import css from './PointsBox.module.css';
import { TypedBox } from './TypedBox.tsx';

/** On to the first box still empty, once this one has saved. */
function toNextEmpty(box: HTMLInputElement): void {
  // On this question first, then on the page.
  const next = [box.closest('section'), box.closest('[data-column]')]
    .flatMap(place => [...(place?.querySelectorAll<HTMLInputElement>('[data-points] input[data-dashed]') ?? [])])
    .find(each => each !== box);
  setTimeout(() => next?.focus());
}

/** Points for an answer, by half a point or typed. Dashed until it has some. */
export function PointsBox(props: {
  /** "Points for Question 3, Ava Lee". */
  readonly label: string;
  /** The question's number, which names the − and +. */
  readonly number: number;
  readonly points: number | null;
  readonly worth: number;
  readonly isAsked?: boolean;
  /** Null takes them away. */
  readonly onGive: (points: number | null) => void;
}) {
  const { points, worth, number, onGive } = props;
  const text = points === null ? '' : String(points);
  const step = (by: 1 | -1) => onGive(quizPointsStepped(text, worth, by));
  const save = (typed: string) => {
    const to = quizPointsTyped(typed, worth);
    if (to.isNumber && to.points !== points) onGive(to.points);
  };
  const button = (sign: string, words: string, by: 1 | -1, isOff: boolean) => (
    <button
      type="button"
      className={css['step']}
      aria-label={`${words} for Question ${number}`}
      disabled={isOff}
      onClick={() => step(by)}
    >
      {sign}
    </button>
  );
  return (
    <span role="group" aria-label={props.label} className={css['points']} data-points>
      {button('−', LABELS.halfLess, -1, points !== null && points <= 0)}
      <TypedBox
        className={css['box']}
        label={props.label}
        text={text}
        isDashed={points === null}
        isAsked={props.isAsked ?? false}
        onSave={save}
        onEnter={toNextEmpty}
      />
      <span className={css['worth']}>/ {worth}</span>
      {button('+', LABELS.halfMore, 1, points !== null && points >= worth)}
    </span>
  );
}
