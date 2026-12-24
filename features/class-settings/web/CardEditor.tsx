import type { KeyboardEvent } from 'react';
import { Picker } from '../../../ui/Picker.tsx';
import { Switch } from '../../../ui/Switch.tsx';
import type { DraftCard } from '../model/builder.ts';
import { kindAbove, MOST } from '../model/builder.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import css from './Builder.module.css';
import parts from './Parts.module.css';
import { AnswerBox } from './QuestionView.tsx';
import type { Editing } from './useDraft.ts';
import { boxId } from './useDraft.ts';

interface Props {
  readonly card: DraftCard;
  readonly at: number;
  readonly editing: Editing;
  readonly number: number;
}

type ListName = 'choices' | 'statements' | 'columns';
interface ListSpec {
  readonly list: ListName;
  readonly noun: string;
  readonly most: number;
  readonly letters: number;
  /** How few Enter leaves in it. */
  readonly least: number;
}
const OPTIONS: ListSpec = { list: 'choices', noun: 'Option', most: MOST.choices, letters: MOST.choice, least: 2 };
const LISTS: Readonly<Record<string, readonly ListSpec[]>> = {
  choice: [OPTIONS],
  ranking: [{ ...OPTIONS, noun: 'Item', most: MOST.items }],
  likert: [
    { list: 'statements', noun: 'Statement', most: MOST.statements, letters: MOST.statement, least: 1 },
    { list: 'columns', noun: 'Column', most: MOST.columns, letters: MOST.column, least: 2 },
  ],
};

const onEnter = (go: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.altKey || event.metaKey) return;
  event.preventDefault();
  go();
};

/** What Enter does, box by box: the next one down, then a new option, then a new question. */
function useEnter({ card, at, editing }: Props) {
  const { draft, setCard, goTo, addAt, open } = editing;
  const { key, kind } = card;
  const lists = LISTS[kind] ?? [];
  const focus = (box: string, to: DraftCard = card) => {
    goTo(key, box);
    setCard({ ...to });
  };
  const onward = (from: DraftCard = card) => {
    const next = draft.cards[at + 1];
    const cards = draft.cards.map(each => (each.key === key ? from : each));
    if (kind === 'section' && next && next.kind !== 'section') open(next.key);
    else addAt(at + 1, kindAbove(draft.cards, at + 1), cards);
  };
  const below = () => {
    const [first] = lists;
    if (first) focus(`${first.list}.0`);
    else if (kind === 'rating') focus('low');
    else onward();
  };
  const inList = ({ list, most, least }: ListSpec, place: number) => {
    const items = card[list];
    const isLast = place === items.length - 1;
    if (items[place]?.trim()) {
      if ((isLast && items.length >= most) || (!isLast && (!items[place + 1]?.trim() || items.length >= most)))
        return isLast ? undefined : focus(`${list}.${place + 1}`);
      const longer = [...items.slice(0, place + 1), '', ...items.slice(place + 1)];
      return focus(`${list}.${place + 1}`, { ...card, [list]: longer });
    }
    if (!isLast) return focus(`${list}.${place + 1}`);
    // The last, left empty, goes.
    const shorter = items.length > least ? { ...card, [list]: items.slice(0, -1) } : card;
    return list === 'statements' ? focus('columns.0', shorter) : onward(shorter);
  };
  return { below, onward, focus, inList };
}

/** A question open: its words and all its settings. */
export function CardEditor(props: Props) {
  const { card, editing, number } = props;
  const { setCard } = editing;
  const { key, kind, words, subtitle, hasSubtitle } = card;
  const enter = useEnter(props);
  const isHeading = kind === 'section';
  const label = isHeading ? 'Heading' : `Question ${number}`;
  return (
    <div className={css['edit']}>
      <input
        id={boxId(key, 'words')}
        className={css['wide']}
        aria-label={label}
        placeholder={label}
        maxLength={MOST.words}
        value={words}
        onChange={event => setCard({ ...card, words: event.target.value })}
        onKeyDown={onEnter(() => (hasSubtitle ? enter.focus('subtitle') : enter.below()))}
      />
      {hasSubtitle && (
        <input
          id={boxId(key, 'subtitle')}
          className={css['wide']}
          aria-label={REFLECT_LABELS.subtitle}
          placeholder={REFLECT_LABELS.subtitle}
          maxLength={MOST.subtitle}
          value={subtitle}
          onChange={event => setCard({ ...card, subtitle: event.target.value })}
          onKeyDown={onEnter(enter.below)}
        />
      )}
      <div className={css['lists']}>
        {(LISTS[kind] ?? []).map(spec => (
          <ListEditor
            key={spec.list}
            card={card}
            spec={spec}
            onChange={setCard}
            onEnterAt={at => enter.inList(spec, at)}
          />
        ))}
      </div>
      {kind === 'rating' && <RatingEditor card={card} onChange={setCard} enter={enter} />}
      {(kind === 'text' || kind === 'date' || kind === 'rating') && <AnswerBox question={card} />}
      {!isHeading && <Flags card={card} onChange={setCard} />}
    </div>
  );
}

