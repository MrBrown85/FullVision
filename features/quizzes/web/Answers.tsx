import { useState } from 'react';
import type { AnswerAt } from '../../../data-api/quizGrading.ts';
import { changeAnswer, commentOnAnswer, giveAnswerLevel, giveAnswerPoints } from '../../../data-api/quizGrading.ts';
import type { QuizAnswer } from '../../../data-api/quizMarks.ts';
import type { QuizStudent } from '../../../data-api/quizzes.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { fixWords, namesOn, NO_NOTE, overWords, saidWords } from '../model/answers.ts';
import { LABELS } from '../model/labels.ts';
import { answerLevelAfter } from '../model/presses.ts';
import css from './Answers.module.css';
import { Levels } from './Levels.tsx';
import links from './Links.module.css';
import { NoteBox } from './NoteBox.tsx';
import { PointsBox } from './PointsBox.tsx';
import { Sign } from './Sign.tsx';
import type { Grading } from './useGrading.ts';

interface Of {
  readonly grading: Grading;
  readonly student: QuizStudent;
}

/** What the student answered, in the order the teacher wrote the questions. */
export function Answers(props: Of & { readonly answers: readonly QuizAnswer[] }) {
  return (
    <ol className={css['answers']} aria-label={LABELS.answers}>
      {props.answers.map(answer => (
        <Answer key={answer.id} grading={props.grading} student={props.student} answer={answer} />
      ))}
    </ol>
  );
}

function Answer({ grading, student, answer }: Of & { readonly answer: QuizAnswer }) {
  const { id, number, prompt, mark, work, fix } = answer;
  const [isEditing, setIsEditing] = useState(false);
  const [isNoting, setIsNoting] = useState(false);
  // Nothing is right or wrong on a Complete/Incomplete quiz.
  const isMarked = grading.quiz.scoring !== 'complete';
  const at = { ...grading, attemptId: work.attemptId, questionId: id };
  const names = namesOn(number, student.name, student.first);
  const hasNote = isNoting || work.note.text !== '';
  const over = overWords(answer);
  return (
    <li className={css['answer']} tabIndex={-1} data-question={id} data-open={isEditing || undefined}>
      {isMarked && <Sign result={mark.result} level={mark.level} />}
      <div className={css['words']}>
        <div className={css['line']}>
          <p>
            <b>Question {number}</b> {prompt}
          </p>
          {isMarked && <Figure answer={answer} pointsBack={grading.quiz.pointsBack} />}
        </div>
        <p className={css['said']}>{saidWords(answer, isMarked)}</p>
        {isMarked && mark.rightAnswer && (
          <p>
            <b>{LABELS.rightAnswer}</b> {mark.rightAnswer}
          </p>
        )}
        {work.isBeforeChange && <span className={links['tag']}>{LABELS.changedBefore}</span>}
        {fix && <Fix fix={fix} />}
        {isMarked && <ByHand grading={grading} at={at} answer={answer} names={names} isEditing={isEditing} />}
        {isMarked && over && <p>{over}</p>}
        {hasNote && (
          <NoteBox
            label={names.commentBox}
            note={work.note}
            isFirst={isNoting && !work.note.text}
            onSave={note => void grading.act(() => commentOnAnswer(at, note)).catch(reportError)}
          />
        )}
        <Tools
          {...{ grading, at, answer, names, isMarked, hasNote, isEditing }}
          onEdit={() => setIsEditing(!isEditing)}
          onNote={setIsNoting}
        />
      </div>
    </li>
  );
}

type Names = ReturnType<typeof namesOn>;

/** Its points or level, how a fix went, or why it has neither. */
function Figure(props: { readonly answer: QuizAnswer; readonly pointsBack: Grading['quiz']['pointsBack'] }) {
  const { mark } = props.answer;
  const { result, points, level, levelName, isFullPoints } = mark;
  const fix = fixWords(props.answer, props.pointsBack);
  if (result === 'waiting')
    return (
      <span className={links['tag']} data-to-do>
        {LABELS.toAssess}
      </span>
    );
  if (result === 'level')
    return (
      <span className={links['tag']} data-level={level}>
        {levelName}
      </span>
    );
  return (
    <span className={css['figure']}>
      {fix && <span className={links['tag']}>{fix}</span>}
      {isFullPoints && <span className={links['tag']}>{LABELS.fullPointsForAll}</span>}
      {result === 'out' ? <span className={links['tag']}>Doesn’t Count</span> : points}
    </span>
  );
}

