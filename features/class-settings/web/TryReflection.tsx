import { useState } from 'react';
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import type { Answers } from '../model/previewAnswers.ts';
import { firstMissing } from '../model/previewAnswers.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import { AnswerIn } from './AnswerIn.tsx';
import parts from './Parts.module.css';
import css from './QuestionView.module.css';

/** The draft as a student has it, to answer. Submit Reflection sends nothing, and what was answered goes with the box. */
export function TryReflection(props: {
  readonly title: string;
  readonly about: string;
  readonly questions: readonly ReflectQuestion[];
  readonly onClose: () => void;
}) {
  const { title, about, questions, onClose } = props;
  const [answers, setAnswers] = useState<Answers>(new Map());
  const [isStopped, setIsStopped] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const submit = () => {
    const missing = firstMissing(questions, answers);
    setIsStopped(missing >= 0);
    setIsDone(missing < 0);
    if (missing >= 0)
      document.querySelector<HTMLElement>(`[data-asked="${missing}"] :is(input, textarea, select, button)`)?.focus();
  };
  return (
    <Box title={title || REFLECT_LABELS.previewAs} wide={520} onClose={onClose}>
      {isDone ? (
        <div role="status">
          <p className={css['heading']}>{REFLECT_LABELS.submitted}</p>
          <p>{REFLECT_LABELS.nothingSent}</p>
        </div>
      ) : (
        <>
          <p className={parts['hint']}>{REFLECT_LABELS.isPreview}</p>
          {about && <p>{about}</p>}
          <Asked questions={questions} answers={answers} onChange={setAnswers} />
          {isStopped && <p role="alert">{REFLECT_LABELS.answerStarred}</p>}
        </>
      )}
      <Foot>
        <button type="button" className={parts[isDone ? 'main' : 'outline']} onClick={onClose}>
          {REFLECT_LABELS.closePreview}
        </button>
        {!isDone && (
          <button type="button" className={parts['main']} onClick={submit}>
            {REFLECT_LABELS.submit}
          </button>
        )}
      </Foot>
    </Box>
  );
}

const Asked = (props: {
  readonly questions: readonly ReflectQuestion[];
  readonly answers: Answers;
  readonly onChange: (answers: Answers) => void;
}) => (
  <ol className={css['list']}>
    {props.questions.map((question, at) => (
      <li key={question.id || at} data-asked={at}>
        <AnswerIn
          question={question}
          number={props.questions.slice(0, at + 1).filter(({ kind }) => kind !== 'section').length}
          answer={props.answers.get(at) ?? []}
          onAnswer={answer => props.onChange(new Map(props.answers).set(at, answer))}
        />
      </li>
    ))}
  </ol>
);
