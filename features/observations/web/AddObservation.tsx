import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import css from './AddObservation.module.css';
import { LABELS } from '../model/labels.ts';
import { aboutWords } from '../model/note.ts';
import { NoteStrip } from './NoteStrip.tsx';
import type { About } from './useNote.ts';
import { useNote } from './useNote.ts';

interface Props {
  readonly classId: ClassId;
  readonly about: About;
  /** The page of today's FullVision where starters are edited. */
  readonly startersPage: string;
  readonly onFlag: (student: Student) => void;
  readonly onClose: () => void;
}

/** Add Observation: what the teacher noticed about a student, written over the page. */
export function AddObservation(props: Props) {
  const { students, assessment, canChange = false } = props.about;
  return (
    <ModalOverlay className={css['behind'] ?? ''} isOpen isDismissable onOpenChange={props.onClose}>
      <Modal className={css['box'] ?? ''}>
        <Dialog className={css['inside'] ?? ''}>
          <header className={css['head']}>
            <div>
              <Heading slot="title" className={css['title'] ?? ''}>
                {LABELS.addObservation}
              </Heading>
              <p className={css['about']}>
                {aboutWords(students, assessment && (assessment.title || 'Untitled'), canChange)}
              </p>
            </div>
            <CloseButton label={LABELS.close} onClose={props.onClose} />
          </header>
          <Strip {...props} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function Strip({ classId, about, startersPage, onFlag, onClose }: Props) {
  const writing = useNote(classId, about, onClose);
  // In a tab of its own, so the note isn't lost.
  const editStarters = () => void window.open(startersPage, '_blank', 'noopener');
  return (
    <NoteStrip classId={classId} writing={writing} onEditStarters={editStarters} onFlag={onFlag} onFlagged={onClose} />
  );
}
