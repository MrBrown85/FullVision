import { useState } from 'react';
import type { MadeShort } from '../../../../data-api/quizMade.ts';
import { testAnswer } from '../../../../data-api/quizMaking.ts';
import { Field } from '../../../../ui/Field.tsx';
import { TEST_WORDS } from '../../model/kindWords.ts';
import { MOST } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import { UNSURE } from './NumberEdit.tsx';
import css from './parts.module.css';
import type { EditorOf } from './parts.tsx';
import { Add, Choose, Named, Problem, problemAt, Remove, Spelling } from './parts.tsx';

/** A Short Answer: the answers it takes, how they are read, and what happens to any other. */
export function ShortEdit({ question, problems, onChange }: EditorOf) {
  const { short } = question;
  const [tested, setTested] = useState('');
  const change = (to: Partial<MadeShort>) => onChange({ ...question, short: { ...short, ...to } });
  return (
    <>
      <Accepted
        answers={short.answers}
        problem={problemAt(problems, 'answers')}
        onChange={answers => change({ answers })}
      />
      <Spelling spelling={short.spelling} onChange={spelling => change({ spelling })} />
      <Choose
        label={LABELS.otherAnswers}
        choices={UNSURE}
        chosen={short.others}
        onChoose={others => change({ others })}
      />
      <div className={css['fields']}>
        <Field label={LABELS.testAnswer} isOptional maxLength={MOST.answer} text={tested} onType={setTested} />
        <span role="status" className={tested.trim() && css['chip']}>
          {tested.trim() && TEST_WORDS[testAnswer(short, tested)]}
        </span>
      </div>
    </>
  );
}

function Accepted(props: {
  readonly answers: readonly string[];
  readonly problem: string | undefined;
  readonly onChange: (to: readonly string[]) => void;
}) {
  const { answers, problem, onChange } = props;
  return (
    <Named name={LABELS.acceptedAnswers}>
      <ul className={css['list']}>
        {answers.map((answer, at) => (
          <li key={at} className={css['item']}>
            <input
              className={css['input']}
              aria-label={`Accepted answer ${at + 1}`}
              aria-invalid={Boolean(problem && at === 0)}
              maxLength={MOST.answer}
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- one just added is there to be typed in
              autoFocus={at > 0 && !answer}
              value={answer}
              onChange={({ target }) => onChange(answers.map((each, place) => (place === at ? target.value : each)))}
            />
            <Remove
              label={`Remove accepted answer ${at + 1}`}
              isOff={answers.length < 2}
              onPress={() => onChange(answers.filter((_, place) => place !== at))}
            />
          </li>
        ))}
      </ul>
      {answers.length < MOST.answers && <Add onPress={() => onChange([...answers, ''])}>{LABELS.addAccepted}</Add>}
      <Problem>{problem}</Problem>
    </Named>
  );
}
