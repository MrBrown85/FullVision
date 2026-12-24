import { useRef } from 'react';
import { flushSync } from 'react-dom';
import type { StudentId } from '../../../data-api/ids.ts';
import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import type { StudentChoice } from '../model/find.ts';
import { LABELS } from '../model/labels.ts';
import type { WorkRow } from '../model/page.ts';
import { ChooseFiles } from './ChooseFiles.tsx';
import type { Dropped } from './drops.ts';
import { drag } from './drops.ts';
import { Picture } from './Picture.tsx';
import css from './StudentRow.module.css';
import { TakeOff } from './TakeOff.tsx';

interface RowProps {
  readonly row: WorkRow;
  readonly students: readonly StudentChoice[];
  readonly pictures: ReadonlyMap<string, Blob>;
  /** What a drop here would do, while something is held over it. */
  readonly dropWords: string | null;
  readonly onFiles: (files: readonly Dropped[]) => void;
  readonly onMove: (fileId: string, studentId: StudentId) => void;
  readonly onTakeOff: (fileId: string) => void;
}

/** One student: the files placed on them, and what they have in. */
export function StudentRow(props: RowProps) {
  const { row, dropWords } = props;
  const line = useRef<HTMLDivElement>(null);
  /** The keyboard goes to the row's own button, not to the top of the page. */
  const then = (act: () => void) => {
    flushSync(act);
    line.current?.querySelector<HTMLElement>(`.${css['choose']}`)?.focus();
  };
  return (
    <div ref={line} className={css['row']} role="row" data-student={row.studentId} data-over={dropWords !== null}>
      <span className={css['name']} role="rowheader">
        {row.name}
      </span>
      <div className={css['work']} role="cell">
        {row.files.map(file => (
          <Placed
            key={file.id}
            file={file}
            rowKey={row.key}
            students={props.students}
            picture={props.pictures.get(file.id)}
            onMove={studentId => props.onMove(file.id, studentId)}
            onTakeOff={() => then(() => props.onTakeOff(file.id))}
          />
        ))}
        {row.isReading && (
          <span className={css['pages']} role="status">
            {LABELS.reading}
          </span>
        )}
        <ChooseFiles
          words={dropWords ?? row.choose}
          spoken={row.spoken}
          className={`${css['choose']} ${row.files.length || row.isReading ? css['more'] : ''}`}
          onFiles={props.onFiles}
        />
        {row.note && (
          <p className={css['note']} role="alert">
            {row.note}
          </p>
        )}
      </div>
      <span className={css['in']} role="cell">
        {row.alreadyIn}
      </span>
    </div>
  );
}

/** A file on a student, to drag to another, move by a menu or take off. */
function Placed(props: {
  readonly file: WorkRow['files'][number];
  readonly rowKey: string;
  readonly students: readonly StudentChoice[];
  readonly picture: Blob | undefined;
  readonly onMove: (studentId: StudentId) => void;
  readonly onTakeOff: () => void;
}) {
  const { id, name, pages } = props.file;
  const move = (key: string) => {
    const to = props.students.find(student => student.key === key);
    if (to) props.onMove(to.studentId);
  };
  return (
    <div className={css['file']} data-placed={id} draggable onDragStart={event => drag(event, id, true)}>
      <span className={css['picture']}>
        <Picture of={props.picture} />
      </span>
      <span className={css['fileName']} title={name}>
        {name}
      </span>
      <span className={css['pages']}>{pages}</span>
      <span className={css['move']}>
        <ChoiceMenu
          label={`${LABELS.moveTo} ${name}`}
          choices={props.students.map(student => ({ id: student.key, name: student.name }))}
          chosen={props.rowKey}
          onChoose={move}
          placement="bottom start"
          isLink
        >
          {LABELS.moveTo}
        </ChoiceMenu>
      </span>
      <TakeOff name={name} onPress={props.onTakeOff} />
    </div>
  );
}
