import { createContext, use } from 'react';
import type { StudentId } from '../../../data-api/ids.ts';
import type { PageStudent } from '../../../data-api/pageStudents.ts';
import { readCores } from '../../../data-api/reflections.ts';
import { shortName } from '../model/reflect.ts';
import parts from './Parts.module.css';

/** Whom each id is, and where their name leads. `open` is null on paper: names are only words, and nothing is folded. */
export const People = createContext<{
  readonly students: readonly PageStudent[];
  readonly open: ((id: StudentId) => void) | null;
}>({ students: [], open: null });

export const coreName = (id: string): string => readCores().find(core => core.id === id)?.name ?? id;

/** A student's name, which leads to their page. */
export function Name({ id }: { readonly id: StudentId }) {
  const { students, open } = use(People);
  const student = students.find(each => each.id === id);
  if (!student) return null;
  if (!open) return <strong>{shortName(student)}</strong>;
  return (
    <button type="button" className={parts['link']} title={`Open ${student.name}’s page`} onClick={() => open(id)}>
      {shortName(student)}
    </button>
  );
}
export const Names = ({ ids }: { readonly ids: readonly StudentId[] }) =>
  ids.map((id, at) => (
    <span key={id}>
      {at > 0 && ', '}
      <Name id={id} />
    </span>
  ));
