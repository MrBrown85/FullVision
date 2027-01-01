import type { KeyboardEvent } from 'react';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import type { Action } from '../../../ui/ActionMenu.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import type { DraftCard } from '../model/builder.ts';
import {
  canStartHeading,
  changeKind,
  hasQuestions,
  kindAbove,
  KIND_CHOICES,
  moveUnder,
  numberAt,
  otherBlocks,
  stepCard,
} from '../model/builder.ts';
import { REFLECT_LABELS } from '../model/reflectLabels.ts';
import css from './Builder.module.css';
import { CardEditor } from './CardEditor.tsx';
import parts from './Parts.module.css';
import { Problem } from './Problem.tsx';
import { QuestionView } from './QuestionView.tsx';
import type { Editing } from './useDraft.ts';

interface Props {
  readonly card: DraftCard;
  readonly at: number;
  readonly editing: Editing;
  readonly problem: string | undefined;
  readonly isOver: boolean;
  readonly onDrag: (isOn: boolean) => void;
}

/** One question. Open, it has its boxes and settings; shut, it looks as students see it, and a press opens it. */
export function BuilderCard({ card, at, editing, problem, isOver, onDrag }: Props) {
  const { draft, move, open } = editing;
  const isOpen = draft.open === card.key;
  const number = numberAt(draft.cards, at);
  /** ⌥↑ and ⌥↓ move it, and the cursor stays where it is. */
  const onKeyDown = (event: KeyboardEvent) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    move(stepCard(draft.cards, at, event.key === 'ArrowUp' ? -1 : 1), card.key);
  };
  const isHeading = card.kind === 'section';
  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- the keys are heard from the boxes inside
    <div
      className={css['card']}
      data-open={isOpen || undefined}
      data-bad={problem !== undefined || undefined}
      data-over={isOver || undefined}
      onKeyDown={onKeyDown}
    >
      <span
        className={css['grip']}
        draggable
        aria-hidden="true"
        onDragStart={() => onDrag(true)}
        onDragEnd={() => onDrag(false)}
      >
        ⠿
      </span>
      {isOpen ? (
        <CardEditor {...{ card, at, editing, number }} />
      ) : (
        <button
          type="button"
          className={css['view']}
          aria-label={isHeading ? 'Edit heading' : `Edit question ${number}`}
          onClick={() => open(card.key)}
        >
          <QuestionView question={card} number={number} />
        </button>
      )}
      <Tools card={card} at={at} editing={editing} />
      {problem && (
        <div className={css['view']}>
          <Problem words={problem} />
        </div>
      )}
    </div>
  );
}

/** Its kind, Copy, and ⋯. */
function Tools({ card, at, editing }: Pick<Props, 'card' | 'at' | 'editing'>) {
  const { draft, setCard, copy } = editing;
  const isHeading = card.kind === 'section';
  const name = isHeading ? 'heading' : `question ${numberAt(draft.cards, at)}`;
  const kind = KIND_CHOICES.find(({ id }) => id === card.kind)?.id ?? 'choice';
  return (
    <div className={parts['row']}>
      {draft.open === card.key && (
        <>
          <Picker
            label={REFLECT_LABELS.kind}
            isSmall
            choices={KIND_CHOICES}
            chosen={kind}
            onChoose={to => setCard(changeKind(card, to))}
          />
          <button type="button" aria-label={REFLECT_LABELS.copyQuestion} onClick={() => copy(at)}>
            <Icon name="copy" />
          </button>
        </>
      )}
      <ActionMenu
        label={`More options for ${name}`}
        actions={isHeading ? headingActions(at, editing, card) : questionActions(at, editing, card)}
      />
    </div>
  );
}

/** Up and Down, where there is somewhere to go. */
function steps(at: number, { draft: { cards }, move }: Editing, key: string, names: readonly [string, string]) {
  return ([-1, 1] as const).flatMap((by, each): readonly Action[] => {
    const to = stepCard(cards, at, by);
    return to === cards
      ? []
      : [
          {
            name: names[each] ?? '',
            icon: each ? 'arrowDown' : 'arrowUp',
            startsGroup: each === 0,
            onChoose: () => move(to, key),
          },
        ];
  });
}

function headingActions(at: number, editing: Editing, { key }: DraftCard): readonly Action[] {
  const name = hasQuestions(editing.draft.cards, at) ? REFLECT_LABELS.keepQuestions : REFLECT_LABELS.removeHeading;
  return [
    ...steps(at, editing, key, [REFLECT_LABELS.headingUp, REFLECT_LABELS.headingDown]),
    { name, icon: 'trash', isDanger: true, startsGroup: true, onChoose: () => editing.remove(at) },
  ];
}

/** What a question with choices can be, besides. */
const choiceSwitches = (card: DraftCard, setCard: Editing['setCard']): readonly Action[] => [
  {
    name: REFLECT_LABELS.shuffle,
    icon: 'shuffle',
    isOn: card.isShuffled,
    onChoose: () => setCard({ ...card, isShuffled: !card.isShuffled }),
  },
  {
    name: REFLECT_LABELS.dropDown,
    icon: 'dropDown',
    isOn: card.isDropDown && !card.isMultiple,
    onChoose: () => setCard({ ...card, isDropDown: !card.isDropDown, isMultiple: card.isDropDown && card.isMultiple }),
  },
];

function questionActions(at: number, editing: Editing, card: DraftCard): readonly Action[] {
  const { draft, setCard, addAt, move, remove, goTo } = editing;
  const { cards } = draft;
  const { kind, hasSubtitle } = card;
  const subtitle = () => {
    setCard({ ...card, hasSubtitle: !hasSubtitle });
    if (!hasSubtitle) goTo(card.key, 'subtitle');
  };
  return [
    {
      name: hasSubtitle ? REFLECT_LABELS.removeSubtitle : REFLECT_LABELS.addSubtitle,
      icon: 'subtitle',
      onChoose: subtitle,
    },
    ...(kind === 'choice' ? choiceSwitches(card, setCard) : []),
    {
      name: REFLECT_LABELS.addBelow,
      icon: 'plus',
      startsGroup: true,
      onChoose: () => addAt(at + 1, kindAbove(cards, at + 1)),
    },
    ...(canStartHeading(cards, at)
      ? [{ name: REFLECT_LABELS.startHeading, icon: 'heading' as const, onChoose: () => addAt(at, 'section') }]
      : []),
    ...steps(at, editing, card.key, [REFLECT_LABELS.moveUp, REFLECT_LABELS.moveDown]),
    ...otherBlocks(cards, at).map(({ start, name }, each) => ({
      name: `Move To: ${name}`,
      icon: 'folder' as const,
      startsGroup: each === 0,
      onChoose: () => move(moveUnder(cards, at, start), card.key),
    })),
    {
      name: REFLECT_LABELS.removeQuestion,
      icon: 'trash',
      isDanger: true,
      startsGroup: true,
      onChoose: () => remove(at),
    },
  ];
}
