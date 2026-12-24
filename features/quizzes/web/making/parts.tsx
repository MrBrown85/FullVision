import type { KeyboardEvent, MouseEvent, ReactNode, Ref } from 'react';
import { flushSync } from 'react-dom';
import type { MadeQuestion, MadeSpelling } from '../../../../data-api/quizMade.ts';
import { Icon } from '../../../../ui/Icon.tsx';
import { Segments } from '../../../../ui/Segments.tsx';
import { SwitchRow } from '../../../../ui/SwitchRow.tsx';
import { LABELS } from '../../model/labels.ts';
import { spellingText } from '../../model/kindWords.ts';
import type { MadeField, MadeOn, MadeProblem } from '../../model/problems.ts';
import css from './parts.module.css';

/** What each kind's editor takes. */
export interface EditorOf {
  readonly question: MadeQuestion;
  readonly on: MadeOn;
  /** A student has answered it, so nothing is added or taken away. */
  readonly isLocked: boolean;
  /** Those to show now. */
  readonly problems: readonly MadeProblem[];
  readonly onChange: (question: MadeQuestion) => void;
}

export const problemAt = (problems: readonly MadeProblem[], field: MadeField): string | undefined =>
  problems.find(each => each.field === field)?.words;

export const Problem = ({ children }: { readonly children: string | undefined }) =>
  children ? <p className={css['problem']}>{children}</p> : null;

/** One of a row of words to press, the picked one raised. */
export function Choose<Id extends string>(props: {
  readonly label: string;
  /** Its name isn't beside it already. */
  readonly isAlone?: boolean;
  readonly choices: readonly { readonly id: Id; readonly name: string }[];
  readonly chosen: Id;
  readonly isOff?: boolean;
  readonly onChoose: (id: Id) => void;
}) {
  const { label, isAlone = false, choices, chosen, isOff = false, onChoose } = props;
  return (
    <div className={css['line']}>
      {!isAlone && <span>{label}</span>}
      <Segments label={label} kind="toggles" segments={choices} chosen={chosen} isOff={isOff} onChoose={onChoose} />
    </div>
  );
}

/** Takes a line out of its list. The keyboard goes to the line now in its place, or with none to the list's Add. */
export function Remove(props: { readonly label: string; readonly isOff?: boolean; readonly onPress: () => void }) {
  const press = ({ currentTarget }: MouseEvent<HTMLElement>) => {
    const line = currentTarget.closest('li');
    const list = line?.parentElement;
    const at = line && list ? [...list.children].indexOf(line) : -1;
    flushSync(props.onPress);
    const next = list?.children[Math.min(at, list.children.length - 1)] ?? list?.nextElementSibling;
    (next?.querySelector('input') ?? (next instanceof HTMLElement ? next : null))?.focus();
  };
  return (
    <button type="button" className={css['icon']} aria-label={props.label} disabled={props.isOff} onClick={press}>
      <Icon name="close" />
    </button>
  );
}

export const Add = (props: { readonly children: string; readonly isOff?: boolean; readonly onPress: () => void }) => (
  <button type="button" className={css['add']} disabled={props.isOff} onClick={props.onPress}>
    + {props.children}
  </button>
);

/** How a typed answer is read. */
export function Spelling(props: { readonly spelling: MadeSpelling; readonly onChange: (to: MadeSpelling) => void }) {
  const { spelling, onChange } = props;
  return (
    <details>
      <summary>
        {LABELS.spelling}: {spellingText(spelling)}
      </summary>
      <SwitchRow
        label="Ignore Capitals"
        isOn={spelling.ignoresCapitals}
        onChange={ignoresCapitals => onChange({ ...spelling, ignoresCapitals })}
      />
      <SwitchRow
        label="Ignore Extra Spaces"
        isOn={spelling.ignoresSpaces}
        onChange={ignoresSpaces => onChange({ ...spelling, ignoresSpaces })}
      />
      <SwitchRow
        label="Ignore Accents"
        isOn={spelling.ignoresAccents}
        onChange={ignoresAccents => onChange({ ...spelling, ignoresAccents })}
      />
    </details>
  );
}

export const Named = ({ name, children }: { readonly name: string; readonly children: ReactNode }) => (
  <div role="group" aria-label={name} className={css['stack']}>
    <span className={css['label']}>{name}</span>
    {children}
  </div>
);

/** The question or passage that is open. Escape closes it, and leaves the form open. */
export function OpenCard(props: {
  readonly label: string;
  readonly cardRef?: Ref<HTMLDivElement>;
  readonly onEscape: () => void;
  readonly children: ReactNode;
}) {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    props.onEscape();
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape works wherever the keyboard is in it
    <div ref={props.cardRef} role="group" aria-label={props.label} className={css['editor']} onKeyDown={onKeyDown}>
      {props.children}
    </div>
  );
}
