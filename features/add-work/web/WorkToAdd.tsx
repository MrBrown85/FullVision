import type { AssessmentId } from '../../../data-api/ids.ts';
import type { Choice } from '../model/choices.ts';
import type { StudentChoice } from '../model/find.ts';
import { LABELS } from '../model/labels.ts';
import type { WorkRow } from '../model/rows.ts';
import { ChooseFiles } from './ChooseFiles.tsx';
import type { Dropped } from './drops.ts';
import type { FileActs } from './Files.tsx';
import { Files } from './Files.tsx';
import { Choices, SpotSaid } from './SpotSaid.tsx';
import type { PagesOf } from './usePages.ts';
import css from './WorkToAdd.module.css';

export interface WorkProps extends FileActs {
  readonly row: WorkRow;
  readonly students: readonly StudentChoice[];
  readonly pages: PagesOf;
  readonly hasPicture: boolean;
  /** What a drop here would do, while something is held over it. */
  readonly dropWords: string | null;
  readonly onFiles: (files: readonly Dropped[]) => void;
  readonly onChoose: (forId: AssessmentId | null, choice: Choice) => void;
  readonly onTryAgain: (forId: AssessmentId | null) => void;
  readonly onPaper: () => void;
}

/** One student's files, and where to put more. In Column and in Grid alike. */
export function WorkToAdd(props: WorkProps) {
  const { row, dropWords } = props;
  const { own, late, paper } = row;
  const hasSome = own.files.length > 0 || row.isReading;
  return (
    <div className={css['work']}>
      <Files {...props} spot={own} />
      {row.isReading && (
        <span className={css['reading']} role="status">
          {LABELS.reading}
        </span>
      )}
      {paper === 'set' && !dropWords ? (
        <span className={css['paperSet']}>{LABELS.paperSet}</span>
      ) : (
        <ChooseFiles
          words={dropWords ?? row.choose}
          spoken={row.spoken}
          className={`${css['choose']} ${hasSome ? css['more'] : ''}`}
          data-over={dropWords !== null}
          onFiles={props.onFiles}
        />
      )}
      {paper && (
        <button type="button" className={css['paper']} aria-pressed={paper === 'set'} onClick={props.onPaper}>
          {LABELS.onPaper}
        </button>
      )}
      <SpotSaid spot={own} onTryAgain={() => props.onTryAgain(null)} />
      {row.note && (
        <p className={css['note']} role="alert">
          {row.note}
        </p>
      )}
      {late.map(spot => (
        <div key={spot.forId} className={css['late']}>
          <Files {...props} spot={spot} />
          <span className={css['had']}>{spot.alreadyIn}</span>
          <Choices spot={spot} onChoose={choice => props.onChoose(spot.forId, choice)} />
          <SpotSaid spot={spot} onTryAgain={() => props.onTryAgain(spot.forId)} />
        </div>
      ))}
      {late.length > 0 && <p className={css['had']}>{LABELS.lateHint}</p>}
    </div>
  );
}
