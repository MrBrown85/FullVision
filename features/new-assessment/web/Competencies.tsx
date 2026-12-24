import { useId, useRef, useState } from 'react';
import type { CompetencyId } from '../../../data-api/ids.ts';
import { readChoosable } from '../../../data-api/choosable.ts';
import { readRubrics } from '../../../data-api/newAssessment.ts';
import { useDoor } from '../../../data-api/useDoor.ts';
import { AddChip } from '../../../ui/AddChip.tsx';
import { Card } from '../../../ui/Card.tsx';
import { PickedChip } from '../../../ui/PickedChip.tsx';
import { countsTowardNone, isFromRubric } from '../model/draft.ts';
import { LABELS } from '../model/labels.ts';
import { competencyTip, notCounted } from '../model/tips.ts';
import { hasCompetencies } from '../model/scoring.ts';
import { ChooseCompetencies } from './ChooseCompetencies.tsx';
import { Core } from './Core.tsx';
import css from './NewAssessment.module.css';
import { Tip } from './Tip.tsx';
import type { Form } from './useNewAssessment.tsx';

/** What it is linked to: the class's competencies, and BC's Core Competencies. */
export function Competencies({ form }: { readonly form: Form }) {
  const isShown = useDoor(() => hasCompetencies(form.classId, form.draft.scoring));
  return (
    <Card title={LABELS.competencies}>
      {isShown && <Linked form={form} />}
      <Core form={form} />
    </Card>
  );
}

/** A rubric that scores some decides them. */
function Linked({ form }: { readonly form: Form }) {
  const { classId, draft, change } = form;
  const rubrics = useDoor(() => readRubrics(classId));
  const isFixed = isFromRubric(draft, rubrics);
  const [isChoosing, setIsChoosing] = useState(false);
  const note = useId();
  const row = useRef<HTMLDivElement>(null);
  const isNone = useDoor(() => countsTowardNone(classId, draft));
  const problem = form.problemAt('competencies');
  const remove = (id: CompetencyId) => {
    change(now => ({ competencyIds: now.competencyIds.filter(chosen => chosen !== id) }));
    row.current?.querySelector<HTMLElement>(':scope > button')?.focus();
  };
  return (
    <div className={css['linked']}>
      <div ref={row} className={css['chosen']} data-wrong={!!problem || undefined}>
        <Chips form={form} onRemove={isFixed ? null : remove} />
        {!isFixed && (
          <AddChip
            name={LABELS.chooseCompetencies}
            opens="dialog"
            isOpen={isChoosing}
            aria-describedby={note}
            onPress={event => {
              event.currentTarget.focus(); // Safari's click doesn't, and the window gives the keyboard back to what had it
              setIsChoosing(true);
            }}
          />
        )}
      </div>
      <p id={note} role="status" className={css[problem ? 'problem' : 'hint']}>
        {problem ?? (isFixed ? LABELS.fromRubric : isNone && LABELS.countsTowardNone)}
      </p>
      {isChoosing && (
        <ChooseCompetencies
          classId={classId}
          but={notCounted(form.form)}
          chosen={draft.competencyIds}
          onClose={competencyIds => {
            if (competencyIds) change({ competencyIds });
            setIsChoosing(false);
          }}
        />
      )}
    </div>
  );
}

function Chips({ form, onRemove }: { readonly form: Form; readonly onRemove: ((id: CompetencyId) => void) | null }) {
  const all = useDoor(() => readChoosable(form.classId));
  return all
    .filter(({ id }) => form.draft.competencyIds.includes(id))
    .map(({ id, code, name }) => (
      <Tip key={id} words={() => competencyTip(form.classId, id, notCounted(form.form))}>
        <PickedChip kind="link" name={`${code} ${name}`} {...(onRemove && { onRemove: () => onRemove(id) })} />
      </Tip>
    ));
}
