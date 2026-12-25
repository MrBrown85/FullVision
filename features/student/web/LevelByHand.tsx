import { useRef, useState } from 'react';
import type { CompetencyId } from '../../../data-api/ids.ts';
import type { LevelNumber } from '../../../data-api/marks.ts';
import type { LevelByHand as ByHand } from '../../../data-api/setLevel.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { Field } from '../../../ui/Field.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import { LABELS } from '../model/labels.ts';
import type { LevelProblem } from '../model/setLevel.ts';
import { clearLevel, PROBLEM_WORDS, saveLevel } from '../model/setLevel.ts';
import css from './LevelByHand.module.css';
import { useSaid } from './saidContext.ts';
import { useWays } from './ways.ts';

/** Override Proficiency, and under it the panel that sets the level. */
export function LevelByHand(props: {
  readonly id: CompetencyId;
  readonly byHand: ByHand;
  readonly isOpen: boolean;
  readonly onOpen: (isOpen: boolean) => void;
}) {
  const { id, byHand, isOpen, onOpen } = props;
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    onOpen(false);
    button.current?.focus();
  };
  return (
    <div className={css['byHand']}>
      <button
        ref={button}
        type="button"
        className={css['button']}
        aria-expanded={isOpen}
        onClick={() => onOpen(!isOpen)}
      >
        {byHand.set ? LABELS.editOverride : LABELS.overrideProficiency}
      </button>
      {isOpen && <Panel id={id} byHand={byHand} onClose={close} />}
    </div>
  );
}

/** What is chosen in the panel, saving it, and taking it off. */
function useSetting(id: CompetencyId, set: ByHand['set'], onClose: () => void) {
  const { classId, studentId } = useWays();
  const say = useSaid();
  // As it was when the panel opened: a newer one may have come since.
  const [was] = useState(set);
  const [level, setLevel] = useState<LevelNumber | null>(was?.level ?? null);
  const [reason, setReason] = useState(was?.reason ?? '');
  const [problem, setProblem] = useState<LevelProblem | null>(null);
  const save = () => {
    if (was && level === was.level && reason === was.reason) return onClose();
    const wrong = saveLevel(classId, studentId, id, { level, reason });
    setProblem(wrong);
    if (!wrong) onClose();
  };
  const clear = () => {
    const undo = clearLevel(classId, studentId, id);
    onClose();
    if (undo) say(LABELS.clearOverride, undo);
  };
  return { level, setLevel, reason, setReason, problem, save, clear };
}

function Panel(props: { readonly id: CompetencyId; readonly byHand: ByHand; readonly onClose: () => void }) {
  const { byHand, onClose } = props;
  const { level, setLevel, reason, setReason, problem, save, clear } = useSetting(props.id, byHand.set, onClose);
  const worked = [byHand.workedOut.text, byHand.workedOut.word].filter(Boolean).join(' ');
  return (
    <section className={css['panel']} aria-label={LABELS.overrideProficiency}>
      <header className={css['head']}>
        <h4>{LABELS.overrideProficiency}</h4>
        <CloseButton label={LABELS.close} onClose={onClose} />
      </header>
      <p>
        {LABELS.calculated} <b>{worked}</b>
      </p>
      <Levels choices={byHand.choices} chosen={level} worked={worked} onChoose={setLevel} />
      {problem && problem !== 'reason' && (
        <p role="alert" className={css['problem']}>
          {PROBLEM_WORDS[problem]}
        </p>
      )}
      <Field
        label={LABELS.reasonLabel}
        lines={3}
        placeholder={LABELS.reasonHint}
        text={reason}
        problem={problem === 'reason' ? PROBLEM_WORDS.reason : undefined}
        onType={setReason}
      />
      <footer className={css['foot']}>
        {byHand.set && (
          <button type="button" className={css['clear']} onClick={clear}>
            {LABELS.clearOverride}
          </button>
        )}
        <button type="button" className={css['cancel']} onClick={onClose}>
          {SHARED.cancel}
        </button>
        <button type="button" className={css['save']} onClick={save}>
          {LABELS.saveOverride}
        </button>
      </footer>
    </section>
  );
}

/** The four levels, each with what it means. The chosen one, pressed again, lets go. */
const Levels = (props: {
  readonly choices: ByHand['choices'];
  readonly chosen: LevelNumber | null;
  readonly worked: string;
  readonly onChoose: (level: LevelNumber | null) => void;
}) => (
  <div className={css['levels']}>
    {props.choices.map(({ level, name, meaning, isWorkedOut }) => (
      <div key={level} className={css['level']} data-worked={isWorkedOut || undefined}>
        <button
          type="button"
          data-level={level}
          aria-pressed={level === props.chosen}
          onClick={() => props.onChoose(level === props.chosen ? null : level)}
        >
          {level} {name}
        </button>
        <span>
          {meaning}
          {isWorkedOut && (
            <b>
              {LABELS.calculated} {props.worked}
            </b>
          )}
        </span>
      </div>
    ))}
  </div>
);
