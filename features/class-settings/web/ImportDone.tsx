import { useEffect, useRef, useState } from 'react';
import type { ClassDetails } from '../../../data-api/classDetails.ts';
import type { StudentId } from '../../../data-api/ids.ts';
import { studentIdNow } from '../../../data-api/ids.ts';
import { undoImport } from '../../../data-api/importRoster.ts';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import { blanksSaid, doneSaid, undoneSaid } from '../model/importWords.ts';
import css from './Import.module.css';
import parts from './Parts.module.css';
import type { TabProps } from './TabProps.ts';
import type { Imported } from './useImport.ts';

interface Props {
  readonly of: ClassDetails;
  readonly imported: Imported;
  /** The table shows only those with a blank. */
  readonly isOnly: boolean;
  readonly onOnly: (ids: readonly StudentId[] | null) => void;
  readonly onUndone: () => void;
  readonly onTab: TabProps['onTab'];
  readonly onClose: () => void;
}

/** After an import: what it did, who has a blank to fill in, and what comes next. */
export function ImportDone(props: Props) {
  const { of, imported, isOnly, onOnly, onUndone, onTab, onClose } = props;
  const { counts, added, blanks } = imported;
  const [stayed, setStayed] = useState<readonly string[] | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [stayed]);
  const undo = async () => {
    const left = await undoImport(
      of.id,
      added.map(({ id }) => id),
    );
    onUndone();
    setStayed(added.filter(({ id }) => left.includes(id)).map(({ name }) => name));
  };
  const { title, says } = doneSaid(counts, of.name);
  const ids = [...new Set(blanks.map(({ id }) => studentIdNow(id)))];
  return (
    <section className={css['done']} aria-label={stayed ? IMPORT_LABELS.undone : title}>
      <h2 ref={heading} tabIndex={-1}>
        ✓ {stayed ? IMPORT_LABELS.undone : title}
      </h2>
      {stayed ? (
        <p>{undoneSaid(added.length - stayed.length, stayed)}</p>
      ) : (
        <>
          {says && <p>{says}</p>}
          {blanks.length > 0 && (
            <p>
              {blanksSaid(blanks, ids.length)}{' '}
              <button type="button" className={parts['link']} onClick={() => onOnly(isOnly ? null : ids)}>
                {isOnly ? IMPORT_LABELS.showAll : IMPORT_LABELS.showThem}
              </button>
            </p>
          )}
          <Next onTab={onTab} onUndo={added.length > 0 ? undo : null} />
        </>
      )}
      <button type="button" className={css['close']} aria-label={IMPORT_LABELS.close} onClick={onClose}>
        ×
      </button>
    </section>
  );
}

function Next(props: { readonly onTab: TabProps['onTab']; readonly onUndo: (() => Promise<void>) | null }) {
  const { onTab, onUndo } = props;
  const [isUndoing, setIsUndoing] = useState(false);
  const undo = () => {
    setIsUndoing(true);
    onUndo?.().catch(reportError);
  };
  return (
    <div className={parts['row']}>
      <span className={parts['hint']}>{IMPORT_LABELS.next}</span>
      <button type="button" className={parts['outline']} onClick={() => onTab('student-page')}>
        {IMPORT_LABELS.printCards}
      </button>
      <button type="button" className={parts['outline']} onClick={() => onTab('grading')}>
        {IMPORT_LABELS.setUpGrading}
      </button>
      {onUndo && (
        <button type="button" className={parts['link']} disabled={isUndoing} onClick={undo}>
          {IMPORT_LABELS.undo}
        </button>
      )}
    </div>
  );
}
