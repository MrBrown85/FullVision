import type { ClassDetails } from '../../../data-api/classDetails.ts';
import { readEveryClass } from '../../../data-api/classDetails.ts';
import { readClassState } from '../../../data-api/classes.ts';
import type { ClassId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { StudentPicture } from '../../../ui/StudentPicture.tsx';
import { LABELS } from '../model/labels.ts';
import { classBadge, classLine } from '../model/words.ts';
import css from './ClassList.module.css';

interface Props {
  /** Null in New Class. */
  readonly chosen: ClassId | null;
  readonly onChoose: (classId: ClassId) => void;
  readonly onRestore: () => void;
  readonly onNew: () => void;
}

/** Every class, in block order, with the archived ones under their own heading. */
export function ClassList(props: Props) {
  const classes = useDoor(readEveryClass);
  const archived = classes.filter(each => each.archived);
  const row = (of: ClassDetails) => (
    <li key={of.id}>
      <button
        type="button"
        className={css['row']}
        aria-current={of.id === props.chosen || undefined}
        onClick={() => props.onChoose(of.id)}
      >
        <StudentPicture initials={classBadge(of)} colour={of.colour} />
        <span className={css['words']}>
          <span className={css['name']}>{of.name}</span>
          <Line of={of} />
        </span>
      </button>
    </li>
  );
  return (
    <aside className={css['side']} aria-label={LABELS.classes}>
      <header className={css['top']}>
        <h2 className={css['title']}>{LABELS.classes}</h2>
        <button type="button" className={css['new']} onClick={props.onNew}>
          {LABELS.newClass}
        </button>
      </header>
      <div className={css['lists']}>
        <ul>
          {props.chosen === null && <Making />}
          {classes.filter(each => !each.archived).map(row)}
        </ul>
        {archived.length > 0 && (
          <>
            <h3 className={css['group']}>{LABELS.archived}</h3>
            <ul>{archived.map(row)}</ul>
          </>
        )}
      </div>
      <button type="button" className={css['restore']} onClick={props.onRestore}>
        {LABELS.restore}
      </button>
    </aside>
  );
}

function Line({ of }: { readonly of: ClassDetails }) {
  const state = useDoor(() => readClassState(of.id));
  return <span className={css['line']}>{classLine(of, state)}</span>;
}

/** While New Class is open. */
const Making = () => (
  <li>
    <span className={css['row']} aria-current="true">
      <StudentPicture initials="+" colour="" />
      <span className={css['words']}>
        <span className={css['name']}>{LABELS.newClassName}</span>
        <span className={css['line']}>{LABELS.makingCopy}</span>
      </span>
    </span>
  </li>
);
