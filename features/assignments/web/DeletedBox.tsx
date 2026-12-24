import { useEffect, useState } from 'react';
import type { Deleted } from '../../../data-api/recentlyDeleted.ts';
import { deleteForever, readDeleted, restoreDeleted, restoreRubric } from '../../../data-api/recentlyDeleted.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { toAssessmentId, toRubricId } from '../../../data-api/ids.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { askForever } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import css from './DeletedBox.module.css';
import { usePage } from './pageContext.ts';

const putBack = (classId: ClassId, { kind, id }: Deleted) =>
  kind === 'rubric' ? restoreRubric(classId, toRubricId(id)) : restoreDeleted(classId, toAssessmentId(id));

/** Recently Deleted: what was deleted in the last 30 days, newest first, with Restore and Delete Forever. */
export function DeletedBox({ onClose }: { readonly onClose: () => void }) {
  const { classId } = usePage();
  const { box, ask } = useQuestion();
  const [rows, setRows] = useState<readonly Deleted[] | 'offline' | null>(null);
  useEffect(() => {
    let isOpen = true;
    readDeleted(classId).then(
      read => isOpen && setRows(read ?? 'offline'),
      () => isOpen && setRows('offline'),
    );
    return () => {
      isOpen = false;
    };
  }, [classId]);
  const drop = (row: Deleted) => {
    if (rows !== 'offline') setRows(rows?.filter(each => each !== row) ?? null);
  };
  const remove = async (row: Deleted) => {
    if (!(await ask(askForever(row)))) return;
    drop(row);
    await deleteForever(classId, row);
  };
  const restore = (row: Deleted) => {
    drop(row);
    putBack(classId, row).catch(reportError);
  };
  return (
    <Box title={LABELS.recentlyDeleted} wide={520} onClose={onClose}>
      <div className={css['list']} aria-live="polite">
        {rows === null && <p>{LABELS.loading}</p>}
        {rows === 'offline' && <p>{LABELS.deletedOffline}</p>}
        {rows !== null && !rows.length && <p>{LABELS.nothingDeleted}</p>}
        {rows !== null &&
          rows !== 'offline' &&
          rows.map(row => (
            <Row key={row.id} row={row} onRestore={restore} onRemove={each => void remove(each).catch(reportError)} />
          ))}
      </div>
      <Foot>
        <button type="button" className={css['done']} onClick={onClose}>
          {LABELS.doneButton}
        </button>
      </Foot>
      {box}
    </Box>
  );
}

function Row(props: {
  readonly row: Deleted;
  readonly onRestore: (row: Deleted) => void;
  readonly onRemove: (row: Deleted) => void;
}) {
  const { row } = props;
  return (
    <div className={css['row']}>
      <span className={css['what']}>
        <b>{row.title}</b>
        <span>
          {row.kind === 'rubric' && `${LABELS.rubric} · `}Deleted {row.day} · {row.left}
        </span>
      </span>
      {!row.isNeeded && (
        <button
          type="button"
          className={css['forever']}
          aria-label={`${LABELS.deleteForever}: ${row.title}`}
          onClick={() => props.onRemove(row)}
        >
          {LABELS.deleteForever}
        </button>
      )}
      <button type="button" className={css['restore']} onClick={() => props.onRestore(row)}>
        {LABELS.restore}
      </button>
    </div>
  );
}
