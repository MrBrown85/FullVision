import { useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { ClassId } from '../../../data-api/ids.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import css from './AddObservation.module.css';
import { Parting, PickedChip, RowName } from './Chips.tsx';
import { NoteBox } from './NoteBox.tsx';
import { NoteDetails } from './NoteDetails.tsx';
import { SaveStarter } from './SaveStarter.tsx';
import { TypeChips } from './TypeChips.tsx';
import type { About, Writing } from './useNote.ts';
import { useNote } from './useNote.ts';

interface Props {
  readonly classId: ClassId;
  readonly about: About;
  /** The page of today's FullVision where starters are edited. */
  readonly startersPage: string;
  readonly onFlag: () => void;
  readonly onClose: () => void;
}

/** Add Observation: what the teacher noticed about a student, written over the page. */
export function AddObservation(props: Props) {
  const { student, assessment } = props.about;
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={props.onClose}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <div>
              <Heading slot="title" className={css['title'] ?? ''}>
                Add Observation
              </Heading>
              <p className={css['about']}>
                {student.name}
                {assessment && ` · ${assessment.title || 'Untitled'}`}
              </p>
            </div>
            <button type="button" className={css['close']} aria-label="Close" onClick={props.onClose}>
              ✕
            </button>
          </header>
          <Strip {...props} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function Strip({ classId, about, startersPage, onFlag, onClose }: Props) {
  const writing = useNote(classId, about, onClose);
  const [isSaving, setIsSaving] = useState(false);
  const { student, note, set } = writing;
  // In a tab of its own, so the note isn't lost.
  const editStarters = () => void window.open(startersPage, '_blank', 'noopener');
  return (
    <div className={css['strip']}>
      <div className={css['who']}>
        <RowName>Student</RowName>
        <PickedChip kind="student" name={student.name} picture={<StudentPicture {...student} isSmall />} />
        <Parting />
        <TypeChips chosen={note.type} onChoose={type => set({ type })} />
      </div>
      <NoteBox writing={writing} onEditStarters={editStarters} />
      <NoteDetails
        classId={classId}
        writing={writing}
        onEditStarters={editStarters}
        onSaveStarter={() => setIsSaving(true)}
      />
      <After writing={writing} onFlag={onFlag} />
      {isSaving && <SaveStarter writing={writing} onClose={() => setIsSaving(false)} />}
    </div>
  );
}

/** What is said once it is added: why it wasn't, or, after a concern, whether to flag the student. */
function After({ writing, onFlag }: { readonly writing: Writing; readonly onFlag: () => void }) {
  const { problem, asksToFlag, student, dontFlag, focus } = writing;
  if (problem?.words)
    return (
      <p role="alert" className={css['problem']}>
        {problem.words}
      </p>
    );
  if (!asksToFlag) return null;
  const notNow = () => {
    dontFlag();
    focus();
  };
  return (
    <div role="status" className={css['after']}>
      Concern added.
      <button type="button" className={css['flag']} onClick={onFlag}>
        Flag {student.shortName}
      </button>
      <button type="button" className={css['notNow']} onClick={notNow}>
        Not Now
      </button>
    </div>
  );
}
