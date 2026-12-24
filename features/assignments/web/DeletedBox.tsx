import { useEffect, useState } from 'react';
import type { DeletedWork } from '../../../data-api/recentlyDeleted.ts';
import { deleteForever, readDeleted, restoreDeleted } from '../../../data-api/recentlyDeleted.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { useQuestion } from '../../../ui/useQuestion.tsx';
import { askForever } from '../model/deleting.ts';
import { LABELS } from '../model/labels.ts';
import css from './DeletedBox.module.css';
import { usePage } from './pageContext.ts';

/** Recently Deleted: what was deleted in the last 30 days, newest first, with Restore and Delete Forever. */
export function DeletedBox({ onClose }: { readonly onClose: () => void }) {
  const { classId } = usePage();
  const { box, ask } = useQuestion();
  const [rows, setRows] = useState<readonly DeletedWork[] | 'offline' | null>(null);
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
  const drop = (row: DeletedWork) => {
    if (rows !== 'offline') setRows(rows?.filter(each => each !== row) ?? null);
  };
  const remove = async (row: DeletedWork) => {
    if (!(await ask(askForever(row)))) return;
    drop(row);
    await deleteForever(classId, row);
  };
  const restore = (row: DeletedWork) => {
    drop(row);
    restoreDeleted(classId, row.id).catch(reportError);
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
  readonly row: DeletedWork;
  readonly onRestore: (row: DeletedWork) => void;
  readonly onRemove: (row: DeletedWork) => void;
}) {
  const { row } = props;
  return (
    <div className={css['row']}>
      <span className={css['what']}>
        <b>{row.title}</b>
        <span>
          Deleted {row.day} · {row.left}
        </span>
      </span>
      <button
        type="button"
        className={css['forever']}
        aria-label={`${LABELS.deleteForever}: ${row.title}`}
        onClick={() => props.onRemove(row)}
      >
        {LABELS.deleteForever}
      </button>
      <button type="button" className={css['restore']} onClick={() => props.onRestore(row)}>
        {LABELS.restore}
      </button>
    </div>
  );
}
