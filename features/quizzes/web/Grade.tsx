import type { Quiz, QuizLevel, QuizScore, QuizStudent } from '../../../data-api/quizzes.ts';
import { LEVEL_NAMES } from '../../../data-api/quizzes.ts';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { LevelRow } from '../../../ui/LevelRow.tsx';
import { LABELS } from '../model/labels.ts';
import css from './Grade.module.css';

/** Each takes the colour of a level. */
const COMPLETE = { level: 3, name: LABELS.complete };
const INCOMPLETE = { level: 1, name: LABELS.incomplete };

/** What the answers come to: saved, or only suggested. */
export function Grade(props: {
  readonly student: QuizStudent;
  readonly scoring: Quiz['scoring'];
  /** Goes to the answer a grade waits on. */
  readonly onAssess: (id: string) => void;
}) {
  const { name, levels, score, complete, toAssess } = props.student;
  const waiting = toAssess && (
    <button type="button" className={css['jump']} onClick={() => props.onAssess(toAssess.id)}>
      Assess Question {toAssess.number}
    </button>
  );
  if (props.scoring === 'levels')
    return (
      <div className={css['grade']}>
        {levels.map(level => (
          <div key={level.id} className={css['line']}>
            <span className={css['name']}>{level.name}</span>
            {level.state === 'waiting' ? waiting : <Levels level={level} student={name} />}
            <span>{level.state === 'tooFew' ? LABELS.tooFew : level.evidence}</span>
          </div>
        ))}
      </div>
    );
  return (
    <div className={css['grade']}>
      <div className={css['line']}>
        <span className={css['name']}>{LABELS.score}</span>
        {complete ? (
          <LevelRow
            label={`${LABELS.score} for ${name}`}
            levels={[COMPLETE, INCOMPLETE]}
            on={(complete.isComplete ? COMPLETE : INCOMPLETE).level}
            isSaved={complete.isSaved}
          />
        ) : score ? (
          <Score {...score} />
        ) : (
          waiting
        )}
      </div>
    </div>
  );
}

function Levels({ level, student }: { readonly level: QuizLevel; readonly student: string }) {
  // A saved level says its + or −.
  const levels = LEVEL_NAMES.map((name, i) => ({ level: i + 1, name: i + 1 === level.level ? level.words : name }));
  return <LevelRow label={`${level.name} for ${student}`} levels={levels} on={level.level} isSaved={level.isSaved} />;
}

function Score({ score, outOf, percent, isSaved }: QuizScore) {
  const says = isSaved ? SHARED.saved : SHARED.suggested;
  return (
    <span>
      <span className={css['score']} data-saved={isSaved} title={says}>
        {score}
      </span>{' '}
      / {outOf} · {percent}
      <span className={css['said']}>, {says}</span>
    </span>
  );
}
