import type { Ref } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { LABELS } from '../model/labels.ts';
import css from './AddStudents.module.css';
import { ImportAgain, ImportFirst, useClassList } from './ImportRoster.tsx';
import type { Imported } from './useImport.ts';

interface Props {
  readonly site: string;
  readonly classId: ClassId;
  readonly onDone: (imported: Imported) => void;
  /** Opens Add Student's form. The tab draws it, so it stays open as the first student ends the empty class. */
  readonly onAdd: () => void;
}

/** The two ways to add students. */
export function AddButtons({
  site,
  classId,
  onDone,
  onAdd,
  addRef,
}: Props & { readonly addRef: Ref<HTMLButtonElement> }) {
  const list = useClassList();
  return (
    <>
      <div className={css['buttons']}>
        <button ref={list.opener} type="button" className={css['import']} onClick={list.read ? list.choose : list.open}>
          {LABELS.importRoster}
        </button>
        <button ref={addRef} type="button" className={css['add']} onClick={onAdd}>
          {LABELS.addStudent}
        </button>
      </div>
      {list.isOpen && <ImportAgain {...{ classId, list, site, onDone }} />}
      {list.picker}
    </>
  );
}

/** A class with no students yet. */
export function AddStudents({ site, classId, onDone, onAdd }: Props) {
  const list = useClassList();
  return (
    <>
      <ImportFirst {...{ classId, list, site, onDone }} onType={onAdd} />
      {list.picker}
    </>
  );
}
