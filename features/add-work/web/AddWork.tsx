import { useEffect, useEffectEvent, useRef } from 'react';
import { flushSync } from 'react-dom';
import { lookForWorkIn } from '../../../data-api/addWork.ts';
import type { AssessmentId, ClassId, StudentId } from '../../../data-api/ids.ts';
import { trySavingAgain } from '../../../data-api/saving.ts';
import { Icon } from '../../../ui/Icon.tsx';
import { Nothing } from '../../../ui/Nothing.tsx';
import { LABELS } from '../model/labels.ts';
import type { AddWorkPage } from '../model/page.ts';
import css from './AddWork.module.css';
import { ChooseFiles } from './ChooseFiles.tsx';
import type { Dropped } from './drops.ts';
import { useDrops } from './drops.ts';
import { StudentRow } from './StudentRow.tsx';
import { usePile } from './usePile.ts';
import { Waiting } from './Waiting.tsx';

interface Props {
  readonly classId: ClassId;
  readonly assessmentId: AssessmentId;
  /** Assignments, which it opens from. */
  readonly backPage: string;
  /** Today's FullVision, which can save the work and split a scan. */
  readonly todayPage: string;
  /** Files dropped on the page it opened from. */
  readonly dropped?: Promise<readonly Dropped[]> | null;
}

/** A pile of work put on the students of one assessment, each file on the one it is named for. */
export function AddWork({ classId, assessmentId, backPage, todayPage, dropped = null }: Props) {
  const { page, ...files } = usePile(classId, assessmentId);
  useDropped(dropped, files.give);
  const over = useDrops(!page.nobody, files.give, files.move);
  const { nobody } = page;
  const tryAgain = () => {
    trySavingAgain();
    lookForWorkIn(classId).catch(reportError);
  };
  return (
    <div className={css['page']}>
      <header className={css['bar']}>
        <a className={css['back']} href={backPage} aria-label={LABELS.back} title={LABELS.back}>
          <Icon name="opensList" />
        </a>
        <div className={css['titles']}>
          <h1 className={css['title']}>{LABELS.addWork}</h1>
          <p className={css['about']}>{page.about}</p>
        </div>
        <a className={css['today']} href={todayPage}>
          {LABELS.inToday}
        </a>
      </header>
      {nobody ? (
        <Nothing title={nobody.title} hint={nobody.hint} onTryAgain={nobody.canTryAgain ? tryAgain : null} />
      ) : (
        <>
          <div className={css['body']}>
            <Tray page={page} files={files} isOver={over?.studentId === null} todayPage={todayPage} />
            <div className={css['students']}>
              {page.isWorkMissing && <WorkMissing onTryAgain={tryAgain} />}
              <Rows page={page} files={files} over={over} />
            </div>
          </div>
          <footer className={css['foot']}>
            <span className={css['counts']} role="status">
              {page.counts}
            </span>
            <span>{LABELS.notSaved}</span>
          </footer>
        </>
      )}
    </div>
  );
}

/** Takes the files that came with the page, once. */
function useDropped(dropped: Props['dropped'], give: ReturnType<typeof usePile>['give']): void {
  const take = useEffectEvent((found: readonly Dropped[]) => give(found, null));
  useEffect(() => {
    let isHere = true;
    dropped?.then(found => isHere && take(found)).catch(reportError);
    return () => {
      isHere = false;
    };
  }, [dropped]);
}

const WorkMissing = ({ onTryAgain }: { readonly onTryAgain: () => void }) => (
  <p className={css['missing']} role="alert">
    {LABELS.workNotRead}
    <button type="button" className={css['button']} onClick={onTryAgain}>
      {LABELS.tryAgain}
    </button>
  </p>
);

type Files = Omit<ReturnType<typeof usePile>, 'page'>;

function Rows(props: {
  readonly page: AddWorkPage;
  readonly files: Files;
  readonly over: ReturnType<typeof useDrops>;
}) {
  const { page, files, over } = props;
  const table = useRef<HTMLDivElement>(null);
  /** The keyboard goes with the file. */
  const move = (fileId: string, studentId: StudentId) => {
    flushSync(() => files.move(fileId, studentId));
    table.current?.querySelector<HTMLElement>(`[data-placed="${fileId}"] button`)?.focus();
  };
  return (
    <div ref={table} role="table" aria-label={LABELS.students}>
      <div className={css['head']} role="row">
        <span role="columnheader">{LABELS.student}</span>
        <span role="columnheader">{LABELS.workToAdd}</span>
        <span role="columnheader">{LABELS.alreadyIn}</span>
      </div>
      {page.rows.map(row => (
        <StudentRow
          key={row.key}
          row={row}
          students={page.rows}
          pictures={files.pictures}
          dropWords={over?.studentId !== row.studentId ? null : over.isMove ? row.moveHere : row.addHere}
          onFiles={found => files.give(found, row.studentId)}
          onMove={move}
          onTakeOff={files.takeOff}
        />
      ))}
    </div>
  );
}

function Tray(props: {
  readonly page: AddWorkPage;
  readonly files: Files;
  readonly isOver: boolean;
  readonly todayPage: string;
}) {
  const { page, files } = props;
  return (
    <div className={css['tray']}>
      <div className={css['drop']} data-over={props.isOver}>
        <Icon name="upload" />
        <p className={css['dropTitle']}>{LABELS.dropTitle}</p>
        <p>{LABELS.dropHint}</p>
        <div className={css['choose']}>
          <ChooseFiles
            words={LABELS.chooseFiles}
            className={css['button']}
            onFiles={found => files.give(found, null)}
          />
          <ChooseFiles
            words={LABELS.chooseFolder}
            className={css['button']}
            isFolder
            onFiles={found => files.give(found, null)}
          />
        </div>
        <a className={css['link']} href={props.todayPage}>
          {LABELS.splitScan}
        </a>
      </div>
      <p className={css['said']} role="status">
        {[page.reading, files.said].filter(Boolean).join(' ')}
      </p>
      <Waiting
        files={page.waiting}
        count={page.waitingCount}
        hint={page.waitingHint}
        students={page.rows}
        pictures={files.pictures}
        onPlace={files.move}
        onTakeOff={files.takeOff}
      />
      <p className={css['private']}>{LABELS.namesStay}</p>
    </div>
  );
}
