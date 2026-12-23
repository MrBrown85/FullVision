import type { StudentRow } from '../../../data-api/classStudents.ts';
import { readStudentChoices, setDesignation } from '../../../data-api/classStudents.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { says } from '../model/students.ts';
import css from './DesignationChips.module.css';

/** A student's Ministry designations: a chip each, which its × takes away, and + for the ones they don't have. IEP and
    MOD show when a designation carries them. */
export function DesignationChips({ classId, row }: { readonly classId: ClassId; readonly row: StudentRow }) {
  const has = row.designations;
  const others = readStudentChoices().designations.filter(({ code }) => !has.some(each => each.code === code));
  return (
    <span className={css['chips']}>
      {has.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          className={css['chip']}
          title={`${code} — ${name}`}
          aria-label={`Remove ${code} ${name}`}
          onClick={event => {
            // The chip goes, so the keyboard is given to + first.
            event.currentTarget.parentElement?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
            setDesignation(classId, row.id, code, false);
          }}
        >
          <strong>{code}</strong> {name} <span aria-hidden="true">×</span>
        </button>
      ))}
      {has.some(({ iep }) => iep) && <span className={css['iep']}>IEP</span>}
      {has.some(({ modified }) => modified) && <span className={css['mod']}>MOD</span>}
      <ActionMenu
        label={says('Add a designation', row)}
        actions={others.map(({ code, name }) => ({
          name: `${code} ${name}`,
          onChoose: () => setDesignation(classId, row.id, code, true),
        }))}
      >
        +
      </ActionMenu>
    </span>
  );
}
