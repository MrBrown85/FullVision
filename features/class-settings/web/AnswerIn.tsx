import { useState } from 'react';
import type { ReflectQuestion } from '../../../data-api/reflectQuestions.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { moved, pressed, put } from '../model/previewAnswers.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import parts from './Parts.module.css';
import css from './QuestionView.module.css';

interface Props {
  readonly question: ReflectQuestion;
  readonly answer: readonly string[];
  readonly onAnswer: (answer: readonly string[]) => void;
}

/** A question a student answers, with somewhere to answer it. */
export function AnswerIn({ number, ...props }: Props & { readonly number: number }) {
  const { kind, words, subtitle, isRequired } = props.question;
  const heads = kind === 'section' ? words : `${number}. ${words}`;
  return (
    <div className={css['view']} role="group" aria-label={heads}>
      <strong className={kind === 'section' ? css['heading'] : undefined}>
        {heads}
        {isRequired && kind !== 'section' && <span aria-label={REFLECT_LABELS.required}> *</span>}
      </strong>
      {subtitle && <span className={parts['hint']}>{subtitle}</span>}
      <Ways {...props} />
    </div>
  );
}

function Ways(props: Props) {
  const { question, answer, onAnswer } = props;
  const { kind, words, isLong, isDropDown, isMultiple } = question;
  const typed = { className: parts['input'], 'aria-label': words, value: answer[0] ?? '' };
  if (kind === 'date') return <input type="date" {...typed} onChange={event => onAnswer([event.target.value])} />;
  if (kind === 'text' && isLong)
    return <textarea rows={4} {...typed} onChange={event => onAnswer([event.target.value])} />;
  if (kind === 'text') return <input {...typed} onChange={event => onAnswer([event.target.value])} />;
  if (kind === 'rating') return <Steps {...props} />;
  if (kind === 'likert') return <Grid {...props} />;
  if (kind === 'ranking') return <Order {...props} />;
  if (kind !== 'choice') return null;
  return isDropDown && !isMultiple ? <Menu {...props} /> : <Options {...props} />;
}

/** The box for an Other. `answer`'s last is what is typed in it. */
const Other = (props: { readonly text: string; readonly onType: (text: string) => void }) => (
  <input
    className={parts['input']}
    aria-label={REFLECT_LABELS.yourOther}
    maxLength={60}
    value={props.text}
    onChange={event => props.onType(event.target.value)}
  />
);

function Options({ question, answer, onAnswer }: Props) {
  const { words, choices, hasOther, isMultiple } = question;
  const [isOther, setIsOther] = useState(false);
  const own = answer.find(each => !choices.includes(each)) ?? '';
  const listed = answer.filter(each => choices.includes(each));
  const option = (name: string, isOn: boolean, onPress: () => void) => (
    <label key={name} className={css['option']}>
      <input type={isMultiple ? 'checkbox' : 'radio'} name={`try-${words}`} checked={isOn} onChange={onPress} />
      {name}
    </label>
  );
  return (
    <div className={css['options']}>
      {choices.map(choice =>
        option(choice, listed.includes(choice), () => {
          if (!isMultiple) setIsOther(false);
          onAnswer([...pressed(listed, choice, isMultiple), ...(isMultiple && own ? [own] : [])]);
        }),
      )}
      {hasOther &&
        option(REFLECT_LABELS.other, isOther, () => {
          setIsOther(!isMultiple || !isOther);
          onAnswer(isMultiple ? listed : []);
        })}
      {isOther && <Other text={own} onType={text => onAnswer([...(isMultiple ? listed : []), text])} />}
    </div>
  );
}

const OTHER = '__other__';
function Menu({ question, answer, onAnswer }: Props) {
  const { words, choices, hasOther } = question;
  const [isOther, setIsOther] = useState(false);
  const choose = (to: string) => {
    setIsOther(to === OTHER);
    onAnswer(to === OTHER ? [] : [to]);
  };
  return (
    <>
      <Picker
        label={words}
        placeholder={REFLECT_LABELS.chooseOne}
        choices={[...choices, ...(hasOther ? [OTHER] : [])].map(id => ({
          id,
          name: id === OTHER ? REFLECT_LABELS.other : id,
        }))}
        chosen={isOther ? OTHER : (answer[0] ?? '')}
        onChoose={choose}
      />
      {isOther && <Other text={answer[0] ?? ''} onType={text => onAnswer([text])} />}
    </>
  );
}

const Steps = ({ question: { levels, low, high }, answer, onAnswer }: Props) => (
  <span className={css['steps']}>
    {low}
    {Array.from({ length: levels }, (_, at) => String(at + 1)).map(step => (
      <button
        key={step}
        type="button"
        className={parts['chip']}
        aria-pressed={answer[0] === step}
        onClick={() => onAnswer([step])}
      >
        {step}
      </button>
    ))}
    {high}
  </span>
);

const Grid = ({ question: { statements, columns }, answer, onAnswer }: Props) => (
  <table className={css['grid']}>
    <thead>
      <tr>
        <td aria-hidden="true" />
        {columns.map(column => (
          <th key={column} scope="col">
            {column}
          </th>
        ))}
      </tr>
    </thead>
    <tbody>
      {statements.map((statement, at) => (
        <tr key={statement}>
          <th scope="row">{statement}</th>
          {columns.map(column => (
            <td key={column}>
              <input
                type="radio"
                name={`try-${statement}`}
                aria-label={`${statement}: ${column}`}
                checked={answer[at] === column}
                onChange={() => onAnswer(put(answer, at, column))}
              />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

function Order({ question: { choices }, answer, onAnswer }: Props) {
  const items = answer.length ? answer : choices;
  return (
    <ol className={css['options']}>
      {items.map((item, at) => (
        <li key={item} className={css['option']}>
          {([-1, 1] as const).map(by => (
            <button
              key={by}
              type="button"
              className={parts['chip']}
              aria-label={`Move ${item} ${by < 0 ? 'up' : 'down'}`}
              disabled={items[at + by] === undefined}
              onClick={() => onAnswer(moved(items, at, by))}
            >
              {by < 0 ? '↑' : '↓'}
            </button>
          ))}
          {item}
        </li>
      ))}
    </ol>
  );
}
