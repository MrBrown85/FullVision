import type { ReactNode } from 'react';
import type { Assessment } from '../../../data-api/assessments.ts';
import type { Waiting } from '../../../data-api/waiting.ts';
import { Excused, Late, Missing } from '../../../ui/StatusMark.tsx';
import css from './Key.module.css';
import { Asked, Photos, Separate, ToGrade } from './marks.tsx';

const LEVELS = ['Emerging', 'Developing', 'Proficient', 'Extending'];

const Entry = ({ mark, children }: { readonly mark: ReactNode; readonly children: string }) => (
  <span className={css['entry']}>
    {mark}
    {children}
  </span>
);

/** One line under the grid: what the colours and marks mean, and only the marks this class can have. */
export function Key(props: { readonly assessments: readonly Assessment[]; readonly waiting: Waiting }) {
  const { toGrade, toReturn, questions } = props.waiting;
  return (
    <div className={css['key']} role="group" aria-label="Key">
      {LEVELS.map((name, i) => (
        <Entry key={name} mark={<span className={css['swatch']} data-level={i + 1} />}>
          {name}
        </Entry>
      ))}
      <span className={css['gap']} />
      <Entry mark={<Missing />}>Missing</Entry>
      <Entry mark={<Excused />}>Excused</Entry>
      <Entry mark={<Late />}>Late</Entry>
      {props.assessments.some(({ someSeparate }) => someSeparate) && (
        <Entry mark={<Separate />}>Graded Separately</Entry>
      )}
      <Entry mark={<span className={css['dash']}>—</span>}>No Score</Entry>
      {toReturn && <Entry mark={<span className={css['draft']} />}>Draft: graded, not returned</Entry>}
      {toGrade && <Entry mark={<ToGrade />}>To Grade</Entry>}
      {toGrade && <Entry mark={<Photos />}>Has photos</Entry>}
      {questions && <Entry mark={<Asked />}>Question waiting</Entry>}
    </div>
  );
}
