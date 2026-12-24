import type { KeyboardEvent, PointerEvent } from 'react';
import { Switch } from 'react-aria-components';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS, WORDS } from '../model/labels.ts';
import { partNote, withoutComment } from '../model/panel.ts';
import type { PartKey } from '../model/partList.ts';
import { isChangedFor, nameOf, switchPart } from '../model/setup.ts';
import css from './Panel.module.css';
import { PartIcon } from './PartIcon.tsx';
import { hasOptions, PartOptions } from './PartOptions.tsx';
import { useOpenChoices } from './usePanelOpen.ts';
import type { PrintReportsPage } from './usePrintReports.ts';

export interface PanelActs {
  /** Finds a part on the page and flashes it. */
  readonly onFlash: (key: PartKey | 'feedback') => void;
  /** Lights a part on the page while the pointer is on its row. */
  readonly onLight: (key: PartKey | 'feedback' | null) => void;
  readonly onSay: (words: string) => void;
  readonly onWriteThem: () => void;
  readonly onChoose: () => void;
  readonly onWords: (key: PartKey) => void;
}

/** What moves a part. */
export interface Grip {
  readonly onKeyDown: (event: KeyboardEvent) => void;
  readonly onPointerDown: (event: PointerEvent) => void;
  readonly onPointerMove: (event: PointerEvent) => void;
  readonly onPointerUp: () => void;
  readonly onPointerCancel: () => void;
}

interface Props extends PanelActs {
  readonly page: PrintReportsPage;
  readonly of: PartKey;
  readonly isOn: boolean;
  /** Null for one that stays where it is. */
  readonly grip: Grip | null;
  readonly mark: 'held' | 'before' | undefined;
}

/** One part: its picture, its name with what is different about it, and its switch. */
export function PartRow(props: Props) {
  const { page, of, isOn } = props;
  const { setup, kind, shown, view, scope } = page;
  const { isOpen, turn: turnChoices } = useOpenChoices(of);
  const name = nameOf(of, kind);
  const student = view === 'one' ? shown : null;
  const opens = isOn && hasOptions(page, of);
  const turn = (to: boolean) => {
    const whose = scope && student ? ` for ${student.shortName}` : '';
    if (!to) focusNext(of);
    page.change(switchPart(setup, of, to, scope), `${to ? 'Added' : 'Removed'} ${name}${whose}`);
  };
  const press = () => {
    if (!isOn) turn(true);
    else if (opens) turnChoices();
    else props.onFlash(of);
  };
  return (
    <li
      data-key={of}
      data-mark={props.mark}
      onPointerEnter={() => props.onLight(of)}
      onPointerLeave={() => props.onLight(null)}
    >
      <div className={css['row']}>
        {student && isChangedFor(setup, of, student.id) && (
          <span className={css['dot']} title={`Changed for ${student.shortName} only`} />
        )}
        <Picture {...props} name={name} />
        <div className={css['named']}>
          <button
            type="button"
            data-name-of={of}
            aria-expanded={opens ? isOpen : undefined}
            title={opens ? undefined : isOn ? WORDS.showTip : WORDS.addTip}
            onClick={press}
          >
            {name}
            {opens && <Icon name="chevronSmall" />}
          </button>
          <Note {...props} />
        </div>
        {of !== 'header' && <OnOff name={name} isOn={isOn} onChange={turn} />}
      </div>
      {opens && isOpen && (
        <PartOptions page={page} of={of} onChoose={props.onChoose} onWords={() => props.onWords(of)} />
      )}
    </li>
  );
}

const Picture = ({ of, isOn, grip, name }: Props & { readonly name: string }) =>
  grip ? (
    <button
      type="button"
      className={css['picture']}
      data-on
      title={WORDS.dragTip}
      aria-label={`Move ${name}. Use the up and down arrow keys.`}
      {...grip}
    >
      <PartIcon of={of} />
    </button>
  ) : (
    <span className={css['picture']} data-on={isOn || undefined}>
      <PartIcon of={of} />
    </span>
  );

function Note({ page, of, isOn, onWriteThem }: Props) {
  const { setup, kind, shown, view, scope } = page;
  const fits = [...page.filled.values()].map(({ fit }) => fit);
  const none = of === 'teacher-narrative' && isOn ? withoutComment(fits, page.isWhole) : '';
  if (!none) return <p>{partNote(setup, of, kind, view === 'one' ? shown : null, scope)}</p>;
  return (
    <p className={css['warn']}>
      {none} ·{' '}
      <button type="button" onClick={onWriteThem}>
        {LABELS.writeThem}
      </button>
    </p>
  );
}

/** A part switched off leaves the list, so the keyboard goes to the one after it. */
function focusNext(of: PartKey): void {
  const names = [...document.querySelectorAll<HTMLElement>('[data-name-of]')];
  const at = names.findIndex(({ dataset }) => dataset['nameOf'] === of);
  (names[at + 1] ?? names[at - 1])?.focus();
}

export const OnOff = (props: {
  readonly name: string;
  readonly isOn: boolean;
  readonly onChange: (isOn: boolean) => void;
}) => (
  <Switch className={css['onOff'] ?? ''} aria-label={props.name} isSelected={props.isOn} onChange={props.onChange}>
    <span className={css['switch']} />
  </Switch>
);
