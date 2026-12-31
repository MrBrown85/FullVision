import type { StudentId } from '../../../data-api/ids.ts';
import type { Warning } from '../model/beforePrinting.ts';

/** What to know before printing, a line each, with the way to put it right. */
export const Warned = (props: {
  readonly said: readonly Warning[];
  /** Opens Write Comments on a student. */
  readonly onWrite: (id: StudentId) => void;
}) =>
  props.said.map(({ words, fix }) => (
    <p key={words}>
      {words}{' '}
      {fix && (
        <button type="button" onClick={() => props.onWrite(fix.first)}>
          {fix.name}
        </button>
      )}
    </p>
  ));
