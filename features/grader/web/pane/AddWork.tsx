import { useState } from 'react';
import { addFiles } from '../../../../data-api/handIn.ts';
import type { Cell } from '../../../../data-api/marks.ts';
import { ActionMenu } from '../../../../ui/ActionMenu.tsx';
import { Icon } from '../../../../ui/Icon.tsx';
import { LevelDot } from '../../../../ui/LevelDot.tsx';
import type { GraderTold } from '../../model/act.ts';
import { setToPicked } from '../../model/act.ts';
import { LABELS } from '../../model/labels.ts';
import type { GraderWorkSide } from '../../model/studentWork.ts';
import css from './AddWork.module.css';

const TAKES = [
  'image/*',
  '.heic',
  '.heif',
  'application/pdf',
  '.docx',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
].join(',');

/** With nothing in: files to add for the student, and a level for each empty row of work graded from paper. */
export function AddWork(props: {
  readonly cell: Cell;
  readonly add: NonNullable<GraderWorkSide['add']>;
  readonly tell: (told: GraderTold | null) => void;
}) {
  const { cell, add, tell } = props;
  return (
    <div className={css['card']}>
      <h3 className={css['title']}>{add.title}</h3>
      <p className={css['hint']}>{LABELS.addWorkHint}</p>
      <ChooseFiles cell={cell} />
      {add.setTo && (
        <>
          <h3 className={css['title']}>{LABELS.fromPaper}</h3>
          <ActionMenu
            label={add.setTo}
            actions={add.levels.map(({ level, name }) => ({
              name,
              icon: <LevelDot level={level} />,
              onChoose: () => tell(setToPicked(cell, level)),
            }))}
          >
            {add.setTo}
            <Icon name="chevron" />
          </ActionMenu>
        </>
      )}
    </div>
  );
}

/** Why a file can't go in is said here, on this student's page alone: it goes with the page. */
function ChooseFiles({ cell }: { readonly cell: Cell }) {
  const [said, setSaid] = useState('');
  const [isBusy, setBusy] = useState(false);
  const put = async (files: readonly File[]) => {
    setSaid('');
    setBusy(true);
    setSaid(await addFiles(cell, files));
    setBusy(false);
  };
  return (
    <>
      <label className={css['choose']} data-busy={isBusy || undefined}>
        <input
          type="file"
          multiple
          accept={TAKES}
          disabled={isBusy}
          onChange={({ currentTarget }) => {
            const files = [...(currentTarget.files ?? [])];
            currentTarget.value = '';
            if (files.length) put(files).catch(reportError);
          }}
        />
        {isBusy ? LABELS.adding : LABELS.chooseFiles}
      </label>
      <p role="status" className={css['hint']}>
        {said}
      </p>
    </>
  );
}
