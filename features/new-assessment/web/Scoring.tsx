import type { NewScoring } from '../../../data-api/newAssessment.ts';
import { readChoosable, readFormStart, readRubrics } from '../../../data-api/newAssessment.ts';
import type { RubricId } from '../../../data-api/ids.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { Picker } from '../../../ui/Picker.tsx';
import { Segments } from '../../../ui/Segments.tsx';
import { LABELS } from '../model/labels.ts';
import { pointsFrom } from '../model/points.ts';
import css from './NewAssessment.module.css';
import { Part } from './Part.tsx';
import part from './Part.module.css';
import own from './Scoring.module.css';
import type { Form } from './useNewAssessment.tsx';

const WAYS: readonly { readonly id: NewScoring; readonly name: string }[] = [
  { id: 'rubric', name: 'Rubric' },
  { id: 'points', name: 'Points' },
  { id: 'complete', name: 'Complete/Incomplete' },
  { id: 'competencies', name: 'Competencies' },
];

/** How it is scored, with only what that needs. */
export function Scoring({ form }: { readonly form: Form }) {
  const { draft, change } = form;
  const hasCompetencies = useDoor(() => readChoosable(form.classId)).length > 0;
  return (
    <div className={css['card']}>
      <div className={own['head']}>
        <h2 className={css['name']}>{LABELS.scoring}</h2>
        <Segments
          label={LABELS.scoring}
          kind="toggles"
          segments={WAYS.filter(({ id }) => id !== 'competencies' || hasCompetencies)}
          chosen={draft.scoring}
          onChoose={scoring => change({ scoring, isAsLast: false })}
        />
      </div>
      {draft.isAsLast && <p className={part['hint']}>{LABELS.asLast}</p>}
      {draft.scoring === 'rubric' && <RubricChoice form={form} />}
      {draft.scoring === 'points' && <Points form={form} />}
      {draft.scoring === 'competencies' && <p className={part['hint']}>{LABELS.eachCompetency}</p>}
    </div>
  );
}

function RubricChoice({ form }: { readonly form: Form }) {
  const { classId, draft, change } = form;
  const rubrics = useDoor(() => readRubrics(classId));
  const { lastRubricId } = useDoor(() => readFormStart(classId));
  const last = rubrics.find(({ id }) => id === lastRubricId);
  const choose = (id: RubricId | '') => change({ rubricId: id || null });
  const again = last && !draft.rubricId && (
    <p className={part['hint']}>
      {LABELS.lastUsed} <b>{last.name}</b>{' '}
      <button type="button" className={css['link']} onClick={() => choose(last.id)}>
        {LABELS.useAgain}
      </button>
    </p>
  );
  return (
    <div className={own['settings']}>
      <Part
        name={LABELS.rubric}
        at="rubric"
        problem={form.problemAt('rubric')}
        hint={!rubrics.length && LABELS.noRubrics}
      >
        {said => (
          <Picker<RubricId | ''>
            {...said}
            label={LABELS.rubric}
            choices={[
              { id: '', name: LABELS.noRubric },
              ...rubrics.map(({ id, name, criteria }) => ({
                id,
                name: `${name} (${criteria} ${criteria === 1 ? 'criterion' : 'criteria'})`,
              })),
            ]}
            chosen={draft.rubricId ?? ''}
            onChoose={choose}
          />
        )}
      </Part>
      {again}
    </div>
  );
}

const COMMON = ['10', '25', '50', '100'].map(id => ({ id, name: id }));

function Points({ form }: { readonly form: Form }) {
  const { points } = form.draft;
  return (
    <div className={own['settings']}>
      <Part name={LABELS.maxPoints} at="points" problem={form.problemAt('points')}>
        {said => (
          <input
            {...said}
            className={part['box']}
            type="text"
            inputMode="decimal"
            value={points}
            onChange={event => form.change({ points: event.target.value })}
          />
        )}
      </Part>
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
