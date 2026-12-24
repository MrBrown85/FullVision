import type { KeyboardEvent } from 'react';
import type { MadeChoice } from '../../../../data-api/quizMade.ts';
import { newChoice } from '../../../../data-api/quizMade.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { FEWEST, MOST, withMultiple, withoutChoice, withRight } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import links from '../Links.module.css';
import type { EditorOf } from './parts.tsx';
import { Add, Choose, Named, Problem, problemAt, Remove } from './parts.tsx';
import css from './parts.module.css';

/** A Choice: its choices, each marked right or not. */
export function ChoiceEdit(props: EditorOf) {
  const { question, isLocked, problems, onChange } = props;
  const { choices, isMultiple } = question;
  const mayAdd = !isLocked && choices.length < MOST.choices;
  const add = () => onChange({ ...question, choices: [...choices, newChoice()] });
  const [wrong, unpicked] = [problemAt(problems, 'choices'), problemAt(problems, 'answer')];
  return (
    <Named name={LABELS.choices}>
      <Choose
        label={LABELS.rightAnswers}
        isAlone
        isOff={isLocked}
        choices={[
          { id: 'one', name: LABELS.single },
          { id: 'many', name: LABELS.multiple },
        ]}
        chosen={isMultiple ? 'many' : 'one'}
        onChoose={id => onChange(withMultiple(question, id === 'many'))}
      />
      <ul className={css['list']}>
        {choices.map((choice, at) => (
          <Row
            key={choice.id}
            of={props}
            choice={choice}
            at={at}
            isUnpicked={Boolean(unpicked) && at === 0}
            onNext={box => (at < choices.length - 1 ? focusChoice(box, at + 1) : mayAdd && add())}
          />
        ))}
      </ul>
      {mayAdd && <Add onPress={add}>{LABELS.addChoice}</Add>}
      <Problem>{wrong}</Problem>
      <Problem>{unpicked}</Problem>
    </Named>
  );
}

function Row(props: {
  readonly of: EditorOf;
  readonly choice: MadeChoice;
  readonly at: number;
  readonly isUnpicked: boolean;
  /** Enter goes on to the next choice, or adds one. */
  readonly onNext: (box: HTMLInputElement) => void;
}) {
  const { of, choice, at, onNext } = props;
  const { question, isLocked, problems, onChange } = of;
  const { choices, isMultiple, right } = question;
  const { id, text } = choice;
  const [letter, isRight] = [String.fromCharCode(65 + at), right.includes(id)];
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onNext(event.currentTarget);
  };
  const type = (to: string) =>
    onChange({ ...question, choices: choices.map(each => (each.id === id ? { id, text: to } : each)) });
  return (
    <li className={css['item']}>
      <Key
        name={text.trim() || `Choice ${letter}`}
        isRight={isRight}
        isMultiple={isMultiple}
        isWrong={props.isUnpicked}
        onPress={() => onChange(withRight(question, id))}
      />
      <span className={css['letter']}>{letter}</span>
      <input
        className={css['input']}
        aria-label={`Choice ${letter}`}
        aria-invalid={Boolean(problemAt(problems, 'choices') && !text.trim())}
        maxLength={MOST.choice}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- a choice just added is there to be typed in
        autoFocus={at >= FEWEST && !text}
        value={text}
        onChange={({ target }) => type(target.value)}
        onKeyDown={onKeyDown}
      />
      {isRight && <span className={links['tag']}>{LABELS.right}</span>}
      <Remove
        label={`Remove choice ${letter}`}
        isOff={isLocked || choices.length <= FEWEST}
        onPress={() => onChange(withoutChoice(question, id))}
      />
    </li>
  );
}

const Key = (props: {
  readonly name: string;
  readonly isRight: boolean;
  readonly isMultiple: boolean;
  readonly isWrong: boolean;
  readonly onPress: () => void;
}) => (
  <button
    type="button"
    role={props.isMultiple ? 'checkbox' : 'radio'}
    aria-checked={props.isRight}
    aria-label={`Right answer: ${props.name}`}
    className={css['key']}
    data-wrong={props.isWrong || undefined}
    onClick={props.onPress}
  >
    {props.isRight && <Icon name="check" />}
  </button>
);

const focusChoice = (from: HTMLInputElement, at: number): void =>
  from.closest('ul')?.querySelectorAll('input')[at]?.focus();

export function TrueFalseEdit({ question, problems, onChange }: EditorOf) {
  const { isTrue } = question;
  const problem = problemAt(problems, 'answer');
  return (
    <div className={css['stack']} data-wrong={Boolean(problem) || undefined} tabIndex={problem ? -1 : undefined}>
      <Choose
        label={LABELS.rightAnswer}
        choices={[
          { id: 'true', name: 'True' },
          { id: 'false', name: 'False' },
          { id: 'none', name: '' },
        ].slice(0, 2)}
        chosen={isTrue === null ? 'none' : isTrue ? 'true' : 'false'}
        onChoose={id => onChange({ ...question, isTrue: id === 'true' })}
      />
      <Problem>{problem}</Problem>
    </div>
  );
}
