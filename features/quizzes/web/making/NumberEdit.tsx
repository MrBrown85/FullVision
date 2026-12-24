import type { MadeNumber } from '../../../../data-api/quizMade.ts';
import { fractionsOf } from '../../../../data-api/quizMaking.ts';
import { Field } from '../../../../ui/Field.tsx';
import { SwitchRow } from '../../../../ui/SwitchRow.tsx';
import { acceptsText } from '../../model/kindWords.ts';
import { MOST } from '../../model/kinds.ts';
import { LABELS } from '../../model/labels.ts';
import { answeredAs } from '../../model/problems.ts';
import css from './parts.module.css';
import type { EditorOf } from './parts.tsx';
import { Choose, problemAt } from './parts.tsx';

export const UNSURE = [
  { id: 'wrong', name: LABELS.wrong },
  { id: 'assess', name: LABELS.toAssess },
] as const;

/** A Number: its answer, how near is right, and its unit. */
export function NumberEdit({ question, on, problems, onChange }: EditorOf) {
  const { number } = question;
  const change = (to: Partial<MadeNumber>) => onChange({ ...question, number: { ...number, ...to } });
  // Saved on with answers, it stays on, so no answer turns wrong.
  const isHeld = answeredAs(on, question.id)?.number.takesFractions === true;
  const accepts = acceptsText(number);
  return (
    <>
      <div className={css['fields']}>
        <Field
          label={LABELS.rightAnswer}
          keys="decimal"
          text={number.answer}
          problem={problemAt(problems, 'answer')}
          onType={answer => change({ answer })}
        />
        <Field
          label={LABELS.within}
          keys="decimal"
          isOptional
          text={number.within}
          problem={problemAt(problems, 'within')}
          onType={within => change({ within })}
        />
        <Field
          label={LABELS.unit}
          isOptional
          maxLength={MOST.unit}
          text={number.unit}
          problem={problemAt(problems, 'unit')}
          onType={unit => change({ unit })}
        />
        {accepts && <span className={css['chip']}>{accepts}</span>}
      </div>
      <Switches number={number} isHeld={isHeld} onChange={change} />
    </>
  );
}

/** Each shows once it applies. */
function Switches(props: {
  readonly number: MadeNumber;
  readonly isHeld: boolean;
  readonly onChange: (to: Partial<MadeNumber>) => void;
}) {
  const { number, isHeld, onChange: change } = props;
  return (
    <>
      {(number.takesFractions || fractionsOf(number).length > 0) && (
        <SwitchRow
          label={LABELS.fractions}
          isOn={number.takesFractions}
          onChange={takesFractions => change({ takesFractions: isHeld || takesFractions })}
        />
      )}
      {number.unit.trim() && (
        <SwitchRow label={LABELS.unitRequired} isOn={number.needsUnit} onChange={needsUnit => change({ needsUnit })} />
      )}
      {number.unit.trim() && number.needsUnit && (
        <Choose
          label={LABELS.missingUnit}
          choices={UNSURE}
          chosen={number.missingUnit}
          onChoose={missingUnit => change({ missingUnit })}
        />
      )}
    </>
  );
}
