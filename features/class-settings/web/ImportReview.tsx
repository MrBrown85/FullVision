import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { leftOutColumns } from '../model/importColumns.ts';
import { IMPORT_LABELS } from '../model/importLabels.ts';
import { counted, listed } from '../model/importPlan.ts';
import { changesSaid, readySaid } from '../model/importWords.ts';
import type { ReadList } from '../model/listColumns.ts';
import { LABELS } from '../model/labels.ts';
import { ImportColumns } from './ImportColumns.tsx';
import { ImportGroups } from './ImportGroups.tsx';
import { ImportList } from './ImportList.tsx';
import { ImportTroubles } from './ImportTroubles.tsx';
import { ImportWho } from './ImportWho.tsx';
import css from './Import.module.css';
import parts from './Parts.module.css';
import type { Imported, Importing } from './useImport.ts';
import { useImport } from './useImport.ts';
import type { ClassId } from '../../../data-api/ids.ts';

/** A class list before it is saved: how it was read, what in it needs a look, and what it will change. */
export function ImportReview(props: {
  readonly classId: ClassId;
  readonly fileName: string;
  readonly list: ReadList;
  readonly onDone: (imported: Imported) => void;
  readonly onAnother: () => void;
  readonly onCancel: () => void;
}) {
  const { classId, fileName, list, onDone, onAnother, onCancel } = props;
  const importing = useImport(classId, list, onDone);
  const { plan, isFirst, isChecking, foot, save } = importing;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const title = !isFirst ? IMPORT_LABELS.whatChanges : isChecking ? IMPORT_LABELS.checkHow : readySaid(plan);
  return (
    <section className={css['review']} aria-label={title}>
      <div className={parts['between']}>
        <h2 ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <button type="button" className={parts['link']} onClick={onAnother}>
          {LABELS.differentFile}
        </button>
      </div>
      <About importing={importing} fileName={fileName} />
      {isChecking && <ImportColumns importing={importing} />}
      <ImportWho importing={importing} />
      <ImportTroubles importing={importing} />
      {isFirst ? !isChecking && <ImportList importing={importing} /> : <ImportGroups importing={importing} />}
      <div className={parts['between']}>
        <p role="status">
          <strong>{foot.main}</strong> {foot.more}
        </p>
        <div className={parts['row']}>
          <button type="button" className={parts['outline']} onClick={onCancel}>
            {LABELS.cancel}
          </button>
          <button type="button" className={parts['main']} data-fix disabled={!foot.mayGo} onClick={save}>
            {foot.button}
          </button>
        </div>
      </div>
    </section>
  );
}

function About({ importing, fileName }: { readonly importing: Importing; readonly fileName: string }): ReactNode {
  const { list, plan, isFirst, isChecking, check } = importing;
  const name = <strong>{fileName}</strong>;
  if (!isFirst) {
    const read = list.isMyEd ? ' · a MyEducation BC class list, every column read' : ' · every column read';
    return (
      <>
        <p>
          <strong>{changesSaid(plan)}</strong>
        </p>
        <p className={parts['hint']}>
          {name}
          {!isChecking && read} · matched by student number, then by name
        </p>
      </>
    );
  }
  if (isChecking)
    return (
      <p>
        {name}, {counted(list.rows.length, 'row', 'rows')}. Above each of your columns is what FullVision will do with
        it. Change any that’s wrong.
      </p>
    );
  const left = leftOutColumns(list);
  return (
    <>
      <p>From {name}</p>
      <p className={parts['notice']}>
        <strong>{list.isMyEd ? IMPORT_LABELS.myEdBand : IMPORT_LABELS.readBand}</strong>{' '}
        {left.length > 0 && `Left out: ${listed(left)}. FullVision doesn’t keep them. `}
        <button type="button" className={parts['link']} onClick={check}>
          {IMPORT_LABELS.changeKept}
        </button>
      </p>
    </>
  );
}
