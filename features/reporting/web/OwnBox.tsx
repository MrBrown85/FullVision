import type { KeyboardEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { keepOwn } from '../../../data-api/ownSentences.ts';
import { Picker } from '../../../ui/Picker.tsx';
import type { PartId } from '../model/bank.ts';
import { partName } from '../model/bank.ts';
import { LABELS } from '../model/labels.ts';
import type { OwnDraft } from '../model/own.ts';
import { beginOwn, isBound, ownCases, ownParts, readOwn, whyRefused } from '../model/own.ts';
import css from './OwnBox.module.css';
import { useWriting } from './writing.ts';

/** A sentence for My Bank: one of the comment's (`at`), or with `begun` a new one on the Comment Bank's sheet. */
export function OwnBox(props: {
  readonly at?: number;
  readonly begun?: OwnDraft;
  /** `id`: the sentence as the bank now has it. */
  readonly onKept?: (id: string, part: PartId) => void;
  readonly onClose: () => void;
}) {
  const { at = -1, begun, onKept, onClose } = props;
  const { desk } = useWriting();
  const [draft, setDraft] = useState(() => begun ?? beginOwn(desk, at));
  const own = readOwn(desk, draft);
  const canKeep = own.template !== null && !own.refused;
  const keep = () => {
    if (!own.template || own.refused) return;
    const id = keepOwn(own.template);
    onKept?.(id, draft.part);
    onClose();
  };
  return (
    <div className={css['box']} role="group" aria-label={LABELS.ownLabel}>
      <Words draft={draft} onType={text => setDraft({ ...draft, text })} onKeep={keep} onClose={onClose} />
      {!isBound(desk, draft) && <Under draft={draft} onChange={setDraft} />}
      <div aria-live="polite" className={css['said']}>
        {own.template && (
          <>
            <p>
              {LABELS.savedAs} {own.savedAs}
            </p>
            <p>{own.offered}</p>
          </>
        )}
        {(own.refused ? [own.refused] : own.advice).map(each => (
          <p key={each} className={css['advice']}>
            {each}
          </p>
        ))}
      </div>
      <div className={css['foot']}>
        <button type="button" className={css['cancel']} onClick={onClose}>
          {LABELS.cancel}
        </button>
        <button type="button" className={css['keep']} disabled={!canKeep} onClick={keep}>
          {begun ? `Add to ${partName(draft.part)}` : LABELS.save}
        </button>
      </div>
    </div>
  );
}

function Words(props: {
  readonly draft: OwnDraft;
  readonly onType: (text: string) => void;
  readonly onKeep: () => void;
  readonly onClose: () => void;
}) {
  const box = useRef<HTMLTextAreaElement>(null);
  useEffect(() => box.current?.focus(), []);
  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
    event.preventDefault();
    event.stopPropagation(); // Escape closes this, and not the sheet it is on
    if (event.key === 'Enter') props.onKeep();
    else props.onClose();
  };
  return (
    <textarea
      ref={box}
      rows={2}
      className={css['words']}
      aria-label={LABELS.ownLabel}
      value={props.draft.text}
      onChange={event => props.onType(event.target.value)}
      onKeyDown={press}
    />
  );
}

/** The part the sentence belongs under, and which students it is for. */
function Under({ draft, onChange }: { readonly draft: OwnDraft; readonly onChange: (draft: OwnDraft) => void }) {
  const { desk } = useWriting();
  const cases = ownCases(desk, draft.part, draft.at === null);
  const { part, caseId, refused } = draft;
  return (
    <>
      {refused && <p>{whyRefused(refused)}</p>}
      <div className={css['under']}>
        <span aria-hidden="true">{LABELS.belongsUnder}</span>
        <Picker
          isSmall
          label={LABELS.belongsUnder}
          choices={ownParts().map(({ id, name }) => ({ id, name }))}
          chosen={part}
          onChoose={next => onChange({ ...draft, part: next, caseId: '' })}
        />
        <span aria-hidden="true">{LABELS.usedFor}</span>
        <Picker
          isSmall
          label={LABELS.usedFor}
          choices={[{ id: '', name: LABELS.anyStudent }, ...cases]}
          chosen={caseId}
          onChoose={next => onChange({ ...draft, caseId: next })}
        />
      </div>
    </>
  );
}
