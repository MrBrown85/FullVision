import { useEffect, useState } from 'react';
import { onChange } from '../../../data-api/changes.ts';
import type { FollowUpId } from '../../../data-api/ids.ts';
import { followed } from '../../../data-api/useUncovered.ts';
import { AddChip } from '../../../ui/AddChip.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import type { FollowUpsShown } from '../model/followUps.ts';
import { LABELS } from '../model/labels.ts';
import css from './FollowUps.module.css';

interface Props {
  readonly shown: FollowUpsShown;
  /** The note's own words wait for Show, so these do too. */
  readonly isCovered: boolean;
  /** Opens one, or a new one. `from` is the button pressed. */
  readonly onOpen: (id: FollowUpId | null, from: HTMLElement) => void;
}

/** The cards whose follow-ups are showing, for as long as FullVision is open. */
let kept: ReadonlySet<string> = new Set();

export function useOpenLists() {
  const [open, setOpen] = useState(kept);
  const set = (next: ReadonlySet<string>) => {
    kept = next;
    setOpen(next);
  };
  useEffect(() => onChange(({ moved }) => set(followed(kept, moved))), []);
  return {
    isOpen: (key: string) => open.has(key),
    show: (key: string) => set(new Set([...kept, key])),
    toggle: (key: string) => {
      const next = new Set(kept);
      if (!next.delete(key)) next.add(key);
      set(next);
    },
  };
}

const Resolved = () => (
  <span className={css['resolved']} title={LABELS.resolvedTip}>
    {LABELS.resolved}
  </span>
);

const Add = ({ onOpen }: Pick<Props, 'onOpen'>) => (
  <AddChip name={LABELS.followUp} opens="dialog" isOpen={false} onPress={event => onOpen(null, event.currentTarget)} />
);

/** Each day, what happened and the words. A press opens it. */
function List({ shown, isCovered, onOpen }: Props) {
  return (
    <ol className={css['list']} aria-label={LABELS.followUps}>
      {shown.list.map(({ id, kind, name, day, text }) => (
        <li key={id} data-kind={kind}>
          <button type="button" className={css['one']} onClick={event => onOpen(id, event.currentTarget)}>
            <span className={css['day']}>{day}</span>
            {name && <b>{name}</b>}
            {isCovered ? <i>{SHARED.hidden}</i> : text && <span className={css['words']}>{text}</span>}
          </button>
        </li>
      ))}
    </ol>
  );
}

/** At the foot of a card: how many, and the list once that is pressed. */
export function CardFollowUps(props: Props & { readonly isOpen: boolean; readonly onToggle: () => void }) {
  const { shown, isOpen } = props;
  const hasSome = shown.list.length > 0;
  return (
    <div className={css['strip']}>
      <div className={css['bar']}>
        {hasSome && (
          <button type="button" className={css['toggle']} aria-expanded={isOpen} onClick={props.onToggle}>
            <Icon name="chevron" />
            {shown.summary}
          </button>
        )}
        {shown.isResolved && <Resolved />}
        <Add onOpen={props.onOpen} />
      </div>
      {hasSome && isOpen && (
        <div className={css['open']}>
          <List {...props} />
        </div>
      )}
    </div>
  );
}

/** In the edit window. What is saved here stays, whatever becomes of the edit. */
export function FollowUpsPanel(props: Props) {
  const { shown } = props;
  return (
    <section className={css['panel']} aria-label={LABELS.followUps}>
      <div className={css['bar']}>
        <b className={css['heading']}>{LABELS.followUps}</b>
        {shown.isResolved && <Resolved />}
        <Add onOpen={props.onOpen} />
      </div>
      {shown.list.length ? <List {...props} /> : <p className={css['none']}>{LABELS.noFollowUps}</p>}
    </section>
  );
}
