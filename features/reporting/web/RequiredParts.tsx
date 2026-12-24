import { useState } from 'react';
import type { RequiredPart } from '../model/basis.ts';
import { partOfStep } from '../model/bank.ts';
import { dayNamed, deadlineOf } from '../model/deadline.ts';
import { partSentence } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import { writeSentence } from '../model/act.ts';
import type { BoxKey } from '../model/parts.ts';
import { Calendar } from './Calendar.tsx';
import css from './RequiredParts.module.css';
import { WriteBox } from './WriteBox.tsx';
import { useWriting } from './writing.ts';

/** The parts an IE or goals comment must have, in the box each belongs to. */
export function RequiredParts({ parts, box }: { readonly parts: readonly RequiredPart[]; readonly box: BoxKey }) {
  return parts.map(part => <Part key={part.step} part={part} box={box} />);
}

function Part({ part, box }: { readonly part: RequiredPart; readonly box: BoxKey }) {
  const { sheet, light, lit } = useWriting();
  const key = sheet.lines[part.at]?.key ?? '';
  return (
    <div
      className={css['part']}
      data-asks={part.asks !== '' || undefined}
      data-lit={(key !== '' && lit === key) || undefined}
      onPointerEnter={() => light(key)}
      onPointerLeave={() => light('')}
    >
      <span className={css['name']}>
        {part.name}
        <span className={css['required']}>{LABELS.required}</span>
      </span>
      <div className={css['said']}>
        {part.text && <p title={part.source}>{part.text}</p>}
        {part.asks && <p className={css['asks']}>{part.asks}</p>}
        {part.canWrite && <WriteIt part={part} box={box} />}
      </div>
      {part.isDeadline && <PickDate />}
    </div>
  );
}

/** A part with no sentence: the teacher writes one here, or finds one in the bank. */
function WriteIt({ part, box }: { readonly part: RequiredPart; readonly box: BoxKey }) {
  const { desk, tell, openBank } = useWriting();
  const [isOpen, setIsOpen] = useState(false);
  if (!isOpen) {
    return (
      <button type="button" className={css['write']} title={part.source} onClick={() => setIsOpen(true)}>
        {partSentence(part.name)}
      </button>
    );
  }
  return (
    <WriteBox
      addName={LABELS.addHere}
      onAdd={text => tell(writeSentence(desk, box, text, part.step))}
      onClose={() => setIsOpen(false)}
    >
      <button
        type="button"
        className={css['write']}
        onClick={event => openBank(partOfStep(part.step) ?? 'grade', event.currentTarget)}
      >
        {LABELS.browse}
      </button>
    </WriteBox>
  );
}

function PickDate() {
  const { desk } = useWriting();
  const [isOpen, setIsOpen] = useState(false);
  const picked = deadlineOf(desk);
  return (
    <span className={css['date']}>
      <button
        type="button"
        data-deadline
        className={css['pick']}
        title={LABELS.pickDateTip}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(true)}
      >
        {picked ? dayNamed(picked) : LABELS.pickDate}
      </button>
      {isOpen && <Calendar onClose={() => setIsOpen(false)} />}
    </span>
  );
}
