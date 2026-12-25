import { useLayoutEffect, useRef, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { AddChip } from '../../../ui/AddChip.tsx';
import { PickedChip } from '../../../ui/PickedChip.tsx';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import { Parting, RowName } from './Chips.tsx';
import { StudentList } from './lists.tsx';
import { NoteBox } from './NoteBox.tsx';
import { NoteDetails } from './NoteDetails.tsx';
import css from './NoteStrip.module.css';
import { SaveStarter } from './SaveStarter.tsx';
import { TypeChips } from './TypeChips.tsx';
import type { Writing } from './useNote.ts';

/** Where a note is written: whom it is about, its words, and what goes with them. */
export function NoteStrip(props: {
  readonly classId: ClassId;
  readonly writing: Writing;
  readonly hint?: string | undefined;
  readonly onEditStarters: () => void;
  readonly onFlag: (student: Student) => void;
  /** After a concern, everyone offered has been flagged. */
  readonly onFlagged: () => void;
}) {
  const { classId, writing, onEditStarters } = props;
  const [isSaving, setIsSaving] = useState(false);
  return (
    <div className={css['strip']}>
      <Who writing={writing} />
      <NoteBox writing={writing} hint={props.hint} onEditStarters={onEditStarters} />
      <NoteDetails
        classId={classId}
        writing={writing}
        onEditStarters={onEditStarters}
        onSaveStarter={() => setIsSaving(true)}
      />
      <After writing={writing} onFlag={props.onFlag} onDone={props.onFlagged} />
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
