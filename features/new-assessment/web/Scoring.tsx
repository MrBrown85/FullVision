import { useId } from 'react';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { Stepper } from '../../../ui/Stepper.tsx';
import { factorStepped, factorTyped } from '../model/factor.ts';
import { LABELS } from '../model/labels.ts';
import { pointsFrom } from '../model/points.ts';
import { scoringWays } from '../model/scoring.ts';
import { factorTip } from '../model/tips.ts';
import css from './NewAssessment.module.css';
import { CompetencyRubric } from './rubric/CompetencyRubric.tsx';
import { RubricPart } from './rubric/RubricPart.tsx';
import own from './Scoring.module.css';
import { Tip } from './Tip.tsx';
import type { Form } from './useNewAssessment.tsx';
import { Worth } from './Worth.tsx';

/** How it is scored, with only what that needs. */
export function Scoring(props: {
  readonly form: Form;
  /** Why Max Points can't be typed: a quiz sets it. */
  readonly pointsSetBy: string;
}) {
  const { form, pointsSetBy } = props;
  const { draft } = form;
  const segments = useDoor(() => scoringWays(form.classId, draft.scoring));
  return (
    <Card
      title={LABELS.scoring}
      beside={
        <>
          <div className={own['ways']}>
            <Segments
              label={LABELS.scoring}
              kind="toggles"
              segments={segments}
              chosen={draft.scoring}
              onChoose={form.chooseScoring}
            />
          </div>
          {draft.scoring !== 'dibels' && (
            <Tip words={() => factorTip(form.classId, draft.factor)}>
              <Factor form={form} />
            </Tip>
          )}
        </>
      }
    >
      {draft.isAsLast && <p className={css['hint']}>{LABELS.asLast}</p>}
      {(draft.scoring === 'competencies' || (draft.scoring === 'rubric' && !draft.rubricId)) && (
        <CompetencyRubric form={form} />
      )}
      {draft.scoring === 'rubric' && <RubricPart form={form} />}
      {draft.scoring === 'points' && <Points form={form} setBy={pointsSetBy} />}
      {draft.scoring === 'competencies' && <p className={css['hint']}>{LABELS.eachScored}</p>}
      {draft.scoring === 'dibels' && <p className={css['hint']}>{LABELS.aboutDibels}</p>}
      <Worth form={form} />
    </Card>
  );
}

/** At the end of the row. A reading benchmark counts toward no grade, so it has none. */
function Factor({ form }: { readonly form: Form }) {
  const { draft, change } = form;
  const id = useId();
  return (
    <div className={own['factor']}>
      <label htmlFor={id}>{LABELS.factor}</label>
      <Stepper
        id={id}
        less={LABELS.lowerFactor}
        more={LABELS.raiseFactor}
        keys="decimal"
        text={draft.factorTyped ?? String(draft.factor)}
        onType={text => change(now => factorTyped(text, now))}
        onLeave={() => change({ factorTyped: null })}
        onStep={by => change(now => factorStepped(now, by))}
      />
    </div>
  );
}

const COMMON = ['10', '25', '50', '100'].map(id => ({ id, name: id }));

function Points({ form, setBy }: { readonly form: Form; readonly setBy: string }) {
  const { points } = form.draft;
  return (
    <div className={own['settings']}>
      <Field
        label={LABELS.maxPoints}
        keys="decimal"
        problem={form.problemAt('points')}
        text={points}
        hint={setBy}
        onType={setBy ? undefined : typed => form.change({ points: typed })}
      />
      <Segments
        label={LABELS.commonPoints}
        kind="toggles"
        segments={COMMON}
        chosen={String(pointsFrom(points))}
        isOff={setBy !== ''}
        onChoose={id => form.change({ points: id })}
      />
    </div>
  );
}