function Flags({ card, onChange }: { readonly card: DraftCard; readonly onChange: (card: DraftCard) => void }) {
  const { kind, isMultiple, isDropDown, isLong, isRequired } = card;
  return (
    <div className={parts['row']}>
      {kind === 'choice' && (
        <Flag
          name={REFLECT_LABELS.multiple}
          isOn={isMultiple}
          onChange={to => onChange({ ...card, isMultiple: to, isDropDown: isDropDown && !to })}
        />
      )}
      {kind === 'text' && (
        <Flag name={REFLECT_LABELS.longAnswer} isOn={isLong} onChange={to => onChange({ ...card, isLong: to })} />
      )}
      <Flag name={REFLECT_LABELS.required} isOn={isRequired} onChange={to => onChange({ ...card, isRequired: to })} />
    </div>
  );
}

const Flag = (props: { readonly name: string; readonly isOn: boolean; readonly onChange: (isOn: boolean) => void }) => (
  <span className={css['switch']}>
    {props.name}
    <Switch label={props.name} isOn={props.isOn} onChange={props.onChange} />
  </span>
);

interface ListProps {
  readonly card: DraftCard;
  readonly spec: ListSpec;
  readonly onChange: (card: DraftCard) => void;
  readonly onEnterAt: (at: number) => void;
}

function ListEditor(props: ListProps) {
  const { card, spec, onChange, onEnterAt } = props;
  const { list, noun, most, letters } = spec;
  const items = card[list];
  const set = (to: readonly string[]) => onChange({ ...card, [list]: to });
  const row = (value: string, at: number) => (
    <div key={at} className={css['item']}>
      <input
        id={boxId(card.key, `${list}.${at}`)}
        className={parts['input']}
        aria-label={`${noun} ${at + 1}`}
        placeholder={`${noun} ${at + 1}`}
        maxLength={letters}
        value={value}
        onChange={event => set(items.map((item, each) => (each === at ? event.target.value : item)))}
        onKeyDown={onEnter(() => onEnterAt(at))}
      />
      <button
        type="button"
        aria-label={`Remove ${noun.toLowerCase()} ${at + 1}`}
        onClick={() => set(items.filter((_, each) => each !== at))}
      >
        ✕
      </button>
    </div>
  );
  return (
    <div>
      {list !== 'choices' && (
        <span className={parts['label']}>
          {list === 'statements' ? REFLECT_LABELS.statements : REFLECT_LABELS.columns}
        </span>
      )}
      {items.map(row)}
      {card.kind === 'choice' && <Other card={card} onChange={onChange} />}
      {items.length < most ? (
        <button type="button" className={parts['link']} onClick={() => set([...items, ''])}>
          + Add {noun}
        </button>
      ) : (
        <span className={parts['hint']}>
          Up to {most} {noun.toLowerCase()}s.
        </span>
      )}
    </div>
  );
}

const Other = ({ card, onChange }: { readonly card: DraftCard; readonly onChange: (card: DraftCard) => void }) =>
  card.hasOther ? (
    <div className={css['item']}>
      <span className={parts['hint']}>{REFLECT_LABELS.otherTyped}</span>
      <button
        type="button"
        aria-label={REFLECT_LABELS.removeOther}
        onClick={() => onChange({ ...card, hasOther: false })}
      >
        ✕
      </button>
    </div>
  ) : (
    <div>
      <button type="button" className={parts['link']} onClick={() => onChange({ ...card, hasOther: true })}>
        {REFLECT_LABELS.addOther}
      </button>
    </div>
  );

const LEVELS = Array.from({ length: 9 }, (_, at) => ({ id: String(at + 2), name: String(at + 2) }));

function RatingEditor(props: {
  readonly card: DraftCard;
  readonly onChange: (card: DraftCard) => void;
  readonly enter: ReturnType<typeof useEnter>;
}) {
  const { card, onChange, enter } = props;
  const end = (name: 'low' | 'high', label: string, go: () => void) => (
    <input
      id={boxId(card.key, name)}
      className={parts['input']}
      aria-label={label}
      placeholder={label}
      maxLength={MOST.end}
      value={card[name]}
      onChange={event => onChange({ ...card, [name]: event.target.value })}
      onKeyDown={onEnter(go)}
    />
  );
  return (
    <div className={parts['row']}>
      <span className={parts['label']}>{REFLECT_LABELS.levels}</span>
      <Picker
        label={REFLECT_LABELS.levels}
        isSmall
        choices={LEVELS}
        chosen={String(card.levels)}
        onChoose={levels => onChange({ ...card, levels: Number(levels) })}
      />
      {end('low', REFLECT_LABELS.wordForOne, () => enter.focus('high'))}
      {end('high', `Word for ${card.levels}`, () => enter.onward())}
    </div>
  );
}
