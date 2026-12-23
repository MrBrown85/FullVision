import { readFormStart, readRubrics } from '../../../data-api/newAssessment.ts';
import type { RubricId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Card } from '../../../ui/Card.tsx';
import { Field } from '../../../ui/Field.tsx';
import { Labelled } from '../../../ui/Labelled.tsx';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import { pointsFrom } from '../model/points.ts';
import { rubricName, scoringWays } from '../model/scoring.ts';
import css from './NewAssessment.module.css';
import own from './Scoring.module.css';
import type { Form } from './useNewAssessment.tsx';

/** How it is scored, with only what that needs. */
export function Scoring({ form }: { readonly form: Form }) {
  const { draft, change } = form;
  const segments = useDoor(() => scoringWays(form.classId, draft.scoring));
  return (
    <Card
      title={LABELS.scoring}
      beside={
        <Segments
          label={LABELS.scoring}
          kind="toggles"
          segments={segments}
          chosen={draft.scoring}
          onChoose={scoring => change({ scoring, isAsLast: false })}
        />
      }
    >
      {draft.isAsLast && <p className={css['hint']}>{LABELS.asLast}</p>}
      {draft.scoring === 'rubric' && <RubricChoice form={form} />}
      {draft.scoring === 'points' && <Points form={form} />}
      {draft.scoring === 'competencies' && <p className={css['hint']}>{LABELS.eachCompetency}</p>}
    </Card>
  );
}

function RubricChoice({ form }: { readonly form: Form }) {
  const { classId, draft, change } = form;
  const rubrics = useDoor(() => readRubrics(classId));
  const { lastRubricId } = useDoor(() => readFormStart(classId));
  const last = rubrics.find(({ id }) => id === lastRubricId);
  const choose = (id: RubricId | '') => change({ rubricId: id || null });
  const again = last && !draft.rubricId && (
    <p className={css['hint']}>
      {LABELS.lastUsed} <b>{last.name}</b>{' '}
      <button type="button" className={css['link']} onClick={() => choose(last.id)}>
        {LABELS.useAgain}
      </button>
    </p>
  );
  return (
    <div className={own['settings']}>
      <Labelled
        label={LABELS.rubric}
        problem={form.problemAt('rubric')}
        hint={form.isWhole && !rubrics.length && LABELS.noRubrics}
      >
        {said => (
          <Picker<RubricId | ''>
            {...said}
            label={LABELS.rubric}
            choices={[
              { id: '', name: LABELS.noRubric },
              ...rubrics.map(each => ({ id: each.id, name: rubricName(each) })),
            ]}
            chosen={draft.rubricId ?? ''}
            onChoose={choose}
          />
        )}
      </Labelled>
      {again}
    </div>
  );
}

const COMMON = ['10', '25', '50', '100'].map(id => ({ id, name: id }));

function Points({ form }: { readonly form: Form }) {
  const { points } = form.draft;
  return (
    <div className={own['settings']}>
      <Field
        label={LABELS.maxPoints}
        keys="decimal"
        problem={form.problemAt('points')}
        text={points}
        onType={typed => form.change({ points: typed })}
      />
      <Segments
        label={LABELS.commonPoints}
        kind="toggles"
        segments={COMMON}
        chosen={String(pointsFrom(points))}
        onChoose={id => form.change({ points: id })}
      />
    </div>
  );
}
