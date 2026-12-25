import type { LevelNumber } from '../../../data-api/marks.ts';
import { isRepeatPress } from '../../../ui/isRepeatPress.ts';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { LEVELS } from '../model/answers.ts';
import css from './Levels.module.css';

/** The four levels to press. A saved one is filled. One only suggested has a dashed edge, and says so, so it is never
    taken for a grade. */
export function Levels(props: {
  /** "Interpreting Data for Ava Lee". */
  readonly label: string;
  /** 0 for none. */
  readonly on: number;
  /** "Proficient +", where the one it is on says more than its name. */
  readonly words?: string;
  readonly isSaved: boolean;
  /** Assess Question goes to it. */
  readonly isAsked?: boolean;
  readonly levels?: readonly { readonly level: LevelNumber; readonly name: string }[];
  readonly onPick: (level: LevelNumber) => void;
}) {
  const { on, words, isSaved, levels = LEVELS } = props;
  return (
    <div role="group" aria-label={props.label} className={css['levels']}>
      {levels.map(({ level, name }, at) => {
        const isOn = level === on;
        const says = isOn && !isSaved ? SHARED.suggested : undefined;
        return (
          <button
            key={level}
            type="button"
            aria-pressed={isOn && isSaved}
            title={says}
            data-level={isOn ? level : undefined}
            data-on={isOn ? (isSaved ? 'saved' : 'suggested') : undefined}
            data-assess={(props.isAsked && at === 0) || undefined}
            onClick={event => !isRepeatPress(event) && props.onPick(level)}
          >
            {(isOn && words) || name}
            {says && <span className={css['said']}>, {says}</span>}
          </button>
        );
      })}
    </div>
  );
}
