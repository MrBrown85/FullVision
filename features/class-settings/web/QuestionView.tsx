import type { ReactNode } from 'react';
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { kindOf } from '../model/builder.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import parts from './Parts.module.css';
import css from './QuestionView.module.css';

/** A question as students see it. It can't be answered here. */
export function QuestionView(props: {
  readonly question: ReflectQuestion;
  readonly number: number;
  /** Without what kind it is, as a student has it. */
  readonly isPlain?: boolean;
}) {
  const { question, number, isPlain } = props;
  const { kind, words, subtitle, isRequired } = question;
  const isHeading = kind === 'section';
  return (
    <span className={css['view']}>
      <span className={css['line']}>
        <strong className={isHeading ? css['heading'] : undefined}>
          {isHeading ? words || REFLECT_LABELS.untitledHeading : `${number}. ${words || `Question ${number}`}`}
          {isRequired && !isHeading && <span aria-label={REFLECT_LABELS.required}> *</span>}
        </strong>
        {!isHeading && !isPlain && <span className={parts['hint']}>{kindOf(question)}</span>}
      </span>
      {subtitle && <span className={parts['hint']}>{subtitle}</span>}
      <AnswerBox question={question} />
    </span>
  );
}

/** What a student would answer in. */
export function AnswerBox({ question }: { readonly question: ReflectQuestion }): ReactNode {
  const { kind, isLong, isDropDown, isMultiple, choices, hasOther } = question;
  if (kind === 'text')
    return (
      <span className={css['box']} data-long={isLong || undefined}>
        {REFLECT_LABELS.typeHere}
      </span>
    );
  if (kind === 'date') return <span className={css['box']}>{REFLECT_LABELS.pickDate}</span>;
  if (kind === 'rating') return <Steps {...question} />;
  if (kind === 'likert') return <Likert {...question} />;
  if (kind === 'ranking')
    return <Options words={choices.map((choice, at) => choice || `Item ${at + 1}`)} mark={<span>⠿</span>} />;
  if (kind !== 'choice') return null;
  if (isDropDown && !isMultiple) return <span className={css['box']}>{REFLECT_LABELS.chooseAnswer}</span>;
  const words = choices.map((choice, at) => choice || `Option ${at + 1}`);
  return (
    <Options
      words={hasOther ? [...words, REFLECT_LABELS.otherTyped] : words}
      mark={<span className={css['mark']} data-many={isMultiple || undefined} />}
    />
  );
}

const Options = ({ words, mark }: { readonly words: readonly string[]; readonly mark: ReactNode }) => (
  <span className={css['options']}>
    {words.map((each, at) => (
      <span key={`${at}|${each}`} className={css['option']}>
        {mark}
        {each}
      </span>
    ))}
  </span>
);

const Steps = ({ levels, low, high }: ReflectQuestion) => (
  <span className={css['steps']}>
    {low}
    {Array.from({ length: levels }, (_, at) => (
      <span key={at} className={css['step']}>
        {at + 1}
      </span>
    ))}
    {high}
  </span>
);

const Likert = ({ statements, columns }: ReflectQuestion) => (
  <table className={css['grid']}>
    <thead>
      <tr>
        <td aria-hidden="true" />
        {columns.map((column, at) => (
          <th key={`${at}|${column}`} scope="col">
            {column || `Column ${at + 1}`}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {statements.map((statement, at) => (
        <tr key={`${at}|${statement}`}>
          <th scope="row">{statement || `Statement ${at + 1}`}</th>
          {columns.map((column, place) => (
            <td key={`${place}|${column}`} aria-hidden="true">
              <span className={css['mark']} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

/** Every question of a reflection, numbered. */
export function QuestionViews(props: { readonly questions: readonly ReflectQuestion[]; readonly isPlain?: boolean }) {
  const { questions, isPlain = false } = props;
  return (
    <ol className={css['list']}>
      {questions.map((question, at) => (
        <li key={question.id || at}>
          <QuestionView
            question={question}
            number={questions.slice(0, at + 1).filter(({ kind }) => kind !== 'section').length}
            isPlain={isPlain}
          />
        </li>
      ))}
    </ol>
  );
}
