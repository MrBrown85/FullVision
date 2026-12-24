import { useEffect, useEffectEvent, useRef } from 'react';
import type { OptionValue } from '../../../data-api/reportSetup.ts';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import type { Option, PartKey } from '../model/partList.ts';
import { PARTS, wordedKey } from '../model/partList.ts';
import { choose, chosen, linesOf, nameOf, optionsOf, setLines } from '../model/setup.ts';
import css from './Panel.module.css';
import type { PrintReportsPage } from './usePrintReports.ts';

export const hasOptions = (page: PrintReportsPage, key: PartKey): boolean =>
  optionsOf(page.setup, key, page.kind, page.scope).length > 0 ||
  PARTS[key].lines !== undefined ||
  wordedKey(key) !== null;

/** The choices of one part, under its name. Each is the class's. */
export function PartOptions(props: {
  readonly page: PrintReportsPage;
  readonly of: PartKey;
  readonly onChoose: () => void;
  readonly onWords: () => void;
}) {
  const { page, of } = props;
  const { setup, change, kind } = page;
  const options = optionsOf(setup, of, kind, page.scope);
  const set = (option: string, value: OptionValue) =>
    change(choose(setup, of, option, value), `Changed ${nameOf(of, kind)}`, true);
  const switches = options.filter(({ choices, kind: typed }) => !choices && !typed);
  return (
    <div className={css['options']}>
      {switches.length > 0 && (
        <div className={css['chips']}>
          {switches.map(({ key, name }) => {
            const isOn = chosen(setup, of, key) === true;
            return (
              <button key={key} type="button" aria-pressed={isOn} onClick={() => set(key, !isOn)}>
                {name}
              </button>
            );
          })}
        </div>
      )}
      {options.map(option => (
        <Choice key={option.key} option={option} value={chosen(setup, of, option.key)} onSave={set} />
      ))}
      <Lines page={page} of={of} />
      {of === 'assessments' && (
        <button type="button" className={css['more']} onClick={props.onChoose}>
          {LABELS.chooseAssessments}…
        </button>
      )}
      {wordedKey(of) && (
        <button type="button" className={css['more']} onClick={props.onWords}>
          {of === 'parent-response' ? LABELS.editWording : LABELS.editQuestions}
        </button>
      )}
    </div>
  );
}

interface OptionProps {
  readonly option: Option;
  readonly value: OptionValue;
  readonly onSave: (option: string, value: OptionValue) => void;
}

/** One of a few, or something typed. */
function Choice({ option, value, onSave }: OptionProps) {
  const { key, name, choices, kind } = option;
  if (kind) return <Typed option={option} value={value} onSave={onSave} />;
  if (!choices) return null;
  return (
    <div className={css['choice']}>
      <span>{name}</span>
      <Segments
        label={name}
        kind="toggles"
        segments={choices.map(choice => ({ id: String(choice.value), name: choice.name }))}
        chosen={String(value)}
        onChoose={id => {
          const choice = choices.find(each => String(each.value) === id);
          if (choice) onSave(key, choice.value);
        }}
      />
    </div>
  );
}

/** Saved on leaving the box, or the page with the cursor still in it. */
function Typed({ option, value: saved, onSave }: OptionProps) {
  const value = String(saved);
  const typed = useRef<string | null>(null);
  const save = () => {
    const text = typed.current;
    typed.current = null;
    if (text !== null && text !== value) onSave(option.key, text);
  };
  const saveLast = useEffectEvent(save);
  useEffect(() => () => saveLast(), []);
  const box = {
    defaultValue: value,
    onChange: (event: { readonly currentTarget: { readonly value: string } }) => {
      typed.current = event.currentTarget.value;
    },
    onBlur: save,
  };
  return (
    <label className={css['typed']}>
      {option.name}
      {option.kind === 'long words' ? (
        <textarea key={value} rows={4} {...box} />
      ) : (
        <input key={value} type={option.kind === 'day' ? 'date' : 'text'} {...box} />
      )}
    </label>
  );
}

function Lines({ page, of }: { readonly page: PrintReportsPage; readonly of: PartKey }) {
  const { lines } = PARTS[of];
  if (!lines) return null;
  const now = linesOf(page.setup, of);
  const set = (to: number) => page.change(setLines(page.setup, of, to), `Changed ${nameOf(of, page.kind)}`, true);
  return (
    <div className={css['choice']}>
      <span>{lines.name}</span>
      <span className={css['stepper']} role="group" aria-label={lines.name}>
        <button type="button" aria-label={LABELS.fewerLines} disabled={now <= lines.least} onClick={() => set(now - 1)}>
          −
        </button>
        <span aria-live="polite">{now}</span>
        <button type="button" aria-label={LABELS.moreLines} disabled={now >= lines.most} onClick={() => set(now + 1)}>
          +
        </button>
      </span>
    </div>
  );
}
