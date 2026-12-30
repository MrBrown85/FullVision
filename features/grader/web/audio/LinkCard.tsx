import { useState } from 'react';
import type { RowId } from '../../../../data-api/ids.ts';
import { LONGEST_MOMENT, MOST_MOMENTS } from '../../../../data-api/recordings.ts';
import { Picker } from '../../../../ui/Picker.tsx';
import { LABELS } from '../../model/labels.ts';
import { timeTyped } from '../../model/moments.ts';
import { linkShown } from '../../model/recording.ts';
import { CommentBox } from '../CommentBox.tsx';
import { AudioIcon } from './AudioIcon.tsx';
import css from './LinkCard.module.css';
import { MomentList } from './MomentList.tsx';
import type { RecordingPaneProps } from './RecordingPane.tsx';
import type { Session } from './session.ts';
import type { Row } from './Transport.tsx';

type Props = Pick<RecordingPaneProps, 'session' | 'work' | 'rows' | 'onRevise'> &
  Pick<Parameters<typeof MomentList>[0], 'nameOf' | 'newest'>;

/** A link sent in place of a recording: it opens in a tab of its own, and comments go at a time typed in. With a recording
    in too, the comments are on that. */
export function LinkCard({ session, work, rows, onRevise, nameOf, newest }: Props) {
  const link = work.recording?.link;
  if (!link) return null;
  const { site, opens } = linkShown(link.url);
  return (
    <div className={css['card']}>
      <div className={css['head']}>
        <span className={css['cover']}>
          <AudioIcon name="link" size={28} />
        </span>
        <div>
          <h3>{site}</h3>
          <p>{[link.sent, link.url].filter(Boolean).join(' · ')}</p>
        </div>
        {opens && (
          <a className={css['open']} href={opens} target="_blank" rel="noopener noreferrer">
            {LABELS.openTab}
          </a>
        )}
      </div>
      {!session.card && (
        <MomentList session={session} nameOf={nameOf} newest={newest} title={LABELS.atTime}>
          {!session.isFirst && <AddAt session={session} rows={rows} />}
        </MomentList>
      )}
      {!session.card && onRevise && (
        <div className={css['ask']}>
          <div>
            <b>{LABELS.wantFile}</b>
            <p>{LABELS.wantFileWhy}</p>
          </div>
          <button type="button" onClick={() => onRevise(LABELS.askFileFix)}>
            {LABELS.askFile}
          </button>
        </div>
      )}
    </div>
  );
}

/** A time, a criterion and the words. */
function AddAt({ session, rows }: { readonly session: Session; readonly rows: readonly Row[] }) {
  const [at, setAt] = useState('0:00');
  const [row, setRow] = useState<RowId | ''>('');
  const [text, setText] = useState('');
  const [isRefused, setRefused] = useState(false);
  const isFull = session.now().moments.length >= MOST_MOMENTS;
  const add = () => {
    const time = timeTyped(at);
    setRefused(time === null);
    if (time === null) return;
    session.comments.add(time, row || null, text);
    setText('');
  };
  const choices: readonly { readonly id: RowId | ''; readonly name: string }[] = [
    { id: '', name: LABELS.noCriterion },
    ...rows.map(({ rowId, name }) => ({ id: rowId, name })),
  ];
  return (
    <>
      <div className={css['add']}>
        <label>
          {LABELS.at}
          <input value={at} inputMode="numeric" data-keys="question" onChange={({ target }) => setAt(target.value)} />
        </label>
        {rows.length > 0 && (
          <Picker isSmall label={LABELS.criterion} choices={choices} chosen={row} onChoose={setRow} />
        )}
        <CommentBox
          box={{ value: text, onChange: ({ target }) => setText(target.value), onBlur: () => undefined }}
          aria-label={LABELS.comment}
          placeholder={LABELS.yourComment}
          maxLength={LONGEST_MOMENT}
        />
        <button type="button" disabled={isFull} onClick={add}>
          {LABELS.add}
        </button>
      </div>
      {(isFull || text.length >= LONGEST_MOMENT) && (
        <p role="status" className={css['limit']}>
          {isFull ? LABELS.momentsFull : LABELS.momentLong}
        </p>
      )}
      {isRefused && (
        <p className={css['refused']} role="alert">
          {LABELS.timeRefused}
        </p>
      )}
    </>
  );
}
