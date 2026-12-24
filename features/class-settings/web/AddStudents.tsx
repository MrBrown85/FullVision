import { LABELS } from '../model/labels.ts';
import css from './AddStudents.module.css';
import { ImportAgain, ImportFirst, useClassList } from './ImportRoster.tsx';

/** The two ways to add students. TEMPORARY until 2027-06-30: Add Student opens today's page (`today`), until its form is
    here. */
export function AddButtons({ today }: { readonly today: string }) {
  const list = useClassList();
  return (
    <>
      <div className={css['buttons']}>
        <button ref={list.opener} type="button" className={css['import']} onClick={list.read ? list.choose : list.open}>
          {LABELS.importRoster}
        </button>
        <a className={css['add']} href={today}>
          {LABELS.addStudent}
        </a>
      </div>
      {list.isOpen && <ImportAgain list={list} today={today} />}
      {list.picker}
    </>
  );
}

/** A class with no students yet. */
export function AddStudents({ today }: { readonly today: string }) {
  const list = useClassList();
  return (
    <>
      <ImportFirst list={list} today={today} />
      {list.picker}
    </>
  );
}
