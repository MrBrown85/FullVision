import type { KeyboardEvent, ReactNode } from 'react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { changeSentence, dismissPronouns, keepSentence, moveSentence, removeSentence } from '../model/act.ts';
import { beginTyping } from '../model/desk.ts';
import { readChecked } from '../model/checks.ts';
import { LABELS } from '../model/labels.ts';
import type { Line } from '../model/lines.ts';
import { ChangeCard } from './ChangeCard.tsx';
import { Chip } from './Chip.tsx';
import { beginDrag } from './drag.ts';
import { OtherWays } from './OtherWays.tsx';
import { OwnBox } from './OwnBox.tsx';
import css from './SentenceLine.module.css';
import { useTall } from './useTall.ts';
import { useWriting } from './writing.ts';

/** One sentence of the comment, in its box. `onClassLine` opens the class's line, which is changed for every student. */
export function SentenceLine({ line, onClassLine }: { readonly line: Line; readonly onClassLine?: () => void }) {
  const { lit, light, added, desk } = useWriting();
  const [open, setOpen] = useState<'ways' | 'edit' | 'own' | null>(null);
  const close = () => setOpen(null);
  const isAdded = added !== '' && desk.rows[line.at]?.id === added;
  return (
    <div
      className={css['line']}
      data-line={line.key}
      data-at={line.at}
      data-lit={lit === line.key || undefined}
      data-added={isAdded || undefined}
      data-flag={line.change !== null || undefined}
      onPointerEnter={() => light(line.key)}
      onPointerLeave={() => light('')}
      onFocus={() => light(line.key)}
    >
      <div className={css['main']}>
        <Grip line={line} />
        {open === 'edit' ? (
          <EditBox line={line} onDone={close} />
        ) : (
          <button
            type="button"
            className={css['text']}
            title={line.classLine ? LABELS.changeForClass : LABELS.clickToEdit}
            onClick={line.classLine && onClassLine ? onClassLine : () => setOpen('edit')}
          >
            {line.text}
          </button>
        )}
        <Marks line={line} />
        <Buttons line={line} isWays={open === 'ways'} onOpen={what => setOpen(open === what ? null : what)} />
      </div>
      {open === 'ways' && <OtherWays line={line} onClose={close} />}
      {open === 'own' && <OwnBox at={line.at} onClose={close} />}
      <Settle line={line} />
    </div>
  );
}

function Marks({ line }: { readonly line: Line }) {
  return (
    <>
      {line.isYours && <Chip look="own">{LABELS.yours}</Chip>}
      {line.isInLastReport && (
        <Chip look="warn" title={LABELS.inLastReportTip}>
          {LABELS.inLastReport}
        </Chip>
      )}
      {line.isInMyBank && (
        <Chip look="own" title={LABELS.inMyBankTip}>
          {LABELS.inMyBank}
        </Chip>
      )}
    </>
  );
}

function Buttons(props: {
  readonly line: Line;
  readonly isWays: boolean;
  readonly onOpen: (what: 'ways' | 'own') => void;
}) {
  const { line, isWays, onOpen } = props;
  const { desk, tell } = useWriting();
  const button = (words: string, tip: string, onPress: () => void, more?: { readonly 'aria-expanded': boolean }) => (
    <button type="button" className={css['button']} title={tip || undefined} onClick={onPress} {...more}>
      {words}
    </button>
  );
  return (
    <>
      {line.isEarlier && button(LABELS.keepSentence, LABELS.keepSentenceTip, () => keepSentence(desk, line.at))}
      {line.isYours && !line.isInMyBank && button(LABELS.addToMyBank, LABELS.addToMyBankTip, () => onOpen('own'))}
      {line.hasOtherWays && button(LABELS.otherWays, '', () => onOpen('ways'), { 'aria-expanded': isWays })}
      <button
        type="button"
        className={css['out']}
        aria-label={LABELS.takeOut}
        title={LABELS.takeOut}
        onClick={() => tell(removeSentence(desk, line.at))}
      >
        ✕
      </button>
    </>
  );
}

/** What waits on the teacher: a sentence that isn't true now, or old pronouns in one of their own. */
function Settle({ line }: { readonly line: Line }) {
  const { desk } = useWriting();
  const { change } = line;
  const why =
    change?.kind === 'name'
      ? LABELS.nameChanged
      : change?.kind === 'grade'
        ? LABELS.anotherGrade
        : LABELS.noLongerMatches;
  return (
    <>
      {change && <ChangeCard change={change} all={readChecked(desk.place).changes} note={why} />}
      {line.hasOldPronouns && (
        <p className={css['pronouns']} title={LABELS.pronounsChangedTip}>
          {LABELS.pronounsChanged} ·{' '}
          <button type="button" className={css['dismiss']} onClick={() => dismissPronouns(desk, line.at)}>
            {LABELS.dismiss}
          </button>
        </p>
      )}
    </>
  );
}

/** Enter, or leaving it or the page, keeps the change. Escape puts the sentence back. */
function EditBox({ line, onDone }: { readonly line: Line; readonly onDone: () => void }) {
  const { desk } = useWriting();
  const [begun] = useState(desk);
  useEffect(() => beginTyping(begun), [begun]);
  const [text, setText] = useState(line.text);
  const input = useTall(text);
  const isOver = useRef(false);
  useEffect(() => input.current?.focus(), [input]);
  const end = (isKept: boolean) => {
    if (isOver.current) return;
    isOver.current = true;
    if (isKept) changeSentence(desk, line.at, text);
    onDone();
  };
  // Back takes the box away without its blur.
  const saveLast = useEffectEvent(() => {
    if (!isOver.current) changeSentence(desk, line.at, text);
  });
  useEffect(() => () => saveLast(), []);
  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    end(event.key === 'Enter');
  };
  return (
    <textarea
      ref={input}
      rows={1}
      className={css['edit']}
      aria-label={LABELS.editSentence}
      value={text}
      onChange={event => setText(event.target.value)}
      onKeyDown={press}
      onBlur={() => end(true)}
    />
  );
}

/** Drags a sentence within its list, or moves it with the arrow keys. There is none where it has nothing to pass. */
function Grip({ line }: { readonly line: Line }): ReactNode {
  const { desk, tell } = useWriting();
  const onMove = (to: number) => tell(moveSentence(desk, line.at, to));
  if (line.up === null && line.down === null) return null;
  const press = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const to = event.key === 'ArrowUp' ? line.up : line.down;
    if (to !== null) onMove(to);
  };
  return (
    <button
      type="button"
      className={css['grip']}
      aria-label={LABELS.move}
      title={LABELS.moveTip}
      data-grip={line.key}
      onKeyDown={press}
      onPointerDown={event => beginDrag(event, onMove)}
    />
  );
}
