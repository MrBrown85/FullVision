import type { StudentRow } from '../../../data-api/classStudents.ts';
import { readDesignations } from '../../../data-api/classStudents.ts';
import { ActionMenu } from '../../../ui/ActionMenu.tsx';
import { LABELS } from '../model/labels.ts';
import { says } from '../model/students.ts';
import css from './DesignationChips.module.css';

/** A student's Ministry designations: a chip each, which its × takes away, and + for the ones they don't have. IEP and
    MOD show when a designation carries them. */
export function DesignationChips(props: {
  readonly row: StudentRow;
  readonly onGive: (code: string, has: boolean) => void;
}) {
  const { row, onGive } = props;
  const has = row.designations;
  const others = readDesignations().filter(({ code }) => !has.some(each => each.code === code));
  return (
    <span className={css['chips']}>
      {has.map(({ code, name }) => (
        <button
          key={code}
          type="button"
          className={css['chip']}
          title={`${code} — ${name}`}
          aria-label={`${LABELS.remove} ${code} ${name}`}
          onClick={event => {
            // The chip goes, so the keyboard is given to + first.
            event.currentTarget.parentElement?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
            onGive(code, false);
          }}
        >
          <strong>{code}</strong> <span className={css['name']}>{name}</span> <span aria-hidden="true">×</span>
        </button>
      ))}
      {has.some(({ iep }) => iep) && <span className={css['iep']}>{LABELS.iep}</span>}
      {has.some(({ modified }) => modified) && <span className={css['mod']}>{LABELS.modified}</span>}
      <ActionMenu
        label={says(LABELS.addDesignation, row)}
        actions={others.map(({ code, name }) => ({
          name: `${code} ${name}`,
          onChoose: () => onGive(code, true),
        }))}
      >
        +
      </ActionMenu>
    </span>
  );
}
