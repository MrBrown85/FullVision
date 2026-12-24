import { Segments } from '../../../ui/Segments.tsx';
import { IMPORT_LABELS } from '../model/importLabels.ts';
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
  return (
    <>
      {asked.length > 0 && <Asked importing={importing} />}
      {returning.length > 0 && <Returning importing={importing} />}
    </>
  );
}

function Asked({ importing: { plan, answer } }: { readonly importing: Importing }) {
  return (
    <section className={css['group']}>
      <h3>
        {IMPORT_LABELS.sameName} ({plan.asked.length})
      </h3>
      {plan.asked.map(row => (
        <div key={row.student.line} className={css['change']}>
          <strong>{row.known.name}</strong>
          <span>{askedSaid(row)}</span>
          <Segments
            label={row.known.name}
            kind="toggles"
            segments={CHOICES}
            chosen={row.answer ?? ''}
            onChoose={is => is && answer(row.student.line, is)}
          />
        </div>
      ))}
    </section>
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
