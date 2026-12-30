import { Segments } from '../../../ui/Segments.tsx';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import type { AskedRow } from '../model/importMatch.ts';
import { askedSaid, withdrawnIn } from '../model/importWords.ts';
import { LABELS } from '../model/labels.ts';
import css from './Import.module.css';
import parts from './Parts.module.css';
import type { Importing } from './useImport.ts';

const CHOICES = [
  { id: 'same', name: IMPORT_LABELS.sameStudent },
  { id: 'new', name: IMPORT_LABELS.newStudent },
] as const;

/** Rows about a student the teacher has to name: the same name with a different number, and one who was withdrawn. */
export function ImportWho({ importing }: { readonly importing: Importing }) {
  const { asked, returning } = importing.plan;
  const same = asked.filter(({ isSameName }) => isSameName);
  return (
    <>
      {same.length > 0 && (
        <section className={css['group']}>
          <h3>
            {IMPORT_LABELS.sameName} ({same.length})
          </h3>
          {same.map(row => (
            <Asked key={row.student.line} row={row} importing={importing} />
          ))}
        </section>
      )}
      {returning.length > 0 && <Returning importing={importing} />}
    </>
  );
}

/** One row, and Same Student or New Student. */
export function Asked({ row, importing }: { readonly row: AskedRow; readonly importing: Importing }) {
  const { name, says } = askedSaid(row);
  return (
    <div className={css['change']}>
      <strong>{name}</strong>
      <span>{says}</span>
      <Segments
        label={name}
        kind="toggles"
        segments={CHOICES}
        chosen={row.answer ?? ''}
        onChoose={is => is && importing.answer(row.student.line, is)}
      />
    </div>
  );
}

function Returning({ importing: { plan, tick } }: { readonly importing: Importing }) {
  return (
    <section className={css['group']}>
      <h3>
        {LABELS.withdrawn} ({plan.returning.length})
      </h3>
      {plan.returning.map(({ key, isOn, student }) => (
        <div key={key} className={css['change']}>
          <strong>{student.name}</strong>
          <small>{student.number}</small>
          <span>{withdrawnIn(student)}</span>
          <label>
            <input
              type="checkbox"
              aria-label={`${LABELS.reenrol} ${student.name}`}
              checked={isOn}
              onChange={() => tick([key], !isOn)}
            />{' '}
            {LABELS.reenrol}
          </label>
        </div>
      ))}
      <p className={parts['hint']}>{LABELS.withdrawnHelp}</p>
    </section>
  );
}
