import { useState } from 'react';
import { commentOnAnswer, giveAnswerLevel } from '../../../data-api/quizGrading.ts';
import type { RowStudent } from '../../../data-api/quizQuestions.ts';
import { giveRowPoints } from '../../../data-api/quizQuestions.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { NO_NOTE } from '../model/answers.ts';
import { LABELS } from '../model/labels.ts';
import { answerLevelAfter } from '../model/presses.ts';
import { fixedPoints } from '../model/questions.ts';
import css from './AnswerRow.module.css';
import { Levels } from './Levels.tsx';
import links from './Links.module.css';
import { NoteBox } from './NoteBox.tsx';
import { PointsBox } from './PointsBox.tsx';
import type { RowOf } from './RowParts.tsx';
import { CountAsRight, Name, rowAt } from './RowParts.tsx';
import { Sign } from './Sign.tsx';

/** An answer only one student gave: theirs, with its points or level, and a comment. */
export function OnceRow(props: RowOf) {
  const { grading, question, row } = props;
  const [student] = row.who;
  if (!student) return null;
  const { number, isByLevel, worth } = question;
  const name = student.otherTry ? `${student.name}, Try ${student.otherTry}` : student.name;
  const of = { ...props, student, name };
  return (
    <li className={css['once']}>
      <Sign result={row.result} level={student.level} />
      <Name grading={grading} id={student.id}>
        {name}
      </Name>
      {!isByLevel && !fixedPoints(question) && (
        <PointsBox
          label={`Points for ${name} on Question ${number}`}
          number={number}
          points={row.points}
          worth={worth}
          onGive={points => void grading.act(() => giveRowPoints(rowAt(props), points)).catch(reportError)}
        />
      )}
      <div className={css['said']}>
        <p>{row.words}</p>
        {row.canCount && <CountAsRight {...props} />}
        {isByLevel && student.hasAnswer && row.result !== 'out' && <Level {...of} />}
        <Comment {...of} />
      </div>
    </li>
  );
}

interface Of extends RowOf {
  readonly student: RowStudent;
  /** With the try it is on, where it isn't the one read first. */
  readonly name: string;
}

const answerAt = ({ grading, question, student }: Of) => ({
  ...grading,
  attemptId: student.attemptId,
  questionId: question.id,
});

function Level(props: Of) {
  const { grading, question, student, name } = props;
  const said = question.descriptors[student.level - 1];
  return (
    <>
      <Levels
        label={`Level for ${name} on Question ${question.number}`}
        on={student.level}
        isSaved
        onPick={to =>
          void grading
            .act(() => giveAnswerLevel(answerAt(props), answerLevelAfter(student.level, to)))
            .catch(reportError)
        }
      />
      {said && <p>{said}</p>}
    </>
  );
}

function Comment(props: Of) {
  const { grading, question, student, name } = props;
  const [isNoting, setIsNoting] = useState(false);
  const hasNote = isNoting || student.note.text !== '';
  const words = hasNote ? LABELS.removeComment : LABELS.addComment;
  const press = () => {
    setIsNoting(!hasNote);
    if (hasNote) grading.act(() => commentOnAnswer(answerAt(props), NO_NOTE)).catch(reportError);
  };
  return (
    <>
      {hasNote && (
        <NoteBox
          label={`Comment for ${student.first} on Question ${question.number}`}
          note={student.note}
          isFirst={isNoting && !student.note.text}
          onSave={note => void grading.act(() => commentOnAnswer(answerAt(props), note)).catch(reportError)}
        />
      )}
      <button
        type="button"
        className={links['link']}
        aria-label={`${words} for ${name} on Question ${question.number}`}
        onClick={press}
      >
        <Icon name={hasNote ? 'close' : 'observe'} />
        {words}
      </button>
    </>
  );
}
