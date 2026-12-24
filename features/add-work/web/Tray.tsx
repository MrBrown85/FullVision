import type { Ref } from 'react';
import { Icon } from '../../../ui/Icon.tsx';
import { LABELS } from '../model/labels.ts';
import type { AddWorkPage } from '../model/page.ts';
import { ChooseFiles } from './ChooseFiles.tsx';
import css from './Tray.module.css';
import type { useAdding } from './useAdding.ts';
import { Waiting } from './Waiting.tsx';

/** Where files for the whole class go, and those that wait for a student. Beside the students in Column, over the cards
 * in Grid. */
export function Tray(props: {
  readonly page: AddWorkPage;
  readonly adding: ReturnType<typeof useAdding>;
  readonly isGrid: boolean;
  readonly isOver: boolean;
  /** The part with Choose Files, which the keyboard comes back to from a scan. */
  readonly chooser: Ref<HTMLDivElement>;
  readonly onScan: (file: File) => void;
  readonly onSee: (fileId: string) => void;
}) {
  const { page, adding, isGrid } = props;
  const giveAll = (found: Parameters<typeof adding.give>[0]) => adding.give(found, null);
  const hint = isGrid && !page.waiting.length ? LABELS.nothingWaiting : page.waitingHint;
  return (
    <div className={css['tray']} data-grid={isGrid || undefined}>
      <div ref={props.chooser} className={css['drop']} data-over={props.isOver}>
        <Icon name="upload" />
        <p className={css['title']}>{LABELS.dropTitle}</p>
        <p>{LABELS.dropHint}</p>
        <div className={css['choose']}>
          <ChooseFiles words={LABELS.chooseFiles} className={css['button']} onFiles={giveAll} />
          <ChooseFiles words={LABELS.chooseFolder} className={css['button']} isFolder onFiles={giveAll} />
          <ChooseFiles
            words={LABELS.splitScan}
            className={css['button']}
            isScan
            onFiles={([scan]) => scan && props.onScan(scan.file)}
          />
        </div>
      </div>
      <div className={css['rest']}>
        <p className={css['said']} role="status">
          {[page.reading, adding.said].filter(Boolean).join(' ')}
        </p>
        <Waiting
          files={page.waiting}
          count={page.waitingCount}
          hint={hint}
          students={page.rows}
          pages={adding.pages}
          onSee={props.onSee}
          onPlace={adding.move}
          onTakeOff={adding.takeOff}
        />
        <p className={css['private']}>{LABELS.namesStay}</p>
      </div>
    </div>
  );
}
