import type { RowId } from '../../../../data-api/ids.ts';
import type { WholeRubric } from '../../../../data-api/wholeRubric.ts';
import { useDoor } from '../../../../data-api/useDoor.ts';
import { eachTicks } from '../../model/each.ts';
import { LABELS } from '../../model/labels.ts';
import { Tick } from '../Tick.tsx';
import type { Form } from '../useNewAssessment.tsx';
import css from './EachRow.module.css';

/** Grade Individually, under the name of a row of pair or group work. Nothing is asked until the save. */
export function EachRow(props: {
  readonly form: Form;
  readonly id: RowId;
  /** The rubric it is on, while that is still being written. */
  readonly written?: WholeRubric;
}) {
  const { form, id, written } = props;
  const isOn = useDoor(() => eachTicks(form.form, written).find(tick => tick.id === id)?.isOn);
  const was = useDoor(() => eachTicks(form.form, written).find(tick => tick.id === id)?.was);
  const name = useDoor(() => eachTicks(form.form, written).find(tick => tick.id === id)?.name);
  if (isOn === undefined) return null;
  const toggle = () =>
    form.change(({ each }) => {
      const { [id]: _old, ...rest } = each;
      return { each: isOn === was ? { ...rest, [id]: !isOn } : rest };
    });
  const problem = id in form.draft.each ? form.problemAt('each') : undefined;
  return (
    <div className={css['each']}>
      <Tick
        icon="student"
        name={LABELS.gradeEach}
        label={`${LABELS.gradeEach}: ${name}`}
        isOn={isOn}
        onPress={toggle}
      />
      <p role="status">{problem}</p>
    </div>
  );
}
