import type { WorkProps } from './WorkToAdd.tsx';
import { WorkToAdd } from './WorkToAdd.tsx';
import { Choices } from './SpotSaid.tsx';
import css from './StudentRow.module.css';
import { Picture } from './Picture.tsx';

type StudentProps = Omit<WorkProps, 'hasPicture'>;

const AlreadyIn = ({ row, onChoose }: StudentProps) => (
  <>
    <span className={css['had']}>{row.own.alreadyIn}</span>
    <Choices spot={row.own} onChoose={choice => onChoose(null, choice)} />
  </>
);

/** One student in Column: the files placed on them, and what they have in. */
export function StudentRow(props: StudentProps) {
  const { row, dropWords } = props;
  return (
    <>
      {row.heading && (
        <div className={css['heading']} role="row">
          <span role="rowheader" data-class>
            {row.heading}
          </span>
        </div>
      )}
      <div className={css['row']} role="row" data-student={row.studentId} data-over={dropWords !== null}>
        <span className={css['name']} role="rowheader">
          {row.name}
        </span>
        <div role="cell">
          <WorkToAdd {...props} hasPicture={false} />
        </div>
        <div className={css['in']} role="cell">
          <AlreadyIn {...props} />
        </div>
      </div>
    </>
  );
}

/** One student in Grid, with the first page large. */
export function StudentCard(props: StudentProps) {
  const { row, dropWords } = props;
  const first = row.own.files[0];
  return (
    <>
      {row.heading && <h3 className={css['classCard']}>{row.heading}</h3>}
      <section
        className={css['card']}
        aria-label={row.name}
        data-student={row.studentId}
        data-over={dropWords !== null}
      >
        {first && (
          <button
            type="button"
            className={css['large']}
            aria-label={`${row.shortName}’s first page`}
            onClick={() => props.onSee(first.id)}
          >
            <Picture of={props.pages.get(first.id)?.[0]?.thumb} />
          </button>
        )}
        <span className={css['name']}>{row.name}</span>
        <WorkToAdd {...props} hasPicture={props.row.own.files.length > 0} />
        <div className={css['in']}>
          <AlreadyIn {...props} />
        </div>
      </section>
    </>
  );
}
