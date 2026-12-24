import { useRef, useState } from 'react';
import { Picker } from '../../../ui/Picker.tsx';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import type { Added } from '../model/importPlan.ts';
import { nameSaid } from '../model/importMatch.ts';
import css from './Import.module.css';
import parts from './Parts.module.css';
import type { Importing } from './useImport.ts';

const SHOWN = 10;
const PRONOUNS = ['he/him', 'she/her', 'they/them', 'none'].map(id => ({
  id,
  name: id === 'none' ? IMPORT_LABELS.none : id,
}));

/** The details the file has for anyone. */
function columnsIn(added: readonly Added[]) {
  const has = (what: 'preferred' | 'pronouns' | 'number' | 'born') => added.some(({ student }) => student[what]);
  const isSuggested = added.some(({ student }) => student.isFromGender);
  return [
    ...(has('preferred') ? [{ id: 'preferred' as const, name: IMPORT_LABELS.preferred }] : []),
    ...(has('pronouns') || isSuggested
      ? [{ id: 'pronouns' as const, name: isSuggested ? IMPORT_LABELS.fromGender : IMPORT_LABELS.pronouns }]
      : []),
    ...(has('number') ? [{ id: 'number' as const, name: IMPORT_LABELS.number }] : []),
    ...(has('born') ? [{ id: 'born' as const, name: IMPORT_LABELS.born }] : []),
  ];
}

/** The students a first list adds, ten of them until all are asked for. */
export function ImportList({ importing }: { readonly importing: Importing }) {
  const { plan, tick } = importing;
  const { added } = plan;
  const [isAll, setIsAll] = useState(false);
  const columns = columnsIn(added);
  const areOn = added.every(({ isOn }) => isOn);
  return (
    <div className={css['scroll']}>
      <table className={css['list']}>
        <thead>
          <tr>
            <th scope="col">
              <input
                type="checkbox"
                aria-label={IMPORT_LABELS.all}
                checked={areOn}
                onChange={() =>
                  tick(
                    added.map(({ key }) => key),
                    !areOn,
                  )
                }
              />
            </th>
            {[IMPORT_LABELS.lastName, IMPORT_LABELS.firstName, ...columns.map(({ name }) => name)].map(name => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(isAll ? added : added.slice(0, SHOWN)).map(each => (
            <Row key={each.key} added={each} columns={columns} importing={importing} />
          ))}
        </tbody>
      </table>
      {!isAll && added.length > SHOWN && (
        <button type="button" className={parts['link']} onClick={() => setIsAll(true)}>
          Show All {added.length}
        </button>
      )}
    </div>
  );
}

function Row(props: {
  readonly added: Added;
  readonly columns: readonly { readonly id: 'preferred' | 'pronouns' | 'number' | 'born' }[];
  readonly importing: Importing;
}) {
  const { added, columns, importing } = props;
  const { key, isOn, student } = added;
  const { line, isFromGender, pronouns } = student;
  const row = useRef<HTMLTableRowElement>(null);
  const choose = (to: string) => {
    importing.fix(line, 'pronouns', to === 'none' ? '' : to);
    // On to the next student's, and after the last to Add.
    const next = row.current?.nextElementSibling?.querySelector('select');
    (next ?? document.querySelector<HTMLElement>('button[data-fix]'))?.focus();
  };
  return (
    <tr ref={row}>
      <td>
        <input
          type="checkbox"
          aria-label={`Add ${nameSaid(student)}`}
          checked={isOn}
          onChange={() => importing.tick([key], !isOn)}
        />
      </td>
      <th scope="row">{student.lastName}</th>
      <th scope="row">{student.firstName}</th>
      {columns.map(({ id }) => (
        <td key={id}>
          {id === 'pronouns' && isFromGender ? (
            <Picker
              label={`Pronouns for ${nameSaid(student)}`}
              isSmall
              choices={PRONOUNS}
              chosen={pronouns || 'none'}
              onChoose={choose}
            />
          ) : (
            student[id]
          )}
        </td>
      ))}
    </tr>
  );
}
