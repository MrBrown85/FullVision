import type { ReactNode } from 'react';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import { nameSaid } from '../model/importMatch.ts';
import { counted } from '../model/importPlan.ts';
import css from './Import.module.css';
import parts from './Parts.module.css';
import type { Importing } from './useImport.ts';

interface Item {
  readonly key: string;
  readonly isOn: boolean;
}

function Group<T extends Item>(props: {
  readonly title: string;
  readonly items: readonly T[];
  readonly draw: (item: T) => ReactNode;
  readonly note?: string;
  readonly importing: Importing;
}) {
  const { title, items, draw, note, importing } = props;
  if (!items.length) return null;
  return (
    <section className={css['group']}>
      <h3>
        {title} ({items.length})
      </h3>
      {items.map(item => (
        <label key={item.key} className={css['change']}>
          <input type="checkbox" checked={item.isOn} onChange={() => importing.tick([item.key], !item.isOn)} />
          {draw(item)}
        </label>
      ))}
      {note && <p className={parts['hint']}>{note}</p>}
    </section>
  );
}

const Person = ({ name, number }: { readonly name: string; readonly number: string }) => (
  <>
    <strong>{name}</strong>
    <small>{number}</small>
  </>
);

/** What the file changes in a class with students, in groups. Each can be unticked. */
export function ImportGroups({ importing }: { readonly importing: Importing }) {
  const { added, renamed, missing, same } = importing.plan;
  return (
    <div className={css['groups']}>
      <div>
        <Group
          title={IMPORT_LABELS.newHere}
          items={added}
          draw={({ student }) => <Person name={nameSaid(student)} number={student.number} />}
          importing={importing}
        />
        <Group
          title={IMPORT_LABELS.nameChanged}
          items={renamed}
          draw={({ row, student }) => (
            <>
              <s>{row.fullName}</s> <Person name={nameSaid(student)} number={row.number} />
            </>
          )}
          note={IMPORT_LABELS.sameNumber}
          importing={importing}
        />
        <Group
          title={IMPORT_LABELS.notInFile}
          items={missing}
          draw={({ row }) => (
            <>
              <strong>{row.fullName}</strong>
              <span>· {IMPORT_LABELS.withdrawThem}</span>
              <small>{row.number}</small>
            </>
          )}
          note={IMPORT_LABELS.leftStay}
          importing={importing}
        />
      </div>
      <div>
        <Updated importing={importing} />
        {same > 0 && (
          <section className={css['group']}>
            <h3>{IMPORT_LABELS.upToDate}</h3>
            {counted(same, 'student', 'students')}, no changes
          </section>
        )}
      </div>
    </div>
  );
}

const Updated = ({ importing }: { readonly importing: Importing }) => (
  <Group
    title={IMPORT_LABELS.updated}
    items={importing.plan.updated}
    draw={({ row, details }) => (
      <>
        <strong>{row.fullName}</strong>
        {details.map(({ name, from, to }) => (
          <span key={name}>
            {name} {!to.startsWith('+') && <s>{from || 'blank'}</s>} {!to.startsWith('+') && '→'} {to}
          </span>
        ))}
      </>
    )}
    note={IMPORT_LABELS.neverClears}
    importing={importing}
  />
);
