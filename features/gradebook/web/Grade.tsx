import type { Shown } from '../../../data-api/grades.ts';
import css from './Grade.module.css';

/** A grade beside a name: a line for each one the class shows, or the level's word under it. */
export function Grade({ grades, word }: { readonly grades: readonly Shown[]; readonly word: string }) {
  if (!grades.length) return <span className={css['grade']}>—</span>;
  return (
    <span className={css['grade']}>
      {grades.map(({ text, level }) => (
        <span key={text} data-level={level}>
          {text}
        </span>
      ))}
      {word && (
        <span className={css['word']} data-level={grades[0]?.level}>
          {word}
        </span>
      )}
    </span>
  );
}
