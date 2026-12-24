import type { AssessmentId, StudentId } from '../../../data-api/ids.ts';
import { ChoiceMenu } from '../../../ui/ChoiceMenu.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import type { StudentChoice } from '../model/find.ts';
import { LABELS } from '../model/labels.ts';
import type { FileShown, SpotShown, WorkRow } from '../model/rows.ts';
import { withClass } from '../model/where.ts';
import { drag } from './drops.ts';
import css from './Files.module.css';
import { Picture } from './Picture.tsx';
import { TakeOff } from './TakeOff.tsx';
import type { PagesOf } from './usePages.ts';

export interface FileActs {
  readonly onMove: (fileId: string, studentId: StudentId) => void;
  readonly onTakeOff: (fileId: string) => void;
  /** Which assessment a file is for: null for the page's own. */
  readonly onFor: (fileId: string, assessmentId: AssessmentId | null) => void;
  readonly onSee: (fileId: string) => void;
}

interface FilesProps extends FileActs {
  readonly row: WorkRow;
  readonly spot: SpotShown;
  readonly students: readonly StudentChoice[];
  readonly pages: PagesOf;
  /** The card has the first page's picture already. */
  readonly hasPicture: boolean;
}

/** A student's files for one assessment. */
export const Files = (props: FilesProps) =>
  props.spot.files.map(file => <Placed key={file.id} {...props} file={file} />);

/** A file on a student, to drag to another, move by a menu, set For another assessment or take off. */
function Placed(props: FilesProps & { readonly file: FileShown }) {
  const { row, spot, students, hasPicture } = props;
  const { id, name, pages } = props.file;
  const move = (key: string) => {
    const to = students.find(student => student.key === key);
    if (to) props.onMove(id, to.studentId);
  };
  const setFor = (to: AssessmentId) => props.onFor(id, to === row.own.assessmentId ? null : to);
  return (
    <div
      className={css['file']}
      data-placed={id}
      data-line={!hasPicture || undefined}
      draggable
      onDragStart={event => drag(event, id, true)}
    >
      {!hasPicture && <SeePicture name={name} of={props.pages.get(id)?.[0]?.thumb} onPress={() => props.onSee(id)} />}
      <span className={css['name']} title={name}>
        {name}
      </span>
      <span className={css['pages']}>{pages}</span>
      {row.forChoices.length > 1 && (
        <span className={css['for']}>
          {LABELS.for}
          <Picker
            isSmall
            label={`Which assessment ${name} is for`}
            choices={row.forChoices}
            chosen={spot.assessmentId}
            onChoose={setFor}
          />
        </span>
      )}
      <span className={css['move']}>
        <ChoiceMenu
          label={`${LABELS.moveTo} ${name}`}
          choices={students.map(student => ({ id: student.key, name: withClass(student) }))}
          chosen={row.key}
          onChoose={move}
          placement="bottom start"
          isLink
        >
          {LABELS.moveTo}
        </ChoiceMenu>
      </span>
      <TakeOff name={name} onPress={() => props.onTakeOff(id)} />
    </div>
  );
}

const SeePicture = (props: { readonly name: string; readonly of: Blob | undefined; readonly onPress: () => void }) => (
  <button
    type="button"
    className={css['picture']}
    aria-label={`${LABELS.seeFull}: ${props.name}`}
    title={LABELS.seeFull}
    onClick={props.onPress}
  >
    <Picture of={props.of} />
  </button>
);
