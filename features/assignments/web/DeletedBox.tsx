import { useEffect, useState } from 'react';
import type { DeletedWork } from '../../../data-api/recentlyDeleted.ts';
import { readDeleted, restoreDeleted } from '../../../data-api/recentlyDeleted.ts';
import { Box, Foot } from '../../../ui/Box.tsx';
import { LABELS } from '../model/labels.ts';
import css from './DeletedBox.module.css';
import { usePage } from './pageContext.ts';

/** Recently Deleted: what was deleted in the last 30 days, newest first, with Restore. */
export function DeletedBox({ onClose }: { readonly onClose: () => void }) {
  const { classId } = usePage();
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
  const restore = (row: DeletedWork) => {
    if (rows !== 'offline') setRows(rows?.filter(each => each !== row) ?? null);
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
            <div key={row.id} className={css['row']}>
              <span className={css['what']}>
                <b>{row.title}</b>
                <span>
                  Deleted {row.day} · {row.left}
                </span>
              </span>
              <button type="button" className={css['restore']} onClick={() => restore(row)}>
                {LABELS.restore}
              </button>
            </div>
          ))}
      </div>
      <Foot>
        <button type="button" className={css['done']} onClick={onClose}>
          {LABELS.doneButton}
        </button>
      </Foot>
    </Box>
  );
}
