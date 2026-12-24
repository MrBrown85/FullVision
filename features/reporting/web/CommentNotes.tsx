import { useState } from 'react';
import { keepHabitNote, rate } from '../model/act.ts';
import { changeNote } from '../model/changeNote.ts';
import { readChecked } from '../model/checks.ts';
import type { Desk } from '../model/desk.ts';
import { LABELS } from '../model/labels.ts';
import type { Twin } from '../model/notes.ts';
import { bothComments, habitNote, twinOf } from '../model/notes.ts';
import { isSamePronouns } from '../model/who.ts';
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
  const now = isMarks ? `The grade is now ${grade}.${gradeHolds ? ' The grade sentence still holds.' : ''}` : '';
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

/** The pronouns changed after an approval, which has since come off. */
const isAfterPronouns = ({ isApproved, saved, facts }: Desk): boolean => {
  const { approved_at, pronouns } = saved.record ?? {};
  return (
    !isApproved &&
    Boolean(approved_at && pronouns) &&
    pronouns !== undefined &&
    !isSamePronouns(pronouns, facts.pronouns)
  );
};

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
        {`Rate It ${note.lowerWord}`}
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
      <span>
        {`${twin.countWord} of these sentences are also in ${twin.name}’s comment. Press ${LABELS.generateAgain} for another version, or change a sentence.`}
      </span>
      <button
        type="button"
        className={css['link']}
        aria-haspopup="dialog"
        title={`Shows this comment beside ${twin.name}’s, with the ${twin.count} shared sentences marked.`}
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
      <p className={css['hint']}>{`${twin.countWord} shared sentences are marked.`}</p>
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
