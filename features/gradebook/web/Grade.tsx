import type { Shown } from '../../../data-api/grades.ts';
import { inFull } from '../../../ui/inFull.ts';
import css from './Grade.module.css';

/** A grade beside a name: a line for each one the class shows, or the level's word under it. */
export function Grade(props: {
  readonly grades: readonly Shown[];
  readonly word: string;
  /** In Competencies, whose rows are taller. */
  readonly isLarge: boolean;
}) {
  const { grades, word } = props;
  const isLarge = props.isLarge || undefined;
  if (!grades.length)
    return (
      <span className={css['grade']} data-large={isLarge}>
        —
      </span>
    );
  return (
    <span className={css['grade']} data-large={isLarge}>
      {grades.map(({ text, level }) => (
        <span key={text} data-level={level} title={[text, inFull(text)].filter(Boolean).join(' · ')}>
          {text}
        </span>
      ))}
      {word && (
        <span className={css['word']} data-level={grades[0]?.level} title={word}>
          {word}
        </span>
      )}
    </span>
  );
}
