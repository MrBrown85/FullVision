import { useEffect } from 'react';
import type { ClassId } from '../../../data-api/ids.ts';
import { lookForOldPhotos } from '../../../data-api/oldPhotos.ts';
import { openClass } from '../../../data-api/open.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { readPhotosWarning } from '../model/dashboard.ts';
import { LABELS } from '../model/labels.ts';
import css from './OldPhotos.module.css';

/** A line for each class whose photos will soon be deleted. Opening the class keeps them, so there is no other way to put
 * a line away. An archived one opens in Class Settings. */
export function OldPhotos({ classId, settingsOf }: { classId: ClassId; settingsOf: (id: ClassId) => string }) {
  const { lines, more } = useDoor(() => readPhotosWarning(classId));
  useEffect(() => {
    lookForOldPhotos().catch(reportError);
  }, []);
  if (!lines.length) return null;
  return (
    <div className={css['warning']}>
      {lines.map(({ classId: id, words, isArchived }) => (
        <div key={id} className={css['line']}>
          <p>{words}</p>
          {isArchived ? (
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
      {more && <p>{more}</p>}
    </div>
  );
}
