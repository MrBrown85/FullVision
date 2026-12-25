import { LABELS } from '../features/add-work/model/labels.ts';
import { ChooseFiles } from '../features/add-work/web/ChooseFiles.tsx';
import type { Choosers } from '../features/dashboard/web/CaughtUp.tsx';
import { handedFiles } from './handedFiles.ts';

/** Add Work's three buttons, on the Dashboard's Inbox. What is chosen goes with the teacher to Add Work. */
export const InboxChoosers: Choosers = ({ className, onChosen }) => (
  <>
    <ChooseFiles
      words={LABELS.chooseFiles}
      className={className}
      onFiles={files => onChosen(() => handedFiles.hold(files.map(({ file }) => file)))}
    />
    <ChooseFiles
      words={LABELS.chooseFolder}
      className={className}
      isFolder
      onFiles={files => onChosen(() => handedFiles.hold(files.map(({ file }) => file)))}
    />
    <ChooseFiles
      words={LABELS.splitScan}
      className={className}
      isScan
      onFiles={([scan]) => scan && onChosen(() => handedFiles.holdScan(scan.file))}
    />
  </>
);
