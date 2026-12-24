import { useLayoutEffect, useRef, useState } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { CloseButton } from '../../../ui/CloseButton.tsx';
import { AddChip } from '../../../ui/AddChip.tsx';
import { PickedChip } from '../../../ui/PickedChip.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import css from './AddObservation.module.css';
import { LABELS } from '../model/labels.ts';
import { aboutWords } from '../model/note.ts';
import { Parting, RowName } from './Chips.tsx';
import { StudentList } from './lists.tsx';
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
  const [isSaving, setIsSaving] = useState(false);
  // In a tab of its own, so the note isn't lost.
  const editStarters = () => void window.open(startersPage, '_blank', 'noopener');
  return (
    <div className={css['strip']}>
      <Who writing={writing} />
      <NoteBox writing={writing} onEditStarters={editStarters} />
      <NoteDetails
        classId={classId}
        writing={writing}
        onEditStarters={editStarters}
        onSaveStarter={() => setIsSaving(true)}
      />
      <After writing={writing} onFlag={onFlag} onDone={onClose} />
      {isSaving && <SaveStarter writing={writing} onClose={() => setIsSaving(false)} />}
    </div>
  );
}

/** Where the list of students opens: under its button, which goes along the row, and down it, as names are added. */
function useListPlace({ isPicking, students }: Writing['who']) {
  const row = useRef<HTMLDivElement>(null);
  const add = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const [on, box] = [add.current?.getBoundingClientRect(), row.current?.getBoundingClientRect()];
    if (isPicking && on && box) setAt({ left: on.left - box.left, top: on.bottom - box.top + 4 });
  }, [isPicking, students]);
  return { row, add, at };
}

/** Whom it is about, and what type it is. */
function Who({ writing }: { readonly writing: Writing }) {
  const { who, note, set, focus } = writing;
  const { row, add, at } = useListPlace(who);
  const toAdd = () => add.current?.querySelector('button')?.focus();
  const close = (to: 'note' | 'button' | null) => {
    who.setIsPicking(false);
    if (to === 'note') focus();
    if (to === 'button') toAdd();
  };
  const remove = (student: Student) => {
    who.toggle(student);
    toAdd(); // the × that had the keyboard goes
  };
  return (
    <div ref={row} className={css['who']}>
      <RowName>{LABELS.student}</RowName>
      {who.students.map(student => (
        <PickedChip
          key={student.id}
          kind="student"
          name={student.name}
          picture={<StudentPicture {...student} isSmall />}
          {...(who.canChange && { onRemove: () => remove(student) })}
        />
      ))}
      {who.canChange && (
        <>
          <span ref={add}>
            <AddChip
              name={LABELS.student}
              label={who.students.length ? 'Add a student' : LABELS.selectStudents}
              isOpen={who.isPicking}
              onPress={() => who.setIsPicking(!who.isPicking)}
            />
          </span>
          <span className={css['hint']}>or type @name</span>
        </>
      )}
      <Parting />
      <TypeChips chosen={note.type} onChoose={type => set({ type })} />
      {who.isPicking && <StudentList writing={writing} at={at} onClose={close} />}
    </div>
  );
}

/** What is said once it is added: why it wasn't, or, after a concern, whether to flag each student. */
function After(props: {
  readonly writing: Writing;
  readonly onFlag: (student: Student) => void;
  readonly onDone: () => void;
}) {
  const { problem, toFlag, setToFlag, focus } = props.writing;
  if (problem?.words)
    return (
      <p role="alert" className={css['problem']}>
        {problem.words}
      </p>
    );
  if (!toFlag.length) return null;
  const flag = (student: Student) => {
    const left = toFlag.filter(({ id }) => id !== student.id);
    props.onFlag(student);
    setToFlag(left);
    if (!left.length) props.onDone();
  };
  const notNow = () => {
    setToFlag([]);
    focus();
  };
  return (
    <div role="status" className={css['after']}>
      {LABELS.concernAdded}
      {toFlag.map(student => (
        <button key={student.id} type="button" className={css['flag']} onClick={() => flag(student)}>
          {LABELS.flag} {student.shortName}
        </button>
      ))}
      <button type="button" className={css['notNow']} onClick={notNow}>
        {LABELS.notNow}
      </button>
    </div>
  );
}
