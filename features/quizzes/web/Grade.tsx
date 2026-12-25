import type { LevelNumber } from '../../../data-api/marks.ts';
import { giveRowLevel } from '../../../data-api/marking.ts';
import { toRowId } from '../../../data-api/ids.ts';
import { LAST_STEP, stepOf, stepRead, updateStudent } from '../../../data-api/quizConfirm.ts';
import type { QuizLevel, QuizPlace } from '../../../data-api/quizTries.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { typeComplete } from '../../../data-api/typed.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { LEVELS } from '../model/answers.ts';
import { ownUpdateWords } from '../model/asks.ts';
import { LABELS } from '../model/labels.ts';
import css from './Grade.module.css';
import { Levels } from './Levels.tsx';
import links from './Links.module.css';
import { ScoreBox } from './ScoreBox.tsx';
import type { Grading } from './useGrading.ts';

interface Of {
  readonly grading: Grading;
  readonly student: QuizStudent;
}

/** What the answers come to: saved, or only suggested. Each press saves at once. */
export function Grade(props: Of & { readonly onAssess: (id: string) => void }) {
  const { grading, student } = props;
  const { quiz, plan, classId, assessmentId, act } = grading;
  const update = ownUpdateWords(plan, student, quiz.scoring);
  const assess = (place: QuizPlace | null) =>
    place && (
      <button type="button" className={css['assess']} onClick={() => props.onAssess(place.id)}>
        <Icon name="arrowDown" />
        Assess Question {place.number}
      </button>
    );
  return (
    <div className={css['grade']}>
      {student.levels.map(level => (
        <div key={level.id} className={css['line']}>
          <span className={css['name']}>{level.name}</span>
          {level.state === 'waiting' ? (
            assess(level.waitsOn)
          ) : (
            <Level grading={grading} student={student} level={level} />
          )}
        </div>
      ))}
      {quiz.scoring !== 'levels' && (
        <div className={css['line']}>
          <span className={css['name']}>{LABELS.score}</span>
          {student.complete && <Complete grading={grading} student={student} />}
          {student.score && (
            <div className={css['score']}>
              <ScoreBox grading={grading} student={student} score={student.score} />
              {student.score.saved === null && assess(student.toAssess)}
            </div>
          )}
        </div>
      )}
      {update && (
        <button
          type="button"
          className={css['update']}
          onClick={() => void act(() => updateStudent(classId, assessmentId, student.id, null)).catch(reportError)}
        >
          <Icon name="check" />
          {update}
        </button>
      )}
    </div>
  );
}

/** One competency: its level, what that comes from, and what it would be now. */
function Level({ grading, student, level }: Of & { readonly level: QuizLevel }) {
  const { classId, assessmentId, act, plan, steps } = grading;
  const { id, saved, suggested, name, evidence } = level;
  const at = steps.find(each => each.studentId === student.id && each.competencyId === id)?.at;
  const stepped = !saved && suggested && at !== undefined ? stepRead(at) : null;
  const shown = saved ?? stepped ?? suggested;
  const move = plan.moves.find(each => each.studentId === student.id && each.competencyId === id);
  const pick = (to: LevelNumber) => {
    // A press on the saved level takes it away, but on one with + or − it gives the plain level.
    const isSame = saved?.level === to && saved.words === LEVELS.find(each => each.level === to)?.name;
    const next = isSame ? null : { level: to, plusMinus: 0 as const };
    const cell = { classId, assessmentId, studentId: student.id };
    act(() => giveRowLevel(cell, toRowId(id), next)).catch(reportError);
  };
  const use = () => act(() => updateStudent(classId, assessmentId, student.id, id));
  return (
    <>
      <Levels
        label={`${name} for ${student.name}`}
        on={shown?.level ?? 0}
        {...(shown && { words: shown.words })}
        isSaved={saved !== null}
        onPick={pick}
      />
      <span className={css['evidence']}>
        {level.state === 'tooFew' ? LABELS.tooFew : evidence}
        {!saved && suggested && <Steps grading={grading} student={student} level={level} at={at} />}
        {move && (
          <>
            <b>Now {move.to}</b>
            <button type="button" className={links['link']} onClick={() => void use().catch(reportError)}>
              <Icon name="check" />
              {LABELS.useIt}
            </button>
          </>
        )}
      </span>
    </>
  );
}

/** Moves a suggested level through all ten, with + and −, before Confirm. */
function Steps(props: Of & { readonly level: QuizLevel; readonly at: number | undefined }) {
  const { grading, student, level } = props;
  const plain = stepOf(level.suggested?.level ?? 0);
  const at = props.at ?? plain;
  const step = (to: number) => grading.stepTo(student.id, level.id, to === plain ? null : to);
  const label = (words: string) => `${words}, ${level.name} for ${student.name}`;
  return (
    <>
      <button
        type="button"
        className={links['link']}
        aria-label={label(LABELS.stepDown)}
        disabled={at === 0}
        onClick={() => step(at - 1)}
      >
        <Icon name="arrowDown" />
        {LABELS.stepDown}
      </button>
      <button
        type="button"
        className={links['link']}
        aria-label={label(LABELS.stepUp)}
        disabled={at === LAST_STEP}
        onClick={() => step(at + 1)}
      >
        <Icon name="arrowUp" />
        {LABELS.stepUp}
      </button>
      {props.at !== undefined && (
        <button type="button" className={links['link']} onClick={() => step(plain)}>
          <span className={css['dot']} />
          <Icon name="undo" />
          {LABELS.useSuggestion}
        </button>
      )}
    </>
  );
}

/** Each takes the colour of a level. */
const MARKS = [
  { level: 3, name: LABELS.complete },
  { level: 1, name: LABELS.incomplete },
] as const;

function Complete({ grading, student }: Of) {
  const { classId, assessmentId, act } = grading;
  const { saved = null, suggested = null } = student.complete ?? {};
  const now = saved ?? suggested;
  const pick = (level: number) => {
    const isComplete = level === 3;
    const cell = { classId, assessmentId, studentId: student.id };
    act(() => typeComplete(cell, saved === isComplete ? null : isComplete)).catch(reportError);
  };
  return (
    <Levels
      label={LABELS.mark}
      levels={MARKS}
      on={now === null ? 0 : now ? 3 : 1}
      isSaved={saved !== null}
      onPick={pick}
    />
  );
}
