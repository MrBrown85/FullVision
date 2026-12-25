import { use, useLayoutEffect, useRef, useState } from 'react';
import { sendHeld } from '../../../data-api/heldSave.ts';
import type { GoalCard, GoalList } from '../model/goals.ts';
import { saveGoal, saveReflection, STEPS } from '../model/goals.ts';
import { LABELS } from '../model/labels.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { Bubble, Whose } from './Bubble.tsx';
import css from './Goals.module.css';
import { useSaid } from './saidContext.ts';
import { useWays } from './ways.ts';
import { WordsBox } from './WordsBox.tsx';
import { WritingContext } from './writingContext.ts';

interface Part {
  readonly card: GoalCard;
  /** The list it is in. */
  readonly at: GoalList;
}

/** Opens a box to write in, and gives the keyboard back to the button that opened it. */
function useEditing({ card: { id }, at }: Part) {
  const { start, end } = use(WritingContext);
  const [isOpen, setIsOpen] = useState(false);
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    start(id, at);
    return () => end(id);
  }, [isOpen, id, at, start, end]);
  const wasOpen = useRef(false);
  const button = (element: HTMLButtonElement | null) => {
    if (element && wasOpen.current) element.focus();
    if (element) wasOpen.current = false;
  };
  const open = () => {
    wasOpen.current = true;
    setIsOpen(true);
  };
  return { isOpen, open, close: () => setIsOpen(false), button };
}

/** The teacher's goal for one competency. */
export function GoalPart(props: Part) {
  const { card } = props;
  const { isOpen, open, close, button } = useEditing(props);
  if (isOpen) return <GoalBox card={card} onClose={close} />;
  if (!card.goal)
    return (
      <button
        ref={button}
        type="button"
        className={css['chip']}
        aria-label={`${LABELS.newGoal}: ${card.name}`}
        onClick={open}
      >
        {LABELS.newGoal}
      </button>
    );
  return (
    <div className={css['part']}>
      <p className={css['label']}>
        <Whose isYou>{LABELS.setByYou}</Whose> {LABELS.goal}
        {card.goalDay && ` · ${card.goalDay}`}{' '}
        <button
          ref={button}
          type="button"
          className={css['chip']}
          aria-label={`${LABELS.edit} ${LABELS.goal}: ${card.name}`}
          onClick={open}
        >
          {LABELS.edit}
        </button>
      </p>
      <p className={css['words']}>{card.goal}</p>
    </div>
  );
}

function GoalBox({ card, onClose }: { readonly card: GoalCard; readonly onClose: () => void }) {
  const { classId, studentId, shortName } = useWays();
  const say = useSaid();
  // As it was when the box opened: a newer one may have come since.
  const [was] = useState(card.goal);
  const [text, setText] = useState(was);
  const save = (typed: string) => {
    if (typed === was) return onClose();
    const { undo } = saveGoal(classId, studentId, card.id, typed);
    onClose();
    if (undo) say(LABELS.goalRemoved, undo, { onGone: sendHeld });
  };
  return (
    <WordsBox
      label={`Goal for ${card.name}`}
      placeholder={`What will ${shortName} work on next?`}
      text={text}
      onType={setText}
      isChanged={text !== was}
      onSave={() => save(text)}
      onCancel={onClose}
      more={
        was && (
          <button type="button" className={css['remove']} onClick={() => save('')}>
            {LABELS.removeGoal}
          </button>
        )
      }
    />
  );
}

/** What the student says of themselves in one competency. */
export function ReflectionPart(props: Part) {
  const { card } = props;
  const { shortName } = useWays();
  const { isOpen, open, close, button } = useEditing(props);
  if (isOpen) return <ReflectionBox card={card} onClose={close} />;
  if (!card.hasReflection)
    return (
      <button
        ref={button}
        type="button"
        className={css['chip']}
        aria-label={`${LABELS.newReflection}: ${card.name}`}
        onClick={open}
      >
        {LABELS.newReflection}
      </button>
    );
  return (
    <div className={css['part']}>
      <p className={css['label']}>
        <Whose>{`From ${shortName}`}</Whose> {LABELS.howConfident}
        {card.confident && ` · ${card.confident}`}{' '}
        <button
          ref={button}
          type="button"
          className={css['chip']}
          aria-label={`${LABELS.edit} ${LABELS.reflections}: ${card.name}`}
          onClick={open}
        >
          {LABELS.edit}
        </button>
      </p>
      {card.words ? <Bubble>{card.words}</Bubble> : <p className={css['none']}>{LABELS.noAnswer}</p>}
    </div>
  );
}

const CONFIDENCES = [
  { id: '0', name: LABELS.pickConfidence },
  ...STEPS.map((name, at) => ({ id: String(at + 1), name })),
];

function ReflectionBox({ card, onClose }: { readonly card: GoalCard; readonly onClose: () => void }) {
  const { classId, studentId, shortName } = useWays();
  // As it was when the box opened: a newer one may have come since.
  const [was] = useState(card);
  const [words, setWords] = useState(was.words);
  const [confidence, setConfidence] = useState(was.confidence);
  const isChanged = words !== was.words || confidence !== was.confidence;
  const save = () => {
    if (isChanged) saveReflection(classId, studentId, card.id, { words, confidence });
    onClose();
  };
  return (
    <WordsBox
      label={`Self-reflection for ${card.name}`}
      placeholder={`${shortName}’s own words about this competency…`}
      text={words}
      onType={setWords}
      isChanged={isChanged}
      onSave={save}
      onCancel={onClose}
      above={
        <Picker
          label={LABELS.confidence}
          isSmall
          choices={CONFIDENCES}
          chosen={String(confidence)}
          onChoose={step => setConfidence(Number(step))}
        />
      }
    />
  );
}