const Fix = ({ fix }: { readonly fix: NonNullable<QuizAnswer['fix']> }) => (
  <div className={css['fix']}>
    <p>
      <b>{LABELS.fixedTo}</b> <span data-result={fix.result}>{fix.said || LABELS.noAnswer}</span>
    </p>
    {fix.why && (
      <p>
        <b>{LABELS.whatWentWrong}</b> {fix.why}
      </p>
    )}
  </div>
);

interface HandOf {
  readonly grading: Grading;
  readonly at: AnswerAt;
  readonly answer: QuizAnswer;
  readonly names: Names;
}

/** The level only the teacher can give, and what it means. */
function ByLevel({ grading, at, answer, names }: HandOf) {
  const { mark, work } = answer;
  const said = work.descriptors[mark.level - 1];
  return (
    <div className={css['level']}>
      <Levels
        label={names.level}
        on={mark.level}
        isSaved
        isAsked={mark.result === 'waiting'}
        onPick={to => void grading.act(() => giveAnswerLevel(at, answerLevelAfter(mark.level, to))).catch(reportError)}
      />
      {said && <p>{said}</p>}
    </div>
  );
}

/** The points or the level only the teacher can give, or points of the student's own in place of the key's. */
function ByHand(props: HandOf & { readonly isEditing: boolean }) {
  const { grading, at, answer, names } = props;
  const { act } = grading;
  const { mark, work, number } = answer;
  const isWaiting = mark.result === 'waiting';
  const save = (doing: () => Promise<void>) => void act(doing).catch(reportError);
  if (work.takes === 'level') return <ByLevel {...props} />;
  const isOwn = work.isChanged || props.isEditing;
  if (work.takes !== 'points' && !isOwn) return null;
  const give = (points: number | null) =>
    save(() => (isOwn ? changeAnswer(at, points === null ? 'key' : 'changed', points) : giveAnswerPoints(at, points)));
  return (
    <div className={css['hand']}>
      {LABELS.points}
      <PointsBox
        label={names.points}
        number={number}
        points={work.given}
        worth={work.worth}
        isAsked={isWaiting}
        onGive={give}
      />
      {work.isChanged && (
        <button
          type="button"
          className={links['link']}
          aria-label={names.backToKey}
          onClick={() => save(() => changeAnswer(at, 'key'))}
        >
          <Icon name="undo" />
          {LABELS.backToKey}
        </button>
      )}
    </div>
  );
}

/** What can be done to it. With a mouse they show on the one pointed at, or with the keyboard in it. */
function Tools(
  props: HandOf & {
    readonly isMarked: boolean;
    readonly hasNote: boolean;
    readonly isEditing: boolean;
    readonly onEdit: () => void;
    readonly onNote: (isOpen: boolean) => void;
  },
) {
  const { grading, at, names, isMarked, hasNote, isEditing } = props;
  const { mark, work, number } = props.answer;
  const isOut = mark.result === 'out';
  const note = () => {
    props.onNote(!hasNote);
    if (hasNote) grading.act(() => commentOnAnswer(at, NO_NOTE)).catch(reportError);
  };
  const count = () => void grading.act(() => changeAnswer(at, isOut ? 'key' : 'out')).catch(reportError);
  return (
    <div className={css['tools']} data-note={hasNote || undefined}>
      <button type="button" className={links['link']} aria-label={names.comment(hasNote)} onClick={note}>
        <Icon name={hasNote ? 'close' : 'observe'} />
        {hasNote ? LABELS.removeComment : LABELS.addComment}
      </button>
      {isMarked && work.canChange && (
        <button
          type="button"
          className={links['link']}
          aria-expanded={isEditing}
          aria-label={names.changePoints(isEditing)}
          onClick={props.onEdit}
        >
          <Icon name={isEditing ? 'check' : 'edit'} />
          {isEditing ? LABELS.done : LABELS.changePoints}
        </button>
      )}
      {isMarked && work.canLeaveOut && (
        <button
          type="button"
          className={links['link']}
          aria-label={`${names.count(isOut)} on Question ${number}`}
          onClick={count}
        >
          <Icon name="excused" />
          {names.count(isOut)}
        </button>
      )}
    </div>
  );
}
