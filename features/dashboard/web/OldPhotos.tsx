import { useEffect } from 'react';
import { readClass } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { lookForOldPhotos, readOldPhotos } from '../../../data-api/oldPhotos.ts';
import { openClass } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { LABELS } from '../model/labels.ts';
import css from './OldPhotos.module.css';

const MOST = 3;

/** A line for each class whose photos will soon be deleted. Opening the class keeps them, so there is no other way to put
 * a line away. An archived one opens in Class Settings. */
export function OldPhotos({ classId, settingsOf }: { classId: ClassId; settingsOf: (id: ClassId) => string }) {
  const lines = useDoor(() => readOldPhotos(classId));
  useEffect(() => {
    lookForOldPhotos().catch(reportError);
  }, []);
  const more = lines.length - MOST;
  if (!lines.length) return null;
  return (
    <div className={css['warning']}>
      {lines.slice(0, MOST).map(({ classId: id, words }) => (
        <div key={id} className={css['line']}>
          <p>{words}</p>
          {readClass(id)?.archived ? (
            <a className={css['open']} href={settingsOf(id)}>
              {LABELS.openClass}
            </a>
          ) : (
            <button type="button" className={css['open']} onClick={() => void openClass(id).catch(reportError)}>
              {LABELS.openClass}
            </button>
          )}
        </div>
      ))}
      {more > 0 && (
        <p>
          And {more} more {more === 1 ? 'class' : 'classes'}.
        </p>
      )}
    </div>
  );
}
