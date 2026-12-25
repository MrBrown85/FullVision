import type { KeyboardEvent, RefObject } from 'react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { FollowUpKind, FollowUpWords } from '../../../data-api/followUps.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS as SHARED } from '../../../ui/labels.ts';
import type { OpenNote } from '../model/edit.ts';
import { firstLine } from '../model/edit.ts';
import { FOLLOW_UPS, saysSomething } from '../model/followUps.ts';
import { LABELS } from '../model/labels.ts';
import css from './FollowUpBox.module.css';

/** One follow-up, new or already there, over the page or the edit window. */
export function FollowUpBox(props: {
  readonly open: OpenNote;
  /** What it says now. Null for a new one. */
  readonly was: FollowUpWords | null;
  readonly onSave: (words: FollowUpWords) => void;
  readonly onDelete: () => void;
  readonly onClose: () => void;
}) {
  const { onSave, onClose } = props;
  // As it was when the box opened: a newer one may have come since.
  const [was] = useState(props.was);
  const [now, setNow] = useState<FollowUpWords>(was ?? { kind: null, text: '' });
  const words = useRef<HTMLTextAreaElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const isNew = was === null;
  useEffect(() => (isNew ? first.current : words.current)?.focus(), [isNew]);
  const canSave = saysSomething(now);
  const isSame = was !== null && now.kind === was.kind && now.text === was.text;
  const save = () => (isSame ? onClose() : canSave && onSave(now));
  const choose = (kind: FollowUpKind) => {
    flushSync(() => setNow({ ...now, kind: now.kind === kind ? null : kind }));
    words.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    save();
  };
  return (
    <Box title={isNew ? LABELS.followUp : LABELS.editFollowUp} wide={520} onClose={onClose}>
      <About open={props.open} />
      <Kinds first={first} chosen={now.kind} onChoose={choose} />
      <textarea
        ref={words}
        rows={3}
        className={css['words']}
        aria-label={LABELS.followUp}
        placeholder={LABELS.whatHappened}
        value={now.text}
        onChange={event => setNow({ ...now, text: event.target.value })}
        onKeyDown={onKeyDown}
      />
      <Buttons isNew={isNew} canSave={canSave} onSave={save} onDelete={props.onDelete} onClose={onClose} />
    </Box>
  );
}

function Kinds(props: {
  readonly first: RefObject<HTMLButtonElement | null>;
  readonly chosen: FollowUpKind | null;
  readonly onChoose: (kind: FollowUpKind) => void;
}) {
  return (
    <div className={css['kinds']} role="group" aria-label={LABELS.whatHappened}>
      {FOLLOW_UPS.map(({ id, name }, i) => (
        <button
          key={id}
          ref={i === 0 ? props.first : undefined}
          type="button"
          className={css['kind']}
          data-kind={id}
          aria-pressed={props.chosen === id}
          onClick={() => props.onChoose(id)}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function Buttons(props: {
  readonly isNew: boolean;
  readonly canSave: boolean;
  readonly onSave: () => void;
  readonly onDelete: () => void;
  readonly onClose: () => void;
}) {
  return (
    <Foot>
      {!props.isNew && (
        <button type="button" className={css['delete']} onClick={props.onDelete}>
          <Icon name="trash" />
          {LABELS.delete}
        </button>
      )}
      <span className={css['keys']}>{LABELS.followUpKeys}</span>
      <button type="button" className={css['cancel']} onClick={props.onClose}>
        {SHARED.cancel}
      </button>
      <button type="button" className={css['save']} disabled={!props.canSave} onClick={props.onSave}>
        {LABELS.save}
      </button>
    </Foot>
  );
}

/** The note it is under: who, what type, which day, and its first line. */
function About({ open: { card, day } }: { readonly open: OpenNote }) {
  return (
    <div className={css['about']}>
      <b>{card.name}</b> · {card.typeName || 'Observation'} · {day}
      {card.privacy && (
        <span className={css['private']}>
          <Icon name="lock" />
          {card.privacy}
        </span>
      )}
      <p>{card.isCovered ? SHARED.hidden : firstLine(card.text)}</p>
    </div>
  );
}
