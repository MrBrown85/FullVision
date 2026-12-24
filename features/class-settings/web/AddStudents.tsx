import { useRef, useState } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import css from './AddStudents.module.css';
import { AddStudentForm } from './AddStudentForm.tsx';
import { ImportAgain, ImportFirst, useClassList } from './ImportRoster.tsx';
import type { Imported } from './useImport.ts';

interface Props {
  readonly today: string;
  readonly classId: ClassId;
  readonly onDone: (imported: Imported) => void;
}

/** The two ways to add students. */
export function AddButtons({ today, classId, onDone }: Props) {
  const list = useClassList();
  const [isAdding, setIsAdding] = useState(false);
  const add = useRef<HTMLButtonElement>(null);
  const close = () => {
    setIsAdding(false);
    add.current?.focus();
  };
  return (
    <>
      <div className={css['buttons']}>
        <button ref={list.opener} type="button" className={css['import']} onClick={list.read ? list.choose : list.open}>
          {LABELS.importRoster}
        </button>
        <button ref={add} type="button" className={css['add']} onClick={() => setIsAdding(true)}>
          {LABELS.addStudent}
        </button>
      </div>
      {isAdding && <AddStudentForm classId={classId} onClose={close} />}
      {list.isOpen && <ImportAgain {...{ classId, list, today, onDone }} />}
      {list.picker}
    </>
  );
}

/** A class with no students yet. */
export function AddStudents({ today, classId, onDone }: Props) {
  const list = useClassList();
  const [isAdding, setIsAdding] = useState(false);
  return (
    <>
      {isAdding && <AddStudentForm classId={classId} onClose={() => setIsAdding(false)} />}
      <ImportFirst {...{ classId, list, today, onDone }} onType={() => setIsAdding(true)} />
      {list.picker}
    </>
  );
}
