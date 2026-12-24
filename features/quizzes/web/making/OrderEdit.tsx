import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { MadeChoice } from '../../../../data-api/quizMade.ts';
import { newChoice } from '../../../../data-api/quizMade.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { itemMoved } from '../../model/kindWords.ts';
import { FEWEST, MOST } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import { useGlide } from '../useGlide.ts';
import css from './parts.module.css';
import type { EditorOf } from './parts.tsx';
import { Add, Choose, Named, Problem, problemAt, Remove } from './parts.tsx';

/** Ordering: its items in the right order. */
export function OrderEdit({ question, isLocked, problems, onChange }: EditorOf) {
  const { choices } = question;
  const [heard, setHeard] = useState('');
  const list = useRef<HTMLOListElement>(null);
  useGlide(list);
  const change = (to: readonly MadeChoice[]) => onChange({ ...question, choices: to });
  const mayAdd = !isLocked && choices.length < MOST.choices;
  const isLeast = isLocked || choices.length <= FEWEST;
  const move = (at: number, by: 1 | -1) => {
    const [item, other] = [choices[at], choices[at + by]];
    if (!item || !other) return;
    flushSync(() => {
      change(choices.map(each => (each === item ? other : each === other ? item : each)));
      setHeard(itemMoved(item.text, at + by, choices.length));
    });
    focusMove(list.current?.children[at + by], by);
  };
  const problem = problemAt(problems, 'items');
  return (
    <>
      <Named name={LABELS.rightOrder}>
        <ol ref={list} className={css['list']}>
          {choices.map((item, at) => (
            <Item
              key={item.id}
              item={item}
              at={at}
              of={choices.length}
              isKept={isLeast}
              isWrong={at === 0 && problem !== undefined}
              onType={text => change(choices.map(each => (each === item ? { ...item, text } : each)))}
              onMove={by => move(at, by)}
              onRemove={() => change(choices.filter(each => each !== item))}
            />
          ))}
        </ol>
        {mayAdd && <Add onPress={() => change([...choices, newChoice()])}>{LABELS.addItem}</Add>}
        <Problem>{problem}</Problem>
        <Heard>{heard}</Heard>
      </Named>
      <Share question={question} onChange={onChange} />
    </>
  );
}

/** The same button where the item is now, or the other one where this end has none. */
function focusMove(line: Element | undefined, by: 1 | -1): void {
  const buttons = [...(line?.querySelectorAll<HTMLButtonElement>('[data-by]') ?? [])];
  const same = buttons.find(({ dataset }) => dataset['by'] === String(by));
  (same?.disabled ? buttons.find(each => each !== same) : same)?.focus();
}

const Share = ({ question, onChange }: Pick<EditorOf, 'question' | 'onChange'>) => (
  <Choose
    label={LABELS.scoring}
    choices={[
      { id: 'part', name: LABELS.partial },
      { id: 'all', name: LABELS.allOrNothing },
    ]}
    chosen={question.isPartial ? 'part' : 'all'}
    onChoose={id => onChange({ ...question, isPartial: id === 'part' })}
  />
);

const Heard = ({ children }: { readonly children: string }) => (
  <p role="status" className={css['heard']}>
    {children}
  </p>
);

function Item(props: {
  readonly item: MadeChoice;
  readonly at: number;
  readonly of: number;
  readonly isKept: boolean;
  readonly isWrong: boolean;
  readonly onType: (text: string) => void;
  readonly onMove: (by: 1 | -1) => void;
  readonly onRemove: () => void;
}) {
  const { item, at, onMove } = props;
  return (
    <li className={css['item']} data-glide={item.id}>
      <span className={css['letter']}>{at + 1}</span>
      <input
        className={css['input']}
        aria-label={`Item ${at + 1}`}
        aria-invalid={props.isWrong}
        maxLength={MOST.choice}
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- an item just added is there to be typed in
        autoFocus={at >= FEWEST && !item.text}
        value={item.text}
        onChange={({ target }) => props.onType(target.value)}
      />
      <Move by={-1} number={at + 1} isOff={at === 0} onPress={() => onMove(-1)} />
      <Move by={1} number={at + 1} isOff={at === props.of - 1} onPress={() => onMove(1)} />
      <Remove label={`Remove item ${at + 1}`} isOff={props.isKept} onPress={props.onRemove} />
    </li>
  );
}

const Move = (props: {
  readonly by: 1 | -1;
  readonly number: number;
  readonly isOff: boolean;
  readonly onPress: () => void;
}) => (
  <button
    type="button"
    className={css['icon']}
    data-by={props.by}
    aria-label={`Move item ${props.number} ${props.by < 0 ? 'up' : 'down'}`}
    disabled={props.isOff}
    onClick={props.onPress}
  >
    <span className={props.by < 0 ? css['up'] : undefined}>
      <Icon name="chevron" />
    </span>
  </button>
);
