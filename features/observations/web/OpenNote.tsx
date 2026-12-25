import { useEffectEvent, useLayoutEffect, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { setFlagged } from '../../../data-api/students.ts';
import { UndoMessage } from '../../../ui/UndoMessage.tsx';
import { LABELS } from '../model/labels.ts';
import { flaggedWords } from '../model/note.ts';
import { NoteStrip } from './NoteStrip.tsx';
import css from './Observations.module.css';
import type { About, Pressed } from './useNote.ts';
import { useNote } from './useNote.ts';

const NOBODY = { students: [], assessment: null, canChange: true, isAlwaysOpen: true } as const;

/** A box that is open on the page itself: the one at the top of Observations, where a press on a name in the class list
    puts that student in it, or one `about` a student. */
export function OpenNote(props: {
  readonly classId: ClassId;
  readonly about?: About;
  readonly pressed?: Pressed | null;
  /** What the empty box says, in place of its own hint. */
  readonly hint?: string;
  readonly onEditStarters: () => void;
}) {
  const { classId, about = NOBODY, pressed } = props;
  const [flagged, setFlaggedNow] = useState<readonly Student[]>([]);
  const writing = useNote(classId, about, () => {});
  const press = useEffectEvent(writing.press);
  // Before anything more can be typed: words typed on an older draft would drop the student.
  useLayoutEffect(() => {
    if (pressed) press(pressed);
  }, [pressed]);
  const flag = (student: Student) => {
    setFlagged(classId, student.id, true);
    setFlaggedNow([...flagged, student]);
  };
  const unflag = () => {
    for (const { id } of flagged) setFlagged(classId, id, false);
    setFlaggedNow([]);
  };
  return (
    <section className={css['note']} aria-label={LABELS.addObservation}>
      <NoteStrip
        classId={classId}
        writing={writing}
        hint={props.hint}
        onEditStarters={props.onEditStarters}
        onFlag={flag}
        onFlagged={writing.focus}
      />
      {flagged.length > 0 && (
        <UndoMessage
          key={flagged.length}
          words={flaggedWords(flagged)}
          onUndo={unflag}
          onGone={() => setFlaggedNow([])}
        />
      )}
    </section>
  );
}
