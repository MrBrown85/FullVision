import { useState } from 'react';
import { keepHabitNote, rate } from '../model/act.ts';
import { changeNote } from '../model/changeNote.ts';
import { readChecked } from '../model/checks.ts';
import { alikeTip, alikeWords, areMarked, gradeNow, isAfterPronouns, rateItAs } from '../model/composed.ts';
import { LABELS } from '../model/labels.ts';
import type { Twin } from '../model/notes.ts';
import { bothComments, habitNote, twinOf } from '../model/notes.ts';
import { Box } from '../../../ui/Box.tsx';
import { readHeadGrade } from '../../../data-api/commentFacts.ts';
import { ChangeCard } from './ChangeCard.tsx';
import css from './CommentNotes.module.css';
import { useWriting } from './writing.ts';

/** An approved comment that no longer matches: what changed since, and what is true now. */
export function ApprovedChanges({ approvedOn }: { readonly approvedOn: string }) {
  const { desk } = useWriting();
  const checked = readChecked(desk.place);
  const { changes, gradeHolds } = checked;
  if (!desk.isApproved || !changes.length) return isAfterPronouns(desk) ? <Note words={LABELS.pronounsSince} /> : null;
  const { grade } = readHeadGrade(desk.place, desk.facts);
  const isMarks = changes.some(({ kind }) => kind === 'marks');
  const now = isMarks ? gradeNow(grade, gradeHolds) : '';
  return (
    <div className={css['changes']}>
      <Note words={changeNote(checked, approvedOn)} />
      {changes.map((change, i) => (
        <ChangeCard key={change.before} change={change} all={changes} note={i === 0 ? now : ''} />
      ))}
      <p className={css['hint']}>{LABELS.clearsApproval}</p>
    </div>
  );
}

const Note = ({ words }: { readonly words: string }) => (
  <p role="status" className={css['note']}>
    {words}
  </p>
);

/** The comment says work comes in on time, and some is missing. Lowering the rating changes no mark. */
export function HabitNote() {
  const { desk } = useWriting();
  const note = habitNote(desk);
  if (!note) return null;
  return (
    <div role="status" className={css['note']}>
      <span>{note.words}</span>
      <button type="button" className={css['link']} onClick={() => rate(desk, 'completes', note.lower)}>
        {rateItAs(note.lowerWord)}
      </button>
      <button type="button" className={css['link']} onClick={() => keepHabitNote(desk)}>
        {LABELS.keepIt}
      </button>
    </div>
  );
}

/** Too like a classmate's comment. It stops nothing. */
export function TwinNote() {
  const { desk } = useWriting();
  const twin = twinOf(desk);
  const [isOpen, setIsOpen] = useState(false);
  if (!twin) return null;
  return (
    <div role="status" className={css['note']}>
      <span>{alikeWords(twin)}</span>
      <button
        type="button"
        className={css['link']}
        aria-haspopup="dialog"
        title={alikeTip(twin)}
        onClick={() => setIsOpen(true)}
      >
        {LABELS.showBoth}
      </button>
      {isOpen && <Both twin={twin} onClose={() => setIsOpen(false)} />}
    </div>
  );
}

function Both({ twin, onClose }: { readonly twin: Twin; readonly onClose: () => void }) {
  const { desk } = useWriting();
  return (
    <Box title={LABELS.bothComments} wide={720} head={<Done onClose={onClose} />} onClose={onClose}>
      <p className={css['hint']}>{areMarked(twin)}</p>
      <div className={css['both']}>
        {bothComments(desk, twin).map(({ name, grade, sentences }) => (
          <section key={name}>
            <h3 className={css['name']}>
              {name} <span>{grade}</span>
            </h3>
            <p>
              {sentences.map(({ text, isShared }, i) => (
                <span key={i}>{isShared ? <mark className={css['shared']}>{text}</mark> : text} </span>
              ))}
            </p>
          </section>
        ))}
      </div>
    </Box>
  );
}

export const Done = ({ onClose }: { readonly onClose: () => void }) => (
  <button type="button" className={css['done']} onClick={onClose}>
    {LABELS.done}
  </button>
);
