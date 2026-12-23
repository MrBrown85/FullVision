import { LABELS } from './labels.ts';
import css from './StatusCounts.module.css';
import { Excused, Late, Missing } from './StatusMark.tsx';

type Students = readonly unknown[];

/** How many are Missing, Excused and Late, each only if there are any. */
export function StatusCounts(props: {
  readonly missing: Students;
  readonly excused: Students;
  readonly late: Students;
}) {
  return [
    { mark: <Missing />, count: props.missing.length, name: LABELS.missing },
    { mark: <Excused />, count: props.excused.length, name: LABELS.excused },
    { mark: <Late />, count: props.late.length, name: LABELS.late },
  ].map(
    ({ mark, count, name }) =>
      count > 0 && (
        <span key={name} className={css['count']}>
          {mark}
          {count} {name}
        </span>
      ),
  );
}
