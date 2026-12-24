import type { ReactNode } from 'react';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { deleteObservation } from '../../../data-api/deletedObservation.ts';
import type { FollowUpWords } from '../../../data-api/followUps.ts';
import { deleteFollowUp, saveFollowUp } from '../../../data-api/followUps.ts';
import type { ClassId, FollowUpId, ObservationId, StudentId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { OpenNote } from '../model/edit.ts';
import { keyNow, readNote } from '../model/edit.ts';
import { deleteQuestion } from '../model/followUps.ts';
import { LABELS } from '../model/labels.ts';
import { EditObservation } from './EditObservation.tsx';
import { FollowUpBox } from './FollowUpBox.tsx';

/** One student's copy of a note, as its card names it. */
export interface Target {
  readonly studentId: StudentId;
  readonly id: ObservationId;
}

interface Opened {
  readonly target: Target;
  /** The teacher has asked for a private note's words. */
  readonly isShown: boolean;
  readonly isEditing: boolean;
  readonly followUp: { readonly id: FollowUpId | null } | null;
  /** Gives the keyboard back to the page. */
  readonly onClosed: () => void;
}

interface Told {
  /** A follow-up was saved, so its card's list shows it. `isResolved`: it closed a Concern. */
  readonly onFollowUp?: (key: string, isResolved: boolean) => void;
  /** The card has gone. */
  readonly onDeleted?: () => void;
}

/** Changing a note, deleting it, and its follow-ups, for any page that lists some: put `box` on the screen. */
export function useEditObservation(classId: ClassId, told: Told = {}) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const question = useQuestion();
  const target = opened?.target;
  const open = useDoor(() =>
    target ? readNote(classId, target.studentId, target.id, opened.isShown ? [keyNow(target)] : []) : null,
  );
  const close = () => {
    flushSync(() => setOpened(null));
    opened?.onClosed();
  };
  /** One with follow-ups asks first. Undo is offered over every page (app/DeletedNote.tsx). */
  const remove = async (which: Target, count: number) => {
    const asks = deleteQuestion(count);
    if (asks && !(await question.ask({ ...asks, yes: LABELS.delete, isDanger: true }))) return;
    flushSync(() => {
      setOpened(null);
      deleteObservation({ classId, studentId: which.studentId, id: which.id });
    });
    told.onDeleted?.();
  };
  const box: ReactNode = (
    <>
      {opened && open && (
        <Windows
          classId={classId}
          opened={opened}
          open={open}
          onOpened={setOpened}
          onClose={close}
          onDelete={() => void remove(opened.target, open.note.followUps.length).catch(reportError)}
          told={told}
        />
      )}
      {question.box}
    </>
  );
  return {
    box,
    edit: (which: Target, isShown: boolean, onClosed: () => void) =>
      setOpened({ target: which, isShown, onClosed, isEditing: true, followUp: null }),
    followUp: (which: Target, id: FollowUpId | null, isShown: boolean, onClosed: () => void) =>
      setOpened({ target: which, isShown, onClosed, isEditing: false, followUp: { id } }),
    remove: (which: Target, count: number) => void remove(which, count).catch(reportError),
  };
}

/** The edit window, and a follow-up over it or by itself. */
function Windows(props: {
  readonly classId: ClassId;
  readonly opened: Opened;
  readonly open: OpenNote;
  readonly onOpened: (opened: Opened) => void;
  readonly onClose: () => void;
  readonly onDelete: () => void;
  readonly told: Told;
}) {
  const { classId, opened, open, onOpened, onClose } = props;
  const { followUp, isEditing } = opened;
  const question = useQuestion();
  const { id } = open.note;
  const closeFollowUp = () => (isEditing ? onOpened({ ...opened, followUp: null }) : onClose());
  const save = (words: FollowUpWords) => {
    if (!followUp || !saveFollowUp(classId, id, followUp.id, words)) return;
    props.told.onFollowUp?.(keyNow(open.note), open.note.type === 'concern' && words.kind === 'resolved');
    closeFollowUp();
  };
  const remove = async () => {
    const asks = { title: LABELS.deleteFollowUp, message: LABELS.deleteFollowUpWhy, yes: LABELS.delete };
    if (!followUp?.id || !(await question.ask({ ...asks, isDanger: true }))) return;
    deleteFollowUp(classId, id, followUp.id);
    closeFollowUp();
  };
  return (
    <>
      {isEditing && (
        <EditObservation
          classId={classId}
          open={open}
          onShow={() => onOpened({ ...opened, isShown: true })}
          onFollowUp={which => onOpened({ ...opened, followUp: { id: which } })}
          onDelete={props.onDelete}
          onClose={onClose}
        />
      )}
      {followUp && (
        <FollowUpBox
          open={open}
          was={open.note.followUps.find(each => each.id === followUp.id) ?? null}
          onSave={save}
          onDelete={() => void remove().catch(reportError)}
          onClose={closeFollowUp}
        />
      )}
      {question.box}
    </>
  );
}
