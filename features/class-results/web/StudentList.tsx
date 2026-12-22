import type { ReactNode } from 'react';
import { useState } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { Student } from '../../../data-api/students.ts';
import { Designations } from '../../../ui/Designations.tsx';
import { observeName } from '../model/words.ts';
import { useResults } from './resultsContext.ts';
import { TextButton } from './Section.tsx';
import css from './StudentList.module.css';

/** The ones still in the class, in the order given. */
function useNamed(ids: readonly StudentId[]): readonly Student[] {
  const { students } = useResults();
  return ids.flatMap(id => students.get(id) ?? []);
}

/** A student's name, which opens their page. */
export function StudentLink({ student, isStrong }: { readonly student: Student; readonly isStrong?: boolean }) {
  const { studentPage } = useResults();
  return (
    <a className={css['link']} data-strong={isStrong} href={studentPage(student.id)}>
      {student.name}
    </a>
  );
}

/** How many a long list shows before Show All. */
const FIRST = 6;

/** Students one under another, each with what `beside` says of them. */
export function StudentList(props: {
  readonly ids: readonly StudentId[];
  /** Only the first few, and a button for the rest. */
  readonly isLong?: boolean;
  readonly beside?: (id: StudentId) => ReactNode;
}) {
  const { ids, isLong = false, beside } = props;
  const [showsAll, setShowsAll] = useState(!isLong);
  const students = useNamed(ids);
  const shown = showsAll ? students : students.slice(0, FIRST);
  return (
    <>
      <div className={css['list']}>
        {shown.map(student => (
          <div key={student.id} className={css['line']}>
            <span className={css['who']}>
              <StudentLink student={student} />
              <Designations of={student.designations} />
            </span>
            {beside?.(student.id)}
          </div>
        ))}
      </div>
      {shown.length < students.length && (
        <TextButton onPress={() => setShowsAll(true)}>{`Show All ${students.length}`}</TextButton>
      )}
    </>
  );
}

/** Names alone, as chips in rows. */
export const NameChips = ({ ids }: { readonly ids: readonly StudentId[] }) => {
  const { studentPage } = useResults();
  return (
    <div className={css['chips']}>
      {useNamed(ids).map(({ id, name }) => (
        <a key={id} className={css['chip']} href={studentPage(id)}>
          {name}
        </a>
      ))}
    </div>
  );
};

/** One observation, for everyone in the list over it. */
export function ObserveButton({ ids, name }: { readonly ids: readonly StudentId[]; readonly name?: string }) {
  const { observe } = useResults();
  const students = useNamed(ids);
  if (!students.length) return null;
  return (
    <ListButton isMain onPress={opener => observe(students, opener)}>
      {name ?? observeName(students.length)}
    </ListButton>
  );
}

/** What a list can have done to everyone in it. */
export function ListButton(props: {
  readonly isMain?: boolean;
  readonly children: string;
  readonly onPress: (button: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      className={css['act']}
      data-main={props.isMain}
      onClick={event => props.onPress(event.currentTarget)}
    >
      {props.children}
    </button>
  );
}
